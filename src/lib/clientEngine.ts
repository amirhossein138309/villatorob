import { buildIntentExplanationFa, parsePersianIntentLocal } from "./intent";
import { analyzeDateRange } from "./jalali";
import {
  DAY_TYPE_LABELS,
  formatShortToman,
  formatToman,
  haversineMeters,
  HUBS,
  PLATFORM_META,
  toPersianDigits,
} from "./persian";
import { classifyPriceFairness, computeOfferTruePrice, median } from "./pricing";
import { rankProperties } from "./ranker";
import type {
  DayType,
  NormalizedOffer,
  OfferTruePrice,
  PipelineTelemetry,
  PlatformId,
  PriceFairness,
  PropertyCluster,
  RankMode,
  SearchResponsePayload,
  TripNights,
} from "./types";

export interface ClientIndexedDataset {
  telemetry: PipelineTelemetry;
  clusters: PropertyCluster[];
}

export interface ClientSearchRequest {
  query?: string;
  guests?: number;
  dayType?: DayType;
  nights?: TripNights;
  checkIn?: string;
  checkOut?: string;
  isPeakHoliday?: boolean;
  hubSlug?: string;
  maxBudgetToman?: number | null;
  rankMode?: RankMode;
  platform?: PlatformId | "all";
  instantOnly?: boolean;
}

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

let cachedDatasetPromise: Promise<ClientIndexedDataset> | null = null;

export function loadClientDataset(): Promise<ClientIndexedDataset> {
  if (!cachedDatasetPromise) {
    cachedDatasetPromise = fetch("./index.json")
      .then((res) => {
        if (!res.ok) throw new Error("خطا در بارگذاری دیتاست اقامتگاه‌ها");
        return res.json() as Promise<ClientIndexedDataset>;
      })
      .catch((err) => {
        cachedDatasetPromise = null;
        throw err;
      });
  }
  return cachedDatasetPromise;
}

export async function runClientSearch(body: ClientSearchRequest): Promise<SearchResponsePayload> {
  const t0 = performance.now();
  const dataset = await loadClientDataset();
  const rawQuery = (body.query || "").trim();
  const intent = parsePersianIntentLocal(rawQuery);

  if (typeof body.guests === "number" && body.guests >= 1 && body.guests <= 25) {
    intent.guests = Math.round(body.guests);
    intent.guestsExplicit = true;
  }

  if (
    body.checkIn &&
    body.checkOut &&
    /^\d{4}-\d{2}-\d{2}$/.test(body.checkIn) &&
    /^\d{4}-\d{2}-\d{2}$/.test(body.checkOut)
  ) {
    const mix = analyzeDateRange(body.checkIn, body.checkOut, Boolean(body.isPeakHoliday));
    intent.dateRange = mix;
    intent.nights = mix.nights;
    intent.dayType = mix.dominantDayType;
  } else {
    if (body.dayType === "weekday" || body.dayType === "weekend" || body.dayType === "holiday") {
      intent.dayType = body.dayType;
    }
    if (typeof body.nights === "number" && body.nights >= 1 && body.nights <= 14) {
      intent.nights = Math.round(body.nights);
    }
  }

  if (body.hubSlug === "all") {
    intent.hubSlugs = [];
    intent.hubLabelsFa = [];
    intent.subAreaKeywords = [];
  } else if (body.hubSlug) {
    const hub = HUBS.find((h) => h.slug === body.hubSlug);
    if (hub) {
      intent.hubSlugs = [hub.slug];
      intent.hubLabelsFa = [hub.labelFa];
      intent.subAreaKeywords = [];
    }
  }

  if (body.maxBudgetToman !== undefined) {
    intent.maxBudgetToman = body.maxBudgetToman;
  }

  intent.explanationFa = buildIntentExplanationFa(intent);

  const rankMode: RankMode = body.rankMode || intent.suggestedRankMode || "balanced";

  const ranked = rankProperties({
    clusters: dataset.clusters,
    intent,
    rankMode,
    platformFilter: body.platform || "all",
    instantOnly: Boolean(body.instantOnly),
  });

  const hubCounts = new Map<string, number>();
  const hubCover = new Map<string, string>();
  const regionCover = new Map<string, string>();
  const platformCounts = new Map<PlatformId, number>();

  for (const cl of dataset.clusters) {
    hubCounts.set(cl.hubSlug, (hubCounts.get(cl.hubSlug) || 0) + 1);
    if (cl.images[0]) {
      if (!hubCover.has(cl.hubSlug)) {
        hubCover.set(cl.hubSlug, cl.images[0]);
      }
      const hubDef = HUBS.find((h) => h.slug === cl.hubSlug);
      if (hubDef && !regionCover.has(hubDef.region)) {
        regionCover.set(hubDef.region, cl.images[0]);
      }
    }
    for (const o of cl.offers) {
      platformCounts.set(o.platform, (platformCounts.get(o.platform) || 0) + 1);
    }
  }

  return {
    intent,
    rankMode,
    totalCandidates: ranked.totalCandidates,
    matchedCount: ranked.results.length,
    latencyMs: Math.max(1, Math.round(performance.now() - t0)),
    aiSummaryFa: ranked.aiSummaryFa,
    topComparisonInsightFa: ranked.topComparisonInsightFa,
    avgWeekdaySavingsPercent: ranked.avgWeekdaySavingsPercent,
    spatialSavingTip: ranked.spatialSavingTip,
    counterfactuals: ranked.counterfactuals,
    strictInBudgetCount: ranked.strictInBudgetCount,
    strictMatchCount: ranked.strictMatchCount,
    relaxedConstraintsFa: ranked.relaxedConstraintsFa,
    results: ranked.results.slice(0, 24),
    facets: {
      hubs: HUBS.map((h) => ({
        slug: h.slug,
        label: h.labelFa,
        count: hubCounts.get(h.slug) || 0,
        coverImage: hubCover.get(h.slug) || regionCover.get(h.region) || "",
      })).filter((h) => h.count > 0),
      platforms: (["jabama", "shab", "jajiga"] as PlatformId[]).map((id) => ({
        id,
        label: PLATFORM_META[id].nameFa,
        count: platformCounts.get(id) || 0,
      })),
    },
  };
}

