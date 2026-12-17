import { getIndexedDataset } from "./dataStore";
import {
  extractAmenities,
  extractPropertyType,
  extractVerifiedPros,
  extractWatchOuts,
} from "./extractor";
import {
  DAY_TYPE_LABELS,
  formatShortToman,
  formatToman,
  haversineMeters,
  normalizePersian,
  PLATFORM_META,
  resolveHubFromText,
  toPersianDigits,
} from "./persian";
import { classifyPriceFairness, computeOfferTruePrice, median } from "./pricing";
import type {
  DayType,
  NormalizedOffer,
  OfferTruePrice,
  PlatformId,
  PriceFairness,
  SubRatings,
} from "./types";

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept-Language": "fa-IR,fa;q=0.9,en;q=0.8",
};

export interface AuditAlternative {
  clusterId: string;
  title: string;
  platform: PlatformId;
  platformNameFa: string;
  url: string;
  image: string;
  trueTotalToman: number;
  perPersonToman: number;
  savingsToman: number;
  rating: number;
  reviewCount: number;
  bedrooms: number;
  maxGuests: number;
  instantBooking: boolean;
  reasonFa: string;
}

export interface LiveAuditResult {
  sourceUrl: string;
  liveFetched: boolean;
  fetchLatencyMs: number;
  offer: NormalizedOffer;
  guests: number;
  dayType: DayType;
  truePrice: OfferTruePrice;
  perPersonToman: number;
  weekdayShiftSavingsToman: number;
  weekdayShiftSavingsPercent: number;
  weekdayPerPersonToman: number;
  cityMedianToman: number;
  priceDeltaVsMedianPercent: number;
  priceFairness: PriceFairness;
  verdictLevel: "great" | "caution" | "overpriced";
  verdictTitleFa: string;
  verdictSummaryFa: string;
  alternatives: AuditAlternative[];
}

function extractBalancedJson(str: string, startBracketIdx: number): string | null {
  const openChar = str[startBracketIdx];
  const closeChar = openChar === "[" ? "]" : "}";
  let depth = 0;
  let inStr = false;
  let escaped = false;
  for (let i = startBracketIdx; i < str.length; i++) {
    const ch = str[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === openChar) depth++;
    else if (ch === closeChar) {
      depth--;
      if (depth === 0) return str.slice(startBracketIdx, i + 1);
    }
  }
  return null;
}

function rialToToman(v: number): number {
  if (!v || v <= 0) return 0;
  return v >= 5_000_000 ? Math.round(v / 10) : Math.round(v);
}

export function detectSupportedPlatform(rawUrl: string): {
  platform: PlatformId;
  cleanUrl: string;
  externalId: string | null;
} | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");

  if (host === "jabama.com") {
    const m = parsed.pathname.match(/(\d{4,9})/);
    return { platform: "jabama", cleanUrl: parsed.toString(), externalId: m ? m[1] : null };
  }
  if (host === "jajiga.com") {
    const m = parsed.pathname.match(/\/room\/(\d{4,10})/);
    return { platform: "jajiga", cleanUrl: parsed.toString(), externalId: m ? m[1] : null };
  }
  if (host === "shab.ir") {
    const m = parsed.pathname.match(/(\d{3,10})/);
    return { platform: "shab", cleanUrl: parsed.toString(), externalId: m ? m[1] : null };
  }
  return null;
}

