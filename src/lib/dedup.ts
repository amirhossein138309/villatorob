import {
  charBigramDice,
  extractSignificantTokens,
  haversineMeters,
  tokenJaccard,
} from "./persian";
import type {
  AmenityKey,
  MatchSignalAudit,
  NormalizedOffer,
  PropertyCluster,
  SubRatings,
  VerifiedPro,
  WatchOut,
} from "./types";

export interface PairMatchEvaluation {
  isMatch: boolean;
  audit: MatchSignalAudit;
}

/**
 * Evaluates whether two offers from DIFFERENT platforms represent the same physical villa.
 * Multi-signal scoring inspired by real-world marketplace entity resolution:
 *  - Geographic proximity (Haversine distance)
 *  - Title token Jaccard + character bigram Dice
 *  - Bedroom & guest capacity agreement
 *  - Shared signature amenities
 */
export function evaluateCrossPlatformPair(
  a: NormalizedOffer,
  b: NormalizedOffer
): PairMatchEvaluation {
  if (a.platform === b.platform) {
    return {
      isMatch: false,
      audit: {
        confidence: 0,
        geoDistanceMeters: null,
        titleSimilarity: 0,
        capacityAgreement: 0,
        amenityOverlap: 0,
        reasons: ["هم‌پلتفرم هستند"],
      },
    };
  }

  // Must share the same geographic hub
  if (a.hubSlug !== b.hubSlug) {
    return {
      isMatch: false,
      audit: {
        confidence: 0,
        geoDistanceMeters: null,
        titleSimilarity: 0,
        capacityAgreement: 0,
        amenityOverlap: 0,
        reasons: ["شهر/منطقه متفاوت است"],
      },
    };
  }

  const dist = haversineMeters(a.lat, a.lng, b.lat, b.lng);
  // Hard geo cutoff when both have real coordinates
  if (dist !== null && dist > 1800) {
    return {
      isMatch: false,
      audit: {
        confidence: 0.08,
        geoDistanceMeters: dist,
        titleSimilarity: 0,
        capacityAgreement: 0,
        amenityOverlap: 0,
        reasons: [`فاصله جغرافیایی زیاد (${dist} متر)`],
      },
    };
  }

  const tokA = extractSignificantTokens(a.title);
  const tokB = extractSignificantTokens(b.title);
  const jaccard = tokenJaccard(tokA, tokB);
  const dice = charBigramDice(a.title, b.title);
  const titleSimilarity = Number((0.55 * jaccard + 0.45 * dice).toFixed(3));

  // Bedroom & max guest capacity agreement
  const bedroomDiff = Math.abs(a.bedrooms - b.bedrooms);
  const capDiff = Math.abs(a.maxGuests - b.maxGuests);
  const bedroomScore = bedroomDiff === 0 ? 1 : bedroomDiff === 1 ? 0.45 : 0;
  const capScore = capDiff <= 1 ? 1 : capDiff <= 3 ? 0.6 : 0.15;
  const capacityAgreement = Number((0.6 * bedroomScore + 0.4 * capScore).toFixed(3));

  // Amenity overlap (excluding generic instant_booking)
  const amA = new Set(a.amenities.filter((x) => x !== "instant_booking"));
  const amB = new Set(b.amenities.filter((x) => x !== "instant_booking"));
  let amInter = 0;
  for (const x of amA) if (amB.has(x)) amInter++;
  const amUnion = amA.size + amB.size - amInter;
  const amenityOverlap = amUnion > 0 ? Number((amInter / amUnion).toFixed(3)) : 0.4;

  // Geo proximity score
  let geoScore = 0.35;
  if (dist !== null) {
    if (dist <= 120) geoScore = 1.0;
    else if (dist <= 350) geoScore = 0.88;
    else if (dist <= 750) geoScore = 0.65;
    else if (dist <= 1200) geoScore = 0.38;
    else geoScore = 0.15;
  }

  // Price sanity check (same villa across platforms shouldn't differ by > 2.2x)
  const pRatio =
    Math.max(a.pricing.weekdayToman, b.pricing.weekdayToman) /
    Math.max(1, Math.min(a.pricing.weekdayToman, b.pricing.weekdayToman));
  const priceSanity = pRatio <= 1.35 ? 1 : pRatio <= 1.7 ? 0.65 : 0.15;

  const confidence = Number(
    (
      0.34 * geoScore +
      0.32 * titleSimilarity +
      0.16 * capacityAgreement +
      0.1 * amenityOverlap +
      0.08 * priceSanity
    ).toFixed(3)
  );

  const reasons: string[] = [];
  if (dist !== null && dist <= 350) {
    reasons.push(`فاصله جغرافیایی بسیار نزدیک (${dist} متر)`);
  } else if (dist !== null && dist <= 900) {
    reasons.push(`هم‌محدوده جغرافیایی (${dist} متر)`);
  }
  if (titleSimilarity >= 0.42) {
    reasons.push(`شباهت بالای عنوان و نام محل (${Math.round(titleSimilarity * 100)}٪)`);
  }
  if (bedroomDiff === 0 && capDiff <= 2) {
    reasons.push(`تطابق تعداد خواب (${a.bedrooms}) و ظرفیت (${a.maxGuests} نفر)`);
  }
  if (amenityOverlap >= 0.5 && amInter > 0) {
    reasons.push(`اشتراک امکانات شاخص (${Math.round(amenityOverlap * 100)}٪)`);
  }
  if (pRatio <= 1.35) {
    reasons.push("هم‌ترازی بازه قیمت پایه بین دو پلتفرم");
  }

  const isMatch =
    confidence >= 0.64 &&
    pRatio <= 1.75 &&
    titleSimilarity >= 0.28 &&
    (titleSimilarity >= 0.38 || (dist !== null && dist <= 220 && capacityAgreement >= 0.7));

  return {
    isMatch,
    audit: {
      confidence,
      geoDistanceMeters: dist,
      titleSimilarity,
      capacityAgreement,
      amenityOverlap,
      reasons,
    },
  };
}