function detectSupportedPlatform(rawUrl: string): {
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

  if (host === "jabama.com" || host.endsWith(".jabama.com")) {
    const m = parsed.pathname.match(/(\d{4,9})/);
    return { platform: "jabama", cleanUrl: parsed.toString(), externalId: m ? m[1] : null };
  }
  if (host === "jajiga.com" || host.endsWith(".jajiga.com")) {
    const m = parsed.pathname.match(/\/room\/(\d{4,10})/) || parsed.pathname.match(/(\d{4,10})/);
    return { platform: "jajiga", cleanUrl: parsed.toString(), externalId: m ? m[1] : null };
  }
  if (host === "shab.ir" || host.endsWith(".shab.ir")) {
    const m = parsed.pathname.match(/(\d{3,10})/);
    return { platform: "shab", cleanUrl: parsed.toString(), externalId: m ? m[1] : null };
  }
  return null;
}

export async function runClientUrlAudit(
  rawUrl: string,
  guests = 6,
  dayType: DayType = "weekend"
): Promise<LiveAuditResult> {
  const t0 = performance.now();
  const detected = detectSupportedPlatform(rawUrl);
  if (!detected) {
    throw new Error(
      "لینک واردشده معتبر نیست. لطفاً لینک یک اقامتگاه از جاباما (jabama.com)، جاجیگا (jajiga.com) یا شب (shab.ir) وارد کنید."
    );
  }

  const dataset = await loadClientDataset();

  let offer: NormalizedOffer | null = null;
  for (const cl of dataset.clusters) {
    for (const o of cl.offers) {
      if (
        (detected.externalId && o.platform === detected.platform && o.externalId === detected.externalId) ||
        o.url.replace(/\/$/, "") === detected.cleanUrl.replace(/\/$/, "")
      ) {
        offer = o;
        break;
      }
    }
    if (offer) break;
  }

  if (!offer) {
    throw new Error(
      "این اقامتگاه در ایندکس ۳۱۷ آگهی فعلی وجود ندارد. می‌توانید یکی از لینک‌های نمونه واقعی بالا یا لینک هر اقامتگاه موجود در نتایج جست‌وجو را برای ممیزی قیمت واقعی و مقایسه جایگزین‌ها امتحان کنید."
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
    liveFetched: false,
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