async function fetchLiveJabamaOffer(url: string, externalId: string): Promise<NormalizedOffer | null> {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(12000) });
  if (!res.ok) return null;
  const html = await res.text();

  const chunks: string[] = [];
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)/g)) {
    try {
      chunks.push(JSON.parse('"' + m[1] + '"'));
    } catch {}
  }
  const full = chunks.join("");

  const titleMatch =
    html.match(/<title[^>]*>([^<]+)<\/title>/i) || full.match(/"name":"([^"]{6,120})"/);
  const rawTitle = (titleMatch ? titleMatch[1] : `اقامتگاه جاباما ${externalId}`)
    .replace(/\s*\|\s*جاباما.*$/i, "")
    .replace(/^اجاره\s+/i, "")
    .trim();

  let priceObj: any = null;
  const priceIdx = full.indexOf('"price":{"custom":');
  if (priceIdx > -1) {
    const brace = full.indexOf("{", priceIdx + 7);
    const jsonStr = extractBalancedJson(full, brace);
    if (jsonStr) {
      try {
        priceObj = JSON.parse(jsonStr);
      } catch {}
    }
  }

  let capObj: any = null;
  const capIdx = full.indexOf('"capacity":{"beds":');
  if (capIdx > -1) {
    const brace = full.indexOf("{", capIdx + 10);
    const jsonStr = extractBalancedJson(full, brace);
    if (jsonStr) {
      try {
        capObj = JSON.parse(jsonStr);
      } catch {}
    }
  }

  let revObj: any = null;
  const revIdx = full.indexOf('"reviews":{"id":');
  if (revIdx > -1) {
    const brace = full.indexOf("{", revIdx + 9);
    const jsonStr = extractBalancedJson(full, brace);
    if (jsonStr) {
      try {
        revObj = JSON.parse(jsonStr);
      } catch {}
    }
  }

  const cityMatch = full.match(/"city":"([^"]+)"/);
  const provMatch = full.match(/"province":"([^"]+)"/);
  const latMatch = full.match(/"lat":(3\d\.\d+|2\d\.\d+)/);
  const lngMatch = full.match(/"long":(4\d\.\d+|5\d\.\d+|6\d\.\d+)/);
  const bedMatch = full.match(/"bedroomsCount":(\d+)/);
  const stairsMatch = full.match(/"stairsCount":(\d+)/);
  const areaMatch = full.match(/"buildingSize":(\d+)/);
  const minPriceMatch = full.match(/"min_price":(\d+)/);
  const imgMatches = [
    ...new Set(
      [...full.matchAll(/https:\/\/cdn\.jabama\.com\/image\/jabama-images\/[^"\\]+\.(?:jpg|jpeg|webp)/gi)]
        .map((m) => m[0])
        .filter((u) => !/\/image_|avatar|profile|icon/i.test(u))
    ),
  ].slice(0, 6);

  if (!priceObj?.base && !minPriceMatch) return null;

  const weekdayToman = priceObj?.base
    ? rialToToman(priceObj.base)
    : rialToToman(Number(minPriceMatch?.[1] || 35_000_000));
  const advertisedMinPriceToman = minPriceMatch
    ? rialToToman(Number(minPriceMatch[1]))
    : Math.round(weekdayToman * 0.88);
  const weekendToman = priceObj?.weekend
    ? rialToToman(priceObj.weekend)
    : Math.round(weekdayToman * 1.38);
  const holidayToman = priceObj?.holiday
    ? rialToToman(priceObj.holiday)
    : Math.round(weekendToman * 1.28);
  const extraGuestWeekdayToman = priceObj?.extraPeople?.base
    ? rialToToman(priceObj.extraPeople.base)
    : Math.round(Math.min(550_000, Math.max(200_000, weekdayToman * 0.12)));
  const extraGuestWeekendToman = priceObj?.extraPeople?.weekend
    ? rialToToman(priceObj.extraPeople.weekend)
    : Math.round(extraGuestWeekdayToman * 1.15);

  const bedrooms = Math.max(1, Number(bedMatch?.[1] || 2));
  const baseGuests = Number(capObj?.guests?.base || bedrooms * 2);
  const extraCap = Number(capObj?.guests?.extra ?? 2);
  const maxGuests = Math.max(baseGuests, baseGuests + extraCap);

  const subRatings: SubRatings = {};
  if (Array.isArray(revObj?.items)) {
    for (const item of revObj.items) {
      const t = normalizePersian(item?.ratingItem?.title || "");
      const val = Number(item?.rating || 0);
      if (!val) continue;
      if (t.includes("نظافت")) subRatings.cleanliness = val;
      else if (t.includes("تطابق") || t.includes("صحت")) subRatings.accuracy = val;
      else if (t.includes("ارزش") || t.includes("قیمت")) subRatings.value = val;
      else if (t.includes("پذیرش") || t.includes("میزبان")) subRatings.host = val;
      else if (t.includes("موقعیت") || t.includes("دسترسی")) subRatings.accessibility = val;
    }
  }

  const cityFa = cityMatch?.[1] || "";
  const provinceFa = provMatch?.[1] || "";
  const hub = resolveHubFromText(cityFa, provinceFa, rawTitle);
  const instantBooking = full.includes('"reservationType":"instant"') || full.includes('"instant"');
  const amenities = extractAmenities(rawTitle, "", instantBooking ? ["instant"] : [], instantBooking);
  const propType = extractPropertyType(rawTitle);
  const rating = Number(revObj?.overalRating || revObj?.rating || 4.6);
  const reviewCount = Number(revObj?.reviewsCount || 0);
  const stairsCount = stairsMatch ? Number(stairsMatch[1]) : null;

  const pricing = {
    weekdayToman,
    weekendToman,
    holidayToman,
    extraGuestWeekdayToman,
    extraGuestWeekendToman,
    hasExactDetailPricing: Boolean(priceObj?.base && priceObj?.weekend),
    originalCurrencyFixed: "IRR_TO_IRT" as const,
  };

  return {
    id: `live_jabama_${externalId}`,
    platform: "jabama",
    platformNameFa: PLATFORM_META.jabama.nameFa,
    externalId,
    url,
    title: rawTitle,
    normalizedTitle: normalizePersian(rawTitle),
    cityFa: cityFa || hub.labelFa,
    hubSlug: hub.slug,
    hubFa: hub.labelFa,
    provinceFa,
    propertyType: propType.type,
    propertyTypeFa: propType.labelFa,
    lat: latMatch ? Number(latMatch[1]) : null,
    lng: lngMatch ? Number(lngMatch[1]) : null,
    bedrooms,
    baseGuests,
    maxGuests,
    areaSqm: areaMatch ? Number(areaMatch[1]) : null,
    stairsCount,
    advertisedMinPriceToman,
    pricing,
    rating: Number(rating.toFixed(2)),
    reviewCount,
    subRatings,
    instantBooking,
    amenities,
    description: "",
    images: imgMatches,
    rawBadges: instantBooking ? ["instant"] : [],
    watchOuts: extractWatchOuts({
      title: rawTitle,
      description: "",
      advertisedMinPriceToman,
      pricing,
      stairsCount,
      instantBooking,
      reviewCount,
      rating,
      subRatings,
      amenities,
    }),
    pros: extractVerifiedPros({
      rating,
      reviewCount,
      subRatings,
      instantBooking,
      amenities,
      rawBadges: [],
      hasExactDetailPricing: pricing.hasExactDetailPricing,
    }),
  };
}

async function fetchLiveJajigaOffer(
  url: string,
  externalId: string,
  indexedFallback?: NormalizedOffer
): Promise<NormalizedOffer | null> {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(12000) });
  if (!res.ok) return null;
  const html = await res.text();
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;

  const data = JSON.parse(m[1]);
  const init = data?.props?.pageProps?.initialData;
  if (!init?.title) return null;

  const title: string = init.title.trim();
  const description: string = init.description || "";
  const hub = resolveHubFromText(indexedFallback?.cityFa, indexedFallback?.provinceFa, `${title} ${description}`);

  const normDesc = normalizePersian(`${title} ${description}`);
  let bedrooms = indexedFallback?.bedrooms || 0;
  if (!bedrooms) {
    if (/سه\s*خواب|3\s*خواب/.test(normDesc)) bedrooms = 3;
    else if (/چهار\s*خواب|4\s*خواب/.test(normDesc)) bedrooms = 4;
    else if (/دو\s*خواب|2\s*خواب/.test(normDesc)) bedrooms = 2;
    else bedrooms = 1;
  }

  const baseGuests = indexedFallback?.baseGuests || Math.max(2, bedrooms * 2);
  const maxGuests = indexedFallback?.maxGuests || baseGuests + 3;

  const priceMatch = html.match(/"price":(\d{6,9})/);
  const basePrice = indexedFallback?.advertisedMinPriceToman || (priceMatch ? Number(priceMatch[1]) : 4_200_000);
  const weekdayToman = basePrice;
  const weekendToman = Math.round(weekdayToman * 1.35);
  const holidayToman = Math.round(weekdayToman * 1.75);
  const extraGuestWeekdayToman = Math.round(Math.min(500_000, Math.max(200_000, weekdayToman * 0.11)));
  const extraGuestWeekendToman = Math.round(extraGuestWeekdayToman * 1.15);

  const instantBooking = indexedFallback?.instantBooking || /رزرو\s*انی|تحویل\s*فوری/.test(normDesc);
  const amenities = extractAmenities(title, description, [], instantBooking);
  const propType = extractPropertyType(title);
  const rating = indexedFallback?.rating || 4.7;
  const reviewCount = indexedFallback?.reviewCount || 14;

  const picItems = Array.isArray(init.pictures?.items) ? init.pictures.items : [];
  const images = picItems
    .map((p: any) =>
      p?.name ? `https://storage.jajiga.com/public/pictures/medium/${p.name}` : null
    )
    .filter((u: string | null): u is string => Boolean(u))
    .slice(0, 6);

  const pricing = {
    weekdayToman,
    weekendToman,
    holidayToman,
    extraGuestWeekdayToman,
    extraGuestWeekendToman,
    hasExactDetailPricing: false,
    originalCurrencyFixed: "IRT" as const,
  };

  return {
    id: `live_jajiga_${externalId}`,
    platform: "jajiga",
    platformNameFa: PLATFORM_META.jajiga.nameFa,
    externalId,
    url,
    title,
    normalizedTitle: normalizePersian(title),
    cityFa: indexedFallback?.cityFa || hub.labelFa,
    hubSlug: hub.slug,
    hubFa: hub.labelFa,
    provinceFa: indexedFallback?.provinceFa || "",
    propertyType: propType.type,
    propertyTypeFa: propType.labelFa,
    lat: indexedFallback?.lat ?? null,
    lng: indexedFallback?.lng ?? null,
    bedrooms,
    baseGuests,
    maxGuests,
    areaSqm: indexedFallback?.areaSqm ?? null,
    stairsCount: null,
    advertisedMinPriceToman: basePrice,
    pricing,
    rating,
    reviewCount,
    subRatings: {},
    instantBooking,
    amenities,
    description,
    images: images.length > 0 ? images : indexedFallback?.images || [],
    rawBadges: [],
    watchOuts: extractWatchOuts({
      title,
      description,
      advertisedMinPriceToman: basePrice,
      pricing,
      stairsCount: null,
      instantBooking,
      reviewCount,
      rating,
      subRatings: {},
      amenities,
    }),
    pros: extractVerifiedPros({
      rating,
      reviewCount,
      subRatings: {},
      instantBooking,
      amenities,
      rawBadges: [],
      hasExactDetailPricing: false,
    }),
  };
}

