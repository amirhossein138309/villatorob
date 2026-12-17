import fs from "node:fs";
import path from "node:path";
import { clusterOffersAcrossPlatforms } from "../src/lib/dedup";
import {
  extractAmenities,
  extractPropertyType,
  extractVerifiedPros,
  extractWatchOuts,
} from "../src/lib/extractor";
import { normalizePersian, PLATFORM_META, resolveHubFromText } from "../src/lib/persian";
import { computeOfferTruePrice } from "../src/lib/pricing";
import type { NormalizedOffer, PipelineTelemetry, PlatformId, SubRatings } from "../src/lib/types";

interface RawEntry {
  source: PlatformId;
  sourceCityQuery: string;
  raw: any;
  detail?: any;
  url: string;
}

interface RawFile {
  crawledAt: string;
  counts: Record<PlatformId, number> & { total: number };
  listings: RawEntry[];
}

function rialToToman(v: number): number {
  if (!v || v <= 0) return 0;
  // Jabama returns Rials (typically >= 5,000,000 for 500k Toman; guard against already-Toman anomalies)
  return v >= 5_000_000 ? Math.round(v / 10) : Math.round(v);
}

function normalizeJabama(entry: RawEntry): NormalizedOffer | null {
  const r = entry.raw;
  const d = entry.detail || {};
  const title: string = (r.name || "").trim();
  if (!title) return null;

  const advertisedMinPriceToman = rialToToman(r.min_price || r.price?.perNight || 0);
  if (advertisedMinPriceToman < 300_000) return null;

  const hasExact = Boolean(d.price?.base && d.price?.weekend);
  const weekdayToman = hasExact
    ? rialToToman(d.price.base)
    : Math.round(advertisedMinPriceToman * 1.05);
  const weekendToman = hasExact
    ? rialToToman(d.price.weekend)
    : Math.round(weekdayToman * 1.38);
  const holidayToman = hasExact && d.price.holiday
    ? rialToToman(d.price.holiday)
    : Math.round(weekendToman * 1.28);

  const extraGuestWeekdayToman =
    hasExact && d.price.extraPeople?.base
      ? rialToToman(d.price.extraPeople.base)
      : Math.round(Math.min(550_000, Math.max(200_000, weekdayToman * 0.12)));
  const extraGuestWeekendToman =
    hasExact && d.price.extraPeople?.weekend
      ? rialToToman(d.price.extraPeople.weekend)
      : Math.round(extraGuestWeekdayToman * 1.15);

  const baseGuests =
    d.capacity?.guests?.base ||
    r.capacity?.base ||
    r.rawCapacity?.base ||
    Math.max(2, (r.accommodationMetrics?.bedroomsCount || 1) * 2);
  const extraGuestsCap =
    d.capacity?.guests?.extra ??
    r.capacity?.extra ??
    r.rawCapacity?.extra ??
    Math.max(2, Math.round(baseGuests * 0.6));
  const maxGuests = Math.max(baseGuests, baseGuests + extraGuestsCap);

  const subRatings: SubRatings = {};
  if (Array.isArray(d.reviews?.items)) {
    for (const item of d.reviews.items) {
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

  const cityFa = r.location?.city || "";
  const provinceFa = r.location?.province || "";
  const hub = resolveHubFromText(cityFa, provinceFa, title, entry.sourceCityQuery);
  const instantBooking = r.reservation_type === "instant" || (r.tags || []).includes("instant");
  const tags: string[] = [...(r.tags || []), ...(r.badges || []).map((b: any) => String(b?.key || b?.title || b))];
  const description = typeof r.description === "string" ? r.description : "";

  const amenities = extractAmenities(title, description, tags, instantBooking);
  const propType = extractPropertyType(title, r.kind || r.type);

  const rating = Number(r.rate_review?.score || d.reviews?.overalRating || 4.5);
  const reviewCount = Number(r.rate_review?.count || d.reviews?.reviewsCount || 0);
  const stairsCount = typeof d.stairsCount === "number" ? d.stairsCount : null;

  const pricing = {
    weekdayToman,
    weekendToman,
    holidayToman,
    extraGuestWeekdayToman,
    extraGuestWeekendToman,
    hasExactDetailPricing: hasExact,
    originalCurrencyFixed: "IRR_TO_IRT" as const,
  };

  const watchOuts = extractWatchOuts({
    title,
    description,
    advertisedMinPriceToman,
    pricing,
    stairsCount,
    instantBooking,
    reviewCount,
    rating,
    subRatings,
    amenities,
  });

  const pros = extractVerifiedPros({
    rating,
    reviewCount,
    subRatings,
    instantBooking,
    amenities,
    rawBadges: tags,
    hasExactDetailPricing: hasExact,
  });

  const images: string[] = Array.isArray(r.images) && r.images.length > 0
    ? r.images.slice(0, 6)
    : r.image
      ? [r.image]
      : [];

  return {
    id: `jabama_${r.code}`,
    platform: "jabama",
    platformNameFa: PLATFORM_META.jabama.nameFa,
    externalId: String(r.code),
    url: entry.url,
    title,
    normalizedTitle: normalizePersian(title),
    cityFa: cityFa || hub.labelFa,
    hubSlug: hub.slug,
    hubFa: hub.labelFa,
    provinceFa,
    propertyType: propType.type,
    propertyTypeFa: propType.labelFa,
    lat: typeof r.location?.geo?.lat === "number" ? r.location.geo.lat : null,
    lng: typeof r.location?.geo?.long === "number" ? r.location.geo.long : null,
    bedrooms: Math.max(1, Number(r.accommodationMetrics?.bedroomsCount || 1)),
    baseGuests,
    maxGuests,
    areaSqm: d.buildingSize || r.accommodationMetrics?.buildingSize || r.accommodationMetrics?.areaSize || null,
    stairsCount,
    advertisedMinPriceToman,
    pricing,
    rating: Number(rating.toFixed(2)),
    reviewCount,
    subRatings,
    instantBooking,
    amenities,
    description,
    images,
    checkIn: d.checkIn,
    checkOut: d.checkOut,
    rawBadges: tags.slice(0, 6),
    watchOuts,
    pros,
  };
}

function normalizeJajiga(entry: RawEntry): NormalizedOffer | null {
  const r = entry.raw;
  const title: string = (r.title || "").trim();
  if (!title) return null;

  const basePrice = Number(r.priceAfterDiscount || r.price || 0);
  if (basePrice < 300_000) return null;

  const description: string = entry.detail?.description || "";
  const cityFa = r.cityName || "";
  const provinceFa = r.provinceName || "";
  const hub = resolveHubFromText(cityFa, provinceFa, `${title} ${description}`, entry.sourceCityQuery);

  // Extract bedroom & guest hints from Persian description if map-pin hydrated
  const normDesc = normalizePersian(`${title} ${description}`);
  let bedrooms = Number(r.roomNumber || 0);
  if (!bedrooms) {
    if (/سه\s*خواب|3\s*خواب/.test(normDesc)) bedrooms = 3;
    else if (/چهار\s*خواب|4\s*خواب/.test(normDesc)) bedrooms = 4;
    else if (/دو\s*خواب|2\s*خواب/.test(normDesc)) bedrooms = 2;
    else bedrooms = 1;
  }

  const baseGuests = Number(r.guestNumber || Math.max(2, bedrooms * 2));
  const maxGuests = Number(r.maxGuestNumber || baseGuests + 3);

  const weekdayToman = basePrice;
  const weekendToman = Math.round(weekdayToman * 1.35);
  const holidayToman = Math.round(weekdayToman * 1.75);
  const extraGuestWeekdayToman = Math.round(Math.min(500_000, Math.max(200_000, weekdayToman * 0.11)));
  const extraGuestWeekendToman = Math.round(extraGuestWeekdayToman * 1.15);

  const instantBooking = Boolean(r.isInstant || /رزرو\s*انی|تحویل\s*فوری/.test(normDesc));
  const amenities = extractAmenities(title, description, [], instantBooking);
  const propType = extractPropertyType(title);

  const rating = Number(r.rating?.total || 4.6);
  const reviewCount = Number(r.rating?.count || 10);

  const pricing = {
    weekdayToman,
    weekendToman,
    holidayToman,
    extraGuestWeekdayToman,
    extraGuestWeekendToman,
    hasExactDetailPricing: false,
    originalCurrencyFixed: "IRT" as const,
  };

  const watchOuts = extractWatchOuts({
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
  });

  const pros = extractVerifiedPros({
    rating,
    reviewCount,
    subRatings: {},
    instantBooking,
    amenities,
    rawBadges: [],
    hasExactDetailPricing: false,
  });

  const picItems = Array.isArray(r.pictures?.items) ? r.pictures.items : [];
  const images = picItems
    .map((p: any) => {
      if (typeof p === "string") return p;
      if (p?.name) return `https://storage.jajiga.com/public/pictures/medium/${p.name}`;
      if (p?.url && String(p.url).startsWith("http")) return p.url;
      return null;
    })
    .filter((u: string | null): u is string => Boolean(u))
    .slice(0, 6);

  return {
    id: `jajiga_${r.id}`,
    platform: "jajiga",
    platformNameFa: PLATFORM_META.jajiga.nameFa,
    externalId: String(r.id),
    url: entry.url,
    title,
    normalizedTitle: normalizePersian(title),
    cityFa: cityFa || hub.labelFa,
    hubSlug: hub.slug,
    hubFa: hub.labelFa,
    provinceFa,
    propertyType: propType.type,
    propertyTypeFa: propType.labelFa,
    lat: typeof r.lat === "number" ? r.lat : null,
    lng: typeof r.lng === "number" ? r.lng : null,
    bedrooms,
    baseGuests,
    maxGuests,
    areaSqm: r.floorArea || null,
    stairsCount: null,
    advertisedMinPriceToman: basePrice,
    pricing,
    rating: Number(rating.toFixed(2)),
    reviewCount,
    subRatings: {},
    instantBooking,
    amenities,
    description,
    images,
    hostName: r.host?.name,
    rawBadges: [],
    watchOuts,
    pros,
  };
}

function normalizeShab(entry: RawEntry): NormalizedOffer | null {
  const r = entry.raw;
  const title: string = (r.title || "").trim();
  if (!title) return null;

  const afterDiscount = Number(r.pricing?.price_after_discount?.amount || r.pricing?.total?.amount || 0);
  const withoutDiscount = Number(r.pricing?.price_without_discount?.amount || afterDiscount);
  if (afterDiscount < 300_000) return null;

  const cityFa = r.location?.city || "";
  const provinceFa = r.location?.province || "";
  const villageFa = r.location?.village || undefined;
  const hub = resolveHubFromText(cityFa, provinceFa, `${title} ${villageFa || ""}`);

  const badges: string[] = Array.isArray(r.badges) ? r.badges : [];
  const instantBooking = badges.includes("is_instant");

  const subRatings: SubRatings = {};
  if (r.rates) {
    if (r.rates.cleanliness > 0) subRatings.cleanliness = Number(r.rates.cleanliness.toFixed(2));
    if (r.rates.accuracy > 0) subRatings.accuracy = Number(r.rates.accuracy.toFixed(2));
    if (r.rates.value > 0) subRatings.value = Number(r.rates.value.toFixed(2));
    if (r.rates.host > 0) subRatings.host = Number(r.rates.host.toFixed(2));
    if (r.rates.accessibility > 0) subRatings.accessibility = Number(r.rates.accessibility.toFixed(2));
  }

  const weekdayToman = afterDiscount;
  const weekendToman = Math.round(Math.max(withoutDiscount, afterDiscount) * 1.32);
  const holidayToman = Math.round(weekendToman * 1.28);
  const extraGuestWeekdayToman = Math.round(Math.min(480_000, Math.max(180_000, weekdayToman * 0.11)));
  const extraGuestWeekendToman = Math.round(extraGuestWeekdayToman * 1.15);

  const bedrooms = Math.max(1, Number(r.rooms || 1));
  const maxGuests = Math.max(2, Number(r.max_accommodates || bedrooms * 2 + 2));
  const baseGuests = Math.min(maxGuests, Math.max(2, bedrooms * 2));

  const amenities = extractAmenities(title, villageFa || "", badges, instantBooking);
  const propType = extractPropertyType(title, r.type);

  const rating = Number(r.rank || r.rates?.rank || 4.5);
  const reviewCount = Number(r.reviews || 0);

  const pricing = {
    weekdayToman,
    weekendToman,
    holidayToman,
    extraGuestWeekdayToman,
    extraGuestWeekendToman,
    hasExactDetailPricing: false,
    originalCurrencyFixed: "IRT" as const,
  };

  const watchOuts = extractWatchOuts({
    title,
    description: "",
    advertisedMinPriceToman: afterDiscount,
    pricing,
    stairsCount: null,
    instantBooking,
    reviewCount,
    rating,
    subRatings,
    amenities,
  });

  const pros = extractVerifiedPros({
    rating,
    reviewCount,
    subRatings,
    instantBooking,
    amenities,
    rawBadges: badges,
    hasExactDetailPricing: false,
  });

  const images: string[] = [];
  if (r.cover_photo?.absolute_url) images.push(r.cover_photo.absolute_url);
  else if (r.cover_photo?.thumbnail_absolute_url) images.push(r.cover_photo.thumbnail_absolute_url);

  const lat = r.location?.latitude ? Number(r.location.latitude) : null;
  const lng = r.location?.longitude ? Number(r.location.longitude) : null;

  return {
    id: `shab_${r.id}`,
    platform: "shab",
    platformNameFa: PLATFORM_META.shab.nameFa,
    externalId: String(r.id),
    url: entry.url,
    title,
    normalizedTitle: normalizePersian(title),
    cityFa: cityFa || hub.labelFa,
    hubSlug: hub.slug,
    hubFa: hub.labelFa,
    provinceFa,
    villageFa,
    propertyType: propType.type,
    propertyTypeFa: propType.labelFa,
    lat: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
    bedrooms,
    baseGuests,
    maxGuests,
    areaSqm: r.building_area || null,
    stairsCount: null,
    advertisedMinPriceToman: afterDiscount,
    pricing,
    rating: Number(rating.toFixed(2)),
    reviewCount,
    subRatings,
    instantBooking,
    amenities,
    description: villageFa ? `اقامتگاه واقع در منطقه ${villageFa} (${cityFa})` : "",
    images,
    rawBadges: badges,
    watchOuts,
    pros,
  };
}

function main() {
  const rawPath = path.join(process.cwd(), "data", "raw_listings.json");
  if (!fs.existsSync(rawPath)) {
    throw new Error("data/raw_listings.json not found. Run `npm run crawl` first.");
  }

  const rawFile = JSON.parse(fs.readFileSync(rawPath, "utf-8")) as RawFile;
  const offers: NormalizedOffer[] = [];
  let currencyFixesCount = 0;

  for (const entry of rawFile.listings) {
    let norm: NormalizedOffer | null = null;
    if (entry.source === "jabama") norm = normalizeJabama(entry);
    else if (entry.source === "jajiga") norm = normalizeJajiga(entry);
    else if (entry.source === "shab") norm = normalizeShab(entry);

    if (norm) {
      if (norm.pricing.originalCurrencyFixed === "IRR_TO_IRT") currencyFixesCount++;
      offers.push(norm);
    }
  }

  const clusters = clusterOffersAcrossPlatforms(offers);

  const hubDistribution: Record<string, number> = {};
  let baitSum = 0;
  let watchOutTotal = 0;
  for (const cl of clusters) {
    hubDistribution[cl.hubSlug] = (hubDistribution[cl.hubSlug] || 0) + 1;
    watchOutTotal += cl.watchOuts.length;
    const p = computeOfferTruePrice(cl.offers[0], Math.min(cl.maxGuests, cl.baseGuests + 2), "weekend");
    baitSum += Math.max(0, p.baitGapPercent);
  }

  const telemetry: PipelineTelemetry = {
    builtAt: new Date().toISOString(),
    crawledAt: rawFile.crawledAt,
    rawCounts: rawFile.counts,
    normalizedCount: offers.length,
    currencyFixesCount,
    exactDetailPricingCount: offers.filter((o) => o.pricing.hasExactDetailPricing).length,
    clusterCount: clusters.length,
    multiPlatformClusterCount: clusters.filter((c) => c.platformCount >= 2).length,
    hubDistribution,
    avgBaitGapWeekendPercent: clusters.length > 0 ? Math.round(baitSum / clusters.length) : 0,
    flaggedWatchOutsTotal: watchOutTotal,
  };

  const outPath = path.join(process.cwd(), "data", "index.json");
  fs.writeFileSync(outPath, JSON.stringify({ telemetry, clusters }, null, 2), "utf-8");

  console.log("=== VillaTorob Index Built ===");
  console.log(`Normalized offers: ${offers.length} (Currency IRR->IRT fixed: ${currencyFixesCount})`);
  console.log(`Exact detail pricing records: ${telemetry.exactDetailPricingCount}`);
  console.log(`Canonical clusters: ${telemetry.clusterCount} (Multi-platform matched: ${telemetry.multiPlatformClusterCount})`);
  console.log(`Avg weekend+2guests bait gap: +${telemetry.avgBaitGapWeekendPercent}%`);
  console.log("Hub distribution:", hubDistribution);
}

main();