function mergeSubRatings(offers: NormalizedOffer[]): SubRatings {
  const keys: (keyof SubRatings)[] = ["cleanliness", "accuracy", "value", "host", "accessibility"];
  const merged: SubRatings = {};
  for (const k of keys) {
    const vals = offers.map((o) => o.subRatings[k]).filter((v): v is number => typeof v === "number" && v > 0);
    if (vals.length > 0) {
      merged[k] = Number((vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2));
    }
  }
  return merged;
}

function dedupeByCode<T extends { code: string }>(arr: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of arr) {
    if (seen.has(item.code)) continue;
    seen.add(item.code);
    out.push(item);
  }
  return out;
}

export function clusterOffersAcrossPlatforms(offers: NormalizedOffer[]): PropertyCluster[] {
  const n = offers.length;
  const assigned = new Array<boolean>(n).fill(false);
  const clusters: PropertyCluster[] = [];

  // Sort offers so richest records (with exact detail pricing / more reviews) become cluster seeds
  const ordered = [...offers].sort((a, b) => {
    const scoreA = (a.pricing.hasExactDetailPricing ? 30 : 0) + a.reviewCount + (a.description.length > 80 ? 20 : 0);
    const scoreB = (b.pricing.hasExactDetailPricing ? 30 : 0) + b.reviewCount + (b.description.length > 80 ? 20 : 0);
    return scoreB - scoreA;
  });

  for (let i = 0; i < ordered.length; i++) {
    if (assigned[i]) continue;
    assigned[i] = true;
    const seed = ordered[i];
    const group: NormalizedOffer[] = [seed];
    const usedPlatforms = new Set([seed.platform]);
    let bestAudit: MatchSignalAudit | null = null;

    for (let j = i + 1; j < ordered.length; j++) {
      if (assigned[j]) continue;
      const cand = ordered[j];
      if (usedPlatforms.has(cand.platform)) continue;
      const evalRes = evaluateCrossPlatformPair(seed, cand);
      if (evalRes.isMatch) {
        assigned[j] = true;
        group.push(cand);
        usedPlatforms.add(cand.platform);
        if (!bestAudit || evalRes.audit.confidence > bestAudit.confidence) {
          bestAudit = evalRes.audit;
        }
      }
    }

    // Merge attributes across matched offers
    const allAmenities = Array.from(new Set<AmenityKey>(group.flatMap((o) => o.amenities)));
    const allImages = Array.from(new Set<string>(group.flatMap((o) => o.images))).slice(0, 8);
    const totalReviews = group.reduce((s, o) => s + o.reviewCount, 0);
    const weightedRating =
      totalReviews > 0
        ? Number(
            (
              group.reduce((s, o) => s + o.rating * Math.max(1, o.reviewCount), 0) /
              group.reduce((s, o) => s + Math.max(1, o.reviewCount), 0)
            ).toFixed(2)
          )
        : seed.rating;

    const longestDesc = group
      .map((o) => o.description)
      .sort((a, b) => b.length - a.length)[0] || "";

    const watchOuts: WatchOut[] = dedupeByCode(group.flatMap((o) => o.watchOuts));
    const pros: VerifiedPro[] = dedupeByCode(group.flatMap((o) => o.pros)).slice(0, 5);

    clusters.push({
      clusterId: `cl_${seed.hubSlug}_${seed.externalId}`,
      canonicalTitle: seed.title,
      hubSlug: seed.hubSlug,
      hubFa: seed.hubFa,
      cityFa: seed.cityFa || seed.hubFa,
      provinceFa: seed.provinceFa,
      villageFa: group.find((o) => o.villageFa)?.villageFa,
      propertyType: seed.propertyType,
      propertyTypeFa: seed.propertyTypeFa,
      lat: group.find((o) => o.lat != null)?.lat ?? null,
      lng: group.find((o) => o.lng != null)?.lng ?? null,
      bedrooms: Math.max(...group.map((o) => o.bedrooms)),
      baseGuests: Math.min(...group.map((o) => o.baseGuests)),
      maxGuests: Math.max(...group.map((o) => o.maxGuests)),
      areaSqm: group.find((o) => o.areaSqm && o.areaSqm > 0)?.areaSqm ?? null,
      stairsCount: group.find((o) => o.stairsCount != null)?.stairsCount ?? null,
      rating: weightedRating,
      reviewCount: totalReviews,
      subRatings: mergeSubRatings(group),
      instantBooking: group.some((o) => o.instantBooking),
      amenities: allAmenities,
      description: longestDesc,
      images: allImages,
      offers: group,
      platformCount: usedPlatforms.size,
      matchAudit: bestAudit,
      watchOuts,
      pros,
    });
  }

  return clusters;
}