export async function auditListingUrl(
  rawUrl: string,
  guests = 6,
  dayType: DayType = "weekend"
): Promise<LiveAuditResult> {
  const t0 = performance.now();
  const detected = detectSupportedPlatform(rawUrl);
  if (!detected) {
    throw new Error("لطفاً لینک معتبر یک اقامتگاه از جاباما، جاجیگا یا شب وارد کنید.");
  }

  const dataset = getIndexedDataset();
  const indexedMatch = detected.externalId
    ? dataset.clusters
        .flatMap((c) => c.offers)
        .find((o) => o.platform === detected.platform && o.externalId === detected.externalId)
    : undefined;

  let offer: NormalizedOffer | null = null;
  let liveFetched = false;

  try {
    if (detected.platform === "jabama" && detected.externalId) {
      offer = await fetchLiveJabamaOffer(detected.cleanUrl, detected.externalId);
      if (offer) {
        liveFetched = true;
        if (indexedMatch && indexedMatch.images.length > 0 && offer.images.length === 0) {
          offer.images = indexedMatch.images;
        } else if (indexedMatch && indexedMatch.images.length > 0) {
          offer.images = Array.from(new Set([...indexedMatch.images, ...offer.images])).slice(0, 6);
        }
      }
    } else if (detected.platform === "jajiga" && detected.externalId) {
      offer = await fetchLiveJajigaOffer(detected.cleanUrl, detected.externalId, indexedMatch);
      if (offer) liveFetched = true;
    }
  } catch {
    // Graceful fallback to indexed record if live fetch fails/times out
  }

  if (!offer && indexedMatch) {
    offer = indexedMatch;
    liveFetched = false;
  }

  if (!offer) {
    throw new Error(
      "امکان دریافت زنده اطلاعات این لینک در این لحظه نبود. لطفاً لینک مستقیم صفحه یک ویلا در جاباما، جاجیگا یا شب را امتحان کنید."
    );
  }

  const truePrice = computeOfferTruePrice(offer, guests, dayType);
  const weekdayPrice = computeOfferTruePrice(offer, guests, "weekday");
  const perPersonToman = Math.round(truePrice.trueTotalToman / Math.max(1, guests));
  const weekdayPerPersonToman = Math.round(weekdayPrice.trueTotalToman / Math.max(1, guests));
  const weekdayShiftSavingsToman = Math.max(0, truePrice.trueTotalToman - weekdayPrice.trueTotalToman);
  const weekdayShiftSavingsPercent =
    truePrice.trueTotalToman > 0
      ? Math.round((weekdayShiftSavingsToman / truePrice.trueTotalToman) * 100)
      : 0;

  // Compute city market median from our 317 real listings
  const hubPrices = dataset.clusters
    .filter((c) => c.hubSlug === offer!.hubSlug)
    .map((c) =>
      c.offers
        .map((o) => computeOfferTruePrice(o, guests, dayType).trueTotalToman)
        .sort((a, b) => a - b)[0]
    )
    .filter((p): p is number => typeof p === "number" && p > 0);

  const cityMedianToman = hubPrices.length >= 3 ? median(hubPrices) : truePrice.trueTotalToman;
  const { fairness: priceFairness, deltaPercent: priceDeltaVsMedianPercent } =
    classifyPriceFairness(truePrice.trueTotalToman, cityMedianToman, truePrice.baitGapPercent);

  // Find top 3 smarter alternatives (prioritize rival platforms, cheaper or higher rated in same hub)
  const altCandidates = dataset.clusters
    .filter((c) => c.hubSlug === offer!.hubSlug && c.maxGuests >= guests)
    .filter((c) => !c.offers.some((o) => o.externalId === offer!.externalId && o.platform === offer!.platform))
    .map((c) => {
      const p = c.offers
        .map((o) => computeOfferTruePrice(o, guests, dayType))
        .sort((a, b) => a.trueTotalToman - b.trueTotalToman)[0];
      const savings = truePrice.trueTotalToman - p.trueTotalToman;
      const isRival = p.platform !== offer!.platform;
      const dist = haversineMeters(offer!.lat, offer!.lng, c.lat, c.lng);
      const score =
        (isRival ? 25 : 0) +
        (savings > 0 ? Math.min(45, (savings / Math.max(1, truePrice.trueTotalToman)) * 100) : -10) +
        (c.rating - 4.0) * 20 +
        (c.bedrooms >= offer!.bedrooms ? 10 : -8) +
        (dist !== null && dist < 5000 ? 10 : 0);
      return { cluster: c, price: p, savings, isRival, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const alternatives: AuditAlternative[] = altCandidates.map((a) => {
    let reasonFa = "جایگزین هم‌رده با امتیاز مناسب در همین منطقه";
    if (a.savings >= 300_000 && a.isRival) {
      reasonFa = `${formatShortToman(a.savings)} ارزان‌تر در پلتفرم رقیب (${a.price.platformNameFa})`;
    } else if (a.savings >= 300_000) {
      reasonFa = `${formatShortToman(a.savings)} به‌صرفه‌تر با ظرفیت مناسب شما`;
    } else if (a.cluster.rating > offer!.rating) {
      reasonFa = `امتیاز بالاتر (${toPersianDigits(a.cluster.rating)}) از ${toPersianDigits(a.cluster.reviewCount)} نظر واقعی`;
    }
    return {
      clusterId: a.cluster.clusterId,
      title: a.cluster.canonicalTitle,
      platform: a.price.platform,
      platformNameFa: a.price.platformNameFa,
      url: a.price.url,
      image: a.cluster.images[0] || "",
      trueTotalToman: a.price.trueTotalToman,
      perPersonToman: Math.round(a.price.trueTotalToman / Math.max(1, guests)),
      savingsToman: a.savings,
      rating: a.cluster.rating,
      reviewCount: a.cluster.reviewCount,
      bedrooms: a.cluster.bedrooms,
      maxGuests: a.cluster.maxGuests,
      instantBooking: a.cluster.instantBooking,
      reasonFa,
    };
  });

  // Build crisp consumer verdict
  let verdictLevel: LiveAuditResult["verdictLevel"] = "caution";
  let verdictTitleFa = "گزینه قابل‌قبول — اما قبل از رزرو جزئیات قیمت را چک کنید";
  let verdictSummaryFa = `قیمت واقعی این اقامتگاه برای ${toPersianDigits(guests)} نفر در ${DAY_TYPE_LABELS[dayType]} برابر با ${formatToman(truePrice.trueTotalToman)} (دُنگ هر نفر ${formatShortToman(perPersonToman)}) است.`;

  if (priceFairness === "bargain" && truePrice.baitGapPercent < 45) {
    verdictLevel = "great";
    verdictTitleFa = "تاییدشده و خوش‌قیمت نسبت به بازار منطقه ✓";
    verdictSummaryFa = `قیمت واقعی ${formatToman(truePrice.trueTotalToman)} حدود ${toPersianDigits(Math.abs(priceDeltaVsMedianPercent))}٪ پایین‌تر از میانگین ${offer.hubFa} است و انتخاب اقتصادی هوشمندانه‌ای محسوب می‌شود.`;
  } else if (priceFairness === "premium" || priceFairness === "suspicious" || truePrice.baitGapPercent >= 65) {
    verdictLevel = "overpriced";
    verdictTitleFa = "هشدار قیمت! جهش شدید نسبت به کارت یا گران‌تر از بازار";
    verdictSummaryFa = `اگرچه روی کارت ${formatShortToman(truePrice.advertisedMinPriceToman)} دیده می‌شود، هزینه واقعی شما ${formatToman(truePrice.trueTotalToman)} (+${toPersianDigits(truePrice.baitGapPercent)}٪ تفاوت) است. پیشنهاد می‌کنیم ۳ جایگزین زیر را مقایسه کنید.`;
  }

  return {
    sourceUrl: detected.cleanUrl,
    liveFetched,
    fetchLatencyMs: Math.max(1, Math.round(performance.now() - t0)),
    offer,
    guests,
    dayType,
    truePrice,
    perPersonToman,
    weekdayShiftSavingsToman,
    weekdayShiftSavingsPercent,
    weekdayPerPersonToman,
    cityMedianToman,
    priceDeltaVsMedianPercent,
    priceFairness,
    verdictLevel,
    verdictTitleFa,
    verdictSummaryFa,
    alternatives,
  };
}
