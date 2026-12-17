import { buildHostChecklist } from "./hostChecklist";
import {
  AMENITY_META,
  DAY_TYPE_LABELS,
  formatShortToman,
  formatToman,
  haversineMeters,
  HUBS,
  normalizePersian,
  toPersianDigits,
} from "./persian";
import {
  buildMarketPriceDistribution,
  classifyPriceFairness,
  computeOfferTruePrice,
  median,
} from "./pricing";
import type {
  AmenityKey,
  CounterfactualSuggestion,
  CrossPlatformComparable,
  DayType,
  ParsedIntent,
  PlatformId,
  PropertyCluster,
  RankedPropertyResult,
  RankMode,
  ScoreBreakdown,
  SpatialSavingTip,
  WatchOut,
} from "./types";

const WEIGHTS: Record<
  RankMode,
  { intent: number; value: number; trust: number; transparency: number }
> = {
  balanced: { intent: 0.34, value: 0.3, trust: 0.22, transparency: 0.14 },
  cheapest_true: { intent: 0.22, value: 0.5, trust: 0.14, transparency: 0.14 },
  top_rated: { intent: 0.24, value: 0.16, trust: 0.44, transparency: 0.16 },
  group_fun: { intent: 0.44, value: 0.24, trust: 0.2, transparency: 0.12 },
};

/**
 * Bayesian smoothed rating prevents a 1-review 5.0 listing from outranking
 * a proven 60-review 4.8 listing (classic Torob marketplace ranking principle).
 */
function bayesianRatingScore(rating: number, reviewCount: number): number {
  const priorMean = 4.45;
  const priorWeight = 8;
  const smoothed = (rating * reviewCount + priorMean * priorWeight) / (reviewCount + priorWeight);
  // Map 3.5..5.0 -> 20..100
  return Math.max(15, Math.min(100, Math.round(((smoothed - 3.5) / 1.5) * 80 + 20)));
}

export interface RankOptions {
  clusters: PropertyCluster[];
  intent: ParsedIntent;
  rankMode: RankMode;
  platformFilter?: PlatformId | "all";
  onlyMultiPlatform?: boolean;
  instantOnly?: boolean;
}

export function rankProperties(opts: RankOptions): {
  results: RankedPropertyResult[];
  totalCandidates: number;
  strictMatchCount: number;
  relaxedConstraintsFa: string[];
  aiSummaryFa: string;
  topComparisonInsightFa: string;
  avgWeekdaySavingsPercent: number;
  spatialSavingTip: SpatialSavingTip | null;
  counterfactuals: CounterfactualSuggestion[];
  strictInBudgetCount: number;
} {
  const { clusters, intent, rankMode, platformFilter, onlyMultiPlatform, instantOnly } = opts;
  const customMix = intent.dateRange || null;
  const nights = customMix ? customMix.nights : (intent.nights || 1);

  // Stage 1: Compute true trip prices across all clusters for per-hub medians, histograms & strict budget filtering
  const hubPricesMap = new Map<string, number[]>();
  const allPrices: number[] = [];
  const clusterBestPriceMap = new Map<string, number>();

  for (const cl of clusters) {
    const relevantOffers =
      platformFilter && platformFilter !== "all"
        ? cl.offers.filter((o) => o.platform === platformFilter)
        : cl.offers;
    const offersToPrice = relevantOffers.length > 0 ? relevantOffers : cl.offers;
    const prices = offersToPrice.map((o) =>
      computeOfferTruePrice(o, intent.guests, intent.dayType, nights, customMix)
    );
    const best = prices.sort((a, b) => a.trueTotalToman - b.trueTotalToman)[0];
    if (!best) continue;
    clusterBestPriceMap.set(cl.clusterId, best.trueTotalToman);
    allPrices.push(best.trueTotalToman);
    const arr = hubPricesMap.get(cl.hubSlug) || [];
    arr.push(best.trueTotalToman);
    hubPricesMap.set(cl.hubSlug, arr);
  }

  const globalMedian = median(allPrices);
  const hubMedians = new Map<string, number>();
  for (const [slug, arr] of hubPricesMap.entries()) {
    hubMedians.set(slug, arr.length >= 3 ? median(arr) : globalMedian);
  }

  const tripMaxBudget = intent.maxBudgetToman
    ? intent.budgetScope === "total"
      ? intent.maxBudgetToman
      : intent.maxBudgetToman * nights
    : null;
  const tripMinBudget = intent.minBudgetToman
    ? intent.budgetScope === "total"
      ? intent.minBudgetToman
      : intent.minBudgetToman * nights
    : null;

  const nonInstantAmenities = intent.requiredAmenities.filter((a) => a !== "instant_booking");
  const wantsInstant =
    Boolean(instantOnly) ||
    intent.requiredAmenities.includes("instant_booking") ||
    intent.dealbreakers.includes("requires_host_approval");

  interface FilterPolicy {
    enforcePlatform: boolean;
    enforceInstant: boolean;
    enforceHub: boolean;
    enforceSubArea: boolean;
    enforceGuests: boolean;
    bedroomMode: "exact" | "near" | "off";
    amenityMode: "all" | "pool_general" | "primary_only" | "off";
    enforceExcludedAmenities: boolean;
    propertyTypeMode: "strict" | "allow_non_villa" | "off";
    enforceExcludedTypes: boolean;
    enforceDealbreakers: boolean;
    budgetMode: "strict" | "plus25" | "off";
  }

  const matchesPolicy = (cl: PropertyCluster, p: FilterPolicy): boolean => {
    if (p.enforcePlatform && platformFilter && platformFilter !== "all") {
      if (!cl.offers.some((o) => o.platform === platformFilter)) return false;
    }
    if (onlyMultiPlatform && cl.platformCount < 2) return false;
    if (p.enforceInstant && wantsInstant && !cl.instantBooking) return false;

    if (p.enforceHub && intent.hubSlugs.length > 0 && !intent.hubSlugs.includes(cl.hubSlug)) {
      return false;
    }

    if (p.enforceSubArea && intent.subAreaKeywords.length > 0) {
      const locText = normalizePersian(
        `${cl.canonicalTitle} ${cl.cityFa} ${cl.villageFa || ""} ${cl.description}`
      );
      if (!intent.subAreaKeywords.some((kw) => locText.includes(kw))) return false;
    }

    if (p.enforceGuests && intent.guestsExplicit && cl.maxGuests < intent.guests) {
      return false;
    }

    if (p.bedroomMode === "exact") {
      if (intent.exactBedrooms !== null && cl.bedrooms !== intent.exactBedrooms) return false;
      if (intent.exactBedrooms === null && intent.minBedrooms !== null && cl.bedrooms < intent.minBedrooms) {
        return false;
      }
      if (intent.exactBedrooms === null && intent.maxBedrooms !== null && cl.bedrooms > intent.maxBedrooms) {
        return false;
      }
    } else if (p.bedroomMode === "near") {
      if (intent.exactBedrooms !== null && Math.abs(cl.bedrooms - intent.exactBedrooms) > 1) return false;
      if (
        intent.exactBedrooms === null &&
        intent.minBedrooms !== null &&
        cl.bedrooms < Math.max(1, intent.minBedrooms - 1)
      ) {
        return false;
      }
      if (
        intent.exactBedrooms === null &&
        intent.maxBedrooms !== null &&
        cl.bedrooms > intent.maxBedrooms + 1
      ) {
        return false;
      }
    }

    if (nonInstantAmenities.length > 0 && p.amenityMode !== "off") {
      if (p.amenityMode === "all") {
        for (const req of nonInstantAmenities) {
          if (!cl.amenities.includes(req)) return false;
        }
      } else if (p.amenityMode === "pool_general") {
        const generalized = Array.from(
          new Set(
            nonInstantAmenities.map((a) =>
              a === "heated_pool" || a === "indoor_pool" ? "pool" : a
            )
          )
        );
        for (const req of generalized) {
          if (!cl.amenities.includes(req)) return false;
        }
      } else if (p.amenityMode === "primary_only") {
        const primary = nonInstantAmenities.includes("pool")
          ? "pool"
          : nonInstantAmenities[0];
        if (!cl.amenities.includes(primary)) return false;
      }
    }

    if (p.enforceExcludedAmenities && intent.excludedAmenities.length > 0) {
      for (const excl of intent.excludedAmenities) {
        if (cl.amenities.includes(excl)) return false;
      }
    }

    if (intent.preferredPropertyType && p.propertyTypeMode !== "off") {
      if (p.propertyTypeMode === "strict") {
        if (cl.propertyType !== intent.preferredPropertyType) return false;
      } else if (
        p.propertyTypeMode === "allow_non_villa" &&
        intent.preferredPropertyType !== "villa"
      ) {
        if (cl.propertyType !== intent.preferredPropertyType) return false;
      }
    }

    if (p.enforceExcludedTypes && intent.excludedPropertyTypes.length > 0) {
      if (intent.excludedPropertyTypes.includes(cl.propertyType)) return false;
    }

    if (p.enforceDealbreakers && intent.dealbreakers.length > 0) {
      for (const db of intent.dealbreakers) {
        if (db === "requires_host_approval") {
          if (!cl.instantBooking) return false;
        } else if (cl.watchOuts.some((w) => w.code === db)) {
          return false;
        }
      }
    }

    if (p.budgetMode !== "off" && (tripMaxBudget !== null || tripMinBudget !== null)) {
      const price = clusterBestPriceMap.get(cl.clusterId) ?? Infinity;
      const maxLim =
        tripMaxBudget !== null
          ? p.budgetMode === "plus25"
            ? Math.round(tripMaxBudget * 1.25)
            : tripMaxBudget
          : null;
      const minLim =
        tripMinBudget !== null
          ? p.budgetMode === "plus25"
            ? Math.round(tripMinBudget * 0.8)
            : tripMinBudget
          : null;
      if (maxLim !== null && price > maxLim) return false;
      if (minLim !== null && price < minLim) return false;
    }

    return true;
  };

  // Stage 2: Strict Candidate Filtering (Zero leakage when strict matches exist!)
  const strictPolicy: FilterPolicy = {
    enforcePlatform: true,
    enforceInstant: true,
    enforceHub: true,
    enforceSubArea: true,
    enforceGuests: true,
    bedroomMode: "exact",
    amenityMode: "all",
    enforceExcludedAmenities: true,
    propertyTypeMode: "strict",
    enforceExcludedTypes: true,
    enforceDealbreakers: true,
    budgetMode: "strict",
  };

  let candidates = clusters.filter((cl) => matchesPolicy(cl, strictPolicy));
  const strictMatchCount = candidates.length;
  let relaxedConstraintsFa: string[] = [];

  // Staged transparent relaxation ONLY when strict Tier 0 yields 0 matches
  if (candidates.length === 0) {
    const relaxationSteps: { labelFa: string[]; policy: FilterPolicy }[] = [];

    if (intent.subAreaKeywords.length > 0) {
      relaxationSteps.push({
        labelFa: [`محدوده محله (${intent.subAreaKeywords.join("، ")})`],
        policy: { ...strictPolicy, enforceSubArea: false },
      });
    }

    if (intent.preferredPropertyType === "villa") {
      relaxationSteps.push({
        labelFa: ["نوع ملک (نمایش کلبه/آپارتمان نیز)"],
        policy: { ...strictPolicy, enforceSubArea: false, propertyTypeMode: "allow_non_villa" },
      });
    }

    if (tripMaxBudget !== null || tripMinBudget !== null) {
      relaxationSteps.push({
        labelFa: ["سقف بودجه (تا ۲۵٪ انعطاف)"],
        policy: {
          ...strictPolicy,
          enforceSubArea: false,
          propertyTypeMode: intent.preferredPropertyType === "villa" ? "allow_non_villa" : "strict",
          budgetMode: "plus25",
        },
      });
      relaxationSteps.push({
        labelFa: ["سقف بودجه"],
        policy: {
          ...strictPolicy,
          enforceSubArea: false,
          propertyTypeMode: intent.preferredPropertyType === "villa" ? "allow_non_villa" : "strict",
          budgetMode: "off",
        },
      });
    }

    if (nonInstantAmenities.includes("heated_pool") || nonInstantAmenities.includes("indoor_pool")) {
      relaxationSteps.push({
        labelFa: [
          "نوع دقیق استخر (آب‌گرم/سرپوشیده به استخر)",
          ...(tripMaxBudget ? ["سقف بودجه"] : []),
        ],
        policy: {
          ...strictPolicy,
          enforceSubArea: false,
          propertyTypeMode: "allow_non_villa",
          amenityMode: "pool_general",
          budgetMode: "off",
        },
      });
    }

    if (intent.dealbreakers.length > 0) {
      relaxationSteps.push({
        labelFa: ["محدودیت‌های دسترسی/تایید", ...(tripMaxBudget ? ["سقف بودجه"] : [])],
        policy: {
          ...strictPolicy,
          enforceSubArea: false,
          propertyTypeMode: "allow_non_villa",
          amenityMode: "pool_general",
          enforceDealbreakers: false,
          enforceInstant: Boolean(instantOnly),
          budgetMode: "off",
        },
      });
    }

    if (
      intent.exactBedrooms !== null ||
      intent.minBedrooms !== null ||
      intent.maxBedrooms !== null ||
      intent.preferredPropertyType !== null
    ) {
      relaxationSteps.push({
        labelFa: [
          ...(intent.exactBedrooms !== null || intent.minBedrooms !== null ? ["تعداد خواب دقیق"] : []),
          ...(intent.preferredPropertyType ? ["نوع ملک"] : []),
          ...(tripMaxBudget ? ["سقف بودجه"] : []),
        ],
        policy: {
          ...strictPolicy,
          enforceSubArea: false,
          propertyTypeMode: "off",
          bedroomMode: "near",
          amenityMode: "pool_general",
          enforceDealbreakers: false,
          enforceInstant: Boolean(instantOnly),
          budgetMode: "off",
        },
      });
    }

    if (nonInstantAmenities.length > 1) {
      relaxationSteps.push({
        labelFa: ["برخی امکانات جانبی"],
        policy: {
          ...strictPolicy,
          enforceSubArea: false,
          propertyTypeMode: "off",
          bedroomMode: "off",
          amenityMode: "primary_only",
          enforceDealbreakers: false,
          enforceInstant: Boolean(instantOnly),
          budgetMode: "off",
        },
      });
    }

    // Keep hub + platform, relax amenities/bedrooms/guests
    if (intent.hubSlugs.length > 0) {
      relaxationSteps.push({
        labelFa: [
          ...(nonInstantAmenities.length > 0
            ? [`امکانات (${nonInstantAmenities.map((a) => AMENITY_META[a].shortFa).join("، ")})`]
            : []),
          ...(intent.exactBedrooms !== null ? [`${toPersianDigits(intent.exactBedrooms)} خوابه دقیق`] : []),
          ...(intent.guestsExplicit ? [`ظرفیت ${toPersianDigits(intent.guests)} نفر`] : []),
          ...(tripMaxBudget ? ["سقف بودجه"] : []),
        ].filter(Boolean),
        policy: {
          enforcePlatform: true,
          enforceInstant: Boolean(instantOnly),
          enforceHub: true,
          enforceSubArea: false,
          enforceGuests: false,
          bedroomMode: "off",
          amenityMode: "off",
          enforceExcludedAmenities: true,
          propertyTypeMode: "off",
          enforceExcludedTypes: false,
          enforceDealbreakers: false,
          budgetMode: "off",
        },
      });
    }

    // Try relaxing hub while keeping amenities & bedrooms (e.g. "کیش کلبه جنگلی")
    if (intent.hubSlugs.length > 0 && (nonInstantAmenities.length > 0 || intent.preferredPropertyType)) {
      relaxationSteps.push({
        labelFa: ["مقصد (نمایش گزینه‌های منطبق در سایر شهرها)"],
        policy: {
          ...strictPolicy,
          enforceHub: false,
          enforceSubArea: false,
          budgetMode: "off",
        },
      });
    }

    for (const step of relaxationSteps) {
      const found = clusters.filter((cl) => matchesPolicy(cl, step.policy));
      if (found.length > 0) {
        candidates = found;
        relaxedConstraintsFa = step.labelFa.length > 0 ? step.labelFa : ["فیلترهای دقیق"];
        break;
      }
    }

    if (candidates.length === 0) {
      candidates = clusters.slice(0, 24);
      relaxedConstraintsFa = ["همه شرط‌های محدودکننده"];
    }
  }

  const totalCandidates = candidates.length;
  const w = WEIGHTS[rankMode];

  // Stage 3: Multi-Factor Transparent Scoring
  const scored: RankedPropertyResult[] = candidates.map((cl) => {
    const offerPrices = cl.offers
      .map((o) => computeOfferTruePrice(o, intent.guests, intent.dayType, nights, customMix))
      .sort((a, b) => a.trueTotalToman - b.trueTotalToman);

    const bestOfferPrice = offerPrices[0];
    const highestOfferPrice = offerPrices[offerPrices.length - 1];
    const bestRawOffer = cl.offers.find((o) => o.id === bestOfferPrice.offerId) || cl.offers[0];
    const weekdayPrice = computeOfferTruePrice(bestRawOffer, intent.guests, "weekday", nights);
    const perPersonToman = Math.round(bestOfferPrice.trueTotalToman / Math.max(1, intent.guests));
    const weekdayPerPersonToman = Math.round(weekdayPrice.trueTotalToman / Math.max(1, intent.guests));
    const weekdayShiftSavingsToman = Math.max(0, bestOfferPrice.trueTotalToman - weekdayPrice.trueTotalToman);
    const weekdayShiftSavingsPercent =
      bestOfferPrice.trueTotalToman > 0
        ? Math.round((weekdayShiftSavingsToman / bestOfferPrice.trueTotalToman) * 100)
        : 0;
    const crossPlatformSavingsToman =
      offerPrices.length > 1
        ? Math.max(0, highestOfferPrice.trueTotalToman - bestOfferPrice.trueTotalToman)
        : 0;
    const crossPlatformSavingsPercent =
      offerPrices.length > 1 && highestOfferPrice.trueTotalToman > 0
        ? Math.round((crossPlatformSavingsToman / highestOfferPrice.trueTotalToman) * 100)
        : 0;

    const cityMedianToman = hubMedians.get(cl.hubSlug) || globalMedian;
    const { fairness: priceFairness, deltaPercent: priceDeltaVsMedianPercent } =
      classifyPriceFairness(
        bestOfferPrice.trueTotalToman,
        cityMedianToman,
        bestOfferPrice.baitGapPercent
      );
    const priceDistribution = buildMarketPriceDistribution(
      cl.hubFa,
      hubPricesMap.get(cl.hubSlug) || allPrices,
      bestOfferPrice.trueTotalToman
    );
    const hostQuestions = buildHostChecklist(
      cl,
      bestOfferPrice,
      intent.guests,
      customMix?.shortRangeFa
    );

    // 1. Intent Match Score (0..100)
    const matchedAmenities = intent.requiredAmenities.filter((a) => cl.amenities.includes(a));
    const missingAmenities = intent.requiredAmenities.filter((a) => !cl.amenities.includes(a));

    let intentMatch = 72;
    if (intent.requiredAmenities.length > 0) {
      const ratio = matchedAmenities.length / intent.requiredAmenities.length;
      intentMatch = Math.round(28 + ratio * 66);
    } else if (rankMode === "group_fun") {
      const funAmenities: AmenityKey[] = ["heated_pool", "pool", "jacuzzi", "billiards", "foosball", "bbq"];
      const funHits = funAmenities.filter((a) => cl.amenities.includes(a)).length;
      intentMatch = Math.min(98, 52 + funHits * 11);
    }

    if (intent.preferredPropertyType && cl.propertyType === intent.preferredPropertyType) {
      intentMatch = Math.min(100, intentMatch + 8);
    }
    if (intent.exactBedrooms !== null) {
      if (cl.bedrooms === intent.exactBedrooms) {
        intentMatch = Math.min(100, intentMatch + 10);
      } else {
        intentMatch = Math.max(15, intentMatch - 30);
      }
    } else if (intent.minBedrooms && cl.bedrooms >= intent.minBedrooms) {
      intentMatch = Math.min(100, intentMatch + 6);
    } else if (intent.minBedrooms && cl.bedrooms < intent.minBedrooms) {
      intentMatch = Math.max(20, intentMatch - 18);
    }

    // Free keyword bonus in title/description
    if (intent.freeKeywords.length > 0) {
      const haystack = normalizePersian(`${cl.canonicalTitle} ${cl.description} ${cl.villageFa || ""}`);
      const hits = intent.freeKeywords.filter((kw) => haystack.includes(kw)).length;
      intentMatch = Math.min(100, intentMatch + Math.min(10, hits * 3));
    }

    // 2. True Value Score (0..100)
    const tripBudgetLimit = tripMaxBudget;
    let trueValue = Math.max(15, Math.min(98, Math.round(74 - priceDeltaVsMedianPercent * 0.75)));
    if (tripBudgetLimit) {
      if (bestOfferPrice.trueTotalToman <= tripBudgetLimit) {
        const headroom = (tripBudgetLimit - bestOfferPrice.trueTotalToman) / tripBudgetLimit;
        trueValue = Math.min(100, Math.round(trueValue + 10 + headroom * 15));
      } else {
        const overRatio = (bestOfferPrice.trueTotalToman - tripBudgetLimit) / tripBudgetLimit;
        trueValue = Math.max(10, Math.round(trueValue - Math.min(55, overRatio * 85)));
      }
    }
    if (crossPlatformSavingsToman >= 250_000) {
      trueValue = Math.min(100, trueValue + 7);
    }
    if (!bestOfferPrice.fitsCapacity) {
      trueValue = Math.max(10, trueValue - 25);
    }

    // 3. Trust & Quality Score (0..100)
    let trustQuality = bayesianRatingScore(cl.rating, cl.reviewCount);
    if (cl.subRatings.cleanliness && cl.subRatings.cleanliness >= 4.7) trustQuality += 5;
    if (cl.subRatings.accuracy && cl.subRatings.accuracy >= 4.7) trustQuality += 5;
    if (cl.instantBooking) trustQuality += 5;
    if (cl.platformCount >= 2) trustQuality += 5;
    trustQuality = Math.min(100, trustQuality);

    // 4. Transparency & Low-Risk Score (0..100)
    let transparency = 92;
    if (bestOfferPrice.baitGapPercent >= 60) transparency -= 28;
    else if (bestOfferPrice.baitGapPercent >= 35) transparency -= 14;
    else if (bestOfferPrice.baitGapPercent <= 10) transparency += 6;

    const highFlags = cl.watchOuts.filter((x) => x.severity === "high").length;
    const medFlags = cl.watchOuts.filter((x) => x.severity === "medium").length;
    transparency -= highFlags * 16 + medFlags * 8;
    if (bestOfferPrice.hasExactDetailPricing) transparency += 5;
    transparency = Math.max(25, Math.min(100, transparency));

    const total = Math.round(
      intentMatch * w.intent +
        trueValue * w.value +
        trustQuality * w.trust +
        transparency * w.transparency
    );

    const scores: ScoreBreakdown = {
      total,
      intentMatch,
      trueValue,
      trustQuality,
      transparency,
    };

    // Active dynamic watch-outs for this specific guest/dayType search
    const activeWatchOuts: WatchOut[] = [...cl.watchOuts];
    if (bestOfferPrice.extraGuestsCount > 0 && bestOfferPrice.extraGuestTotalToman > 0) {
      activeWatchOuts.unshift({
        code: "dynamic_extra_guests",
        label: `+${formatShortToman(bestOfferPrice.extraGuestTotalToman)} هزینه ${toPersianDigits(bestOfferPrice.extraGuestsCount)} نفر اضافه`,
        severity: bestOfferPrice.extraGuestTotalToman >= 1_000_000 ? "medium" : "info",
        detail: `ظرفیت پایه ${toPersianDigits(cl.baseGuests)} نفر است؛ برای ${toPersianDigits(intent.guests)} نفر، هزینه مازاد در قیمت واقعی بالا لحاظ شده است.`,
      });
    }
    if (tripBudgetLimit && bestOfferPrice.trueTotalToman > tripBudgetLimit) {
      activeWatchOuts.unshift({
        code: "over_budget_true",
        label: `قیمت واقعی ${formatShortToman(bestOfferPrice.trueTotalToman - tripBudgetLimit)} بالاتر از سقف بودجه است`,
        severity: "medium",
        detail: "قیمت کارت ممکن است کمتر دیده شود، اما نرخ واقعی برای تعداد نفرات، شب‌ها و روز انتخابی شما از سقف بودجه عبور می‌کند.",
      });
    }

    const { headline, reasons } = buildGroundedVerdict({
      cluster: cl,
      bestOfferPrice,
      crossPlatformSavingsToman,
      priceDeltaVsMedianPercent,
      matchedAmenities,
      missingAmenities,
      dayType: intent.dayType,
      guests: intent.guests,
      scores,
    });

    return {
      cluster: cl,
      rank: 0,
      bestOfferPrice,
      allOfferPrices: offerPrices,
      perPersonToman,
      weekdayTotalToman: weekdayPrice.trueTotalToman,
      weekdayPerPersonToman,
      weekdayShiftSavingsToman,
      weekdayShiftSavingsPercent,
      crossPlatformComparables: [],
      crossPlatformSavingsToman,
      crossPlatformSavingsPercent,
      cityMedianToman,
      priceDeltaVsMedianPercent,
      priceFairness,
      priceDistribution,
      hostQuestions,
      scores,
      matchedAmenities,
      missingAmenities,
      verdictHeadlineFa: headline,
      verdictReasonsFa: reasons,
      activeWatchOuts: activeWatchOuts.slice(0, 4),
    };
  });

  scored.sort((a, b) => b.scores.total - a.scores.total || a.bestOfferPrice.trueTotalToman - b.bestOfferPrice.trueTotalToman);

  // Stage 4: Attach real Cross-Platform Comparables (best peer from OTHER platforms in same hub)
  const allClustersWithPrice = clusters.map((c) => {
    const p = c.offers
      .map((o) => computeOfferTruePrice(o, intent.guests, intent.dayType, nights, customMix))
      .sort((a, b) => a.trueTotalToman - b.trueTotalToman)[0];
    return { cluster: c, price: p };
  });

  scored.forEach((item, idx) => {
    item.rank = idx + 1;
    if (idx < 24) {
      const ownPlatforms = new Set(item.cluster.offers.map((o) => o.platform));
      const peers: CrossPlatformComparable[] = [];
      for (const peer of allClustersWithPrice) {
        if (peer.cluster.hubSlug !== item.cluster.hubSlug) continue;
        if (!peer.price || ownPlatforms.has(peer.price.platform)) continue;
        if (peer.cluster.maxGuests < intent.guests) continue;

        const bedDiff = Math.abs(peer.cluster.bedrooms - item.cluster.bedrooms);
        const typeMatch = peer.cluster.propertyType === item.cluster.propertyType ? 1 : 0.4;
        const poolMatch =
          peer.cluster.amenities.includes("pool") === item.cluster.amenities.includes("pool") ? 1 : 0.3;
        const dist = haversineMeters(
          item.cluster.lat,
          item.cluster.lng,
          peer.cluster.lat,
          peer.cluster.lng
        );
        const distScore = dist !== null ? Math.max(0.2, 1 - Math.min(dist, 15000) / 18000) : 0.55;
        const sim = Math.round(
          (0.35 * (bedDiff === 0 ? 1 : bedDiff === 1 ? 0.6 : 0.2) +
            0.25 * typeMatch +
            0.2 * poolMatch +
            0.2 * distScore) *
            100
        );
        peers.push({
          clusterId: peer.cluster.clusterId,
          title: peer.cluster.canonicalTitle,
          platform: peer.price.platform,
          platformNameFa: peer.price.platformNameFa,
          url: peer.price.url,
          trueTotalToman: peer.price.trueTotalToman,
          priceDiffToman: peer.price.trueTotalToman - item.bestOfferPrice.trueTotalToman,
          rating: peer.cluster.rating,
          reviewCount: peer.cluster.reviewCount,
          bedrooms: peer.cluster.bedrooms,
          maxGuests: peer.cluster.maxGuests,
          similarityPercent: Math.min(97, sim),
          geoDistanceMeters: dist,
        });
      }

      // Pick best 1 peer per distinct rival platform
      const byPlatform = new Map<PlatformId, CrossPlatformComparable>();
      peers
        .sort((a, b) => b.similarityPercent - a.similarityPercent || Math.abs(a.priceDiffToman) - Math.abs(b.priceDiffToman))
        .forEach((p) => {
          if (!byPlatform.has(p.platform)) byPlatform.set(p.platform, p);
        });
      item.crossPlatformComparables = Array.from(byPlatform.values());
    }
  });

  const { aiSummaryFa, topComparisonInsightFa } = buildTopSummary(intent, scored);

  // Average 1-day weekday shift savings across top 10 results
  const topSlice = scored.slice(0, 10);
  const avgWeekdaySavingsPercent =
    topSlice.length > 0
      ? Math.round(topSlice.reduce((s, r) => s + r.weekdayShiftSavingsPercent, 0) / topSlice.length)
      : 0;

  // Spatial Savings Tip: compare primary searched hub vs cheaper neighboring hub in same region
  let spatialSavingTip: SpatialSavingTip | null = null;
  const primaryHubSlug = intent.hubSlugs.length === 1 ? intent.hubSlugs[0] : scored[0]?.cluster.hubSlug;
  const primaryHubDef = HUBS.find((h) => h.slug === primaryHubSlug);
  const primaryMedian = primaryHubSlug ? hubMedians.get(primaryHubSlug) || 0 : 0;

  if (primaryHubDef && primaryMedian > 0) {
    const regionalPeers = HUBS.filter(
      (h) => h.slug !== primaryHubDef.slug && h.region === primaryHubDef.region
    )
      .map((h) => ({ hub: h, med: hubMedians.get(h.slug) || 0 }))
      .filter((x) => x.med > 0 && x.med < primaryMedian * 0.92)
      .sort((a, b) => a.med - b.med);

    const bestNeighbor = regionalPeers[0];
    if (bestNeighbor) {
      const savingsToman = Math.round(primaryMedian - bestNeighbor.med);
      const savingsPercent = Math.round((savingsToman / primaryMedian) * 100);
      spatialSavingTip = {
        fromHubSlug: primaryHubDef.slug,
        fromHubFa: primaryHubDef.labelFa,
        toHubSlug: bestNeighbor.hub.slug,
        toHubFa: bestNeighbor.hub.labelFa,
        savingsToman,
        savingsPercent,
        messageFa: `نکته مکانی: میانگین قیمت واقعی در «${bestNeighbor.hub.labelFa}» حدود ${toPersianDigits(savingsPercent)}٪ (${formatShortToman(savingsToman)}) ارزان‌تر از «${primaryHubDef.labelFa}» است!`,
      };
    }
  }

  // Stage 5: Counterfactual Query Relaxation Suggestions when strict matches are low
  const effectiveBudget = tripMaxBudget;
  const strictInBudgetCount = effectiveBudget
    ? scored.filter((r) => r.bestOfferPrice.trueTotalToman <= effectiveBudget && r.bestOfferPrice.fitsCapacity).length
    : scored.filter((r) => r.bestOfferPrice.fitsCapacity).length;

  const nonBudgetPolicy: FilterPolicy = { ...strictPolicy, budgetMode: "off" };
  const counterfactuals: CounterfactualSuggestion[] = [];
  const shouldSuggestRelaxation = strictMatchCount < 5 || scored.length < 6;

  if (shouldSuggestRelaxation) {
    // 1) Shift to weekday (preserving amenities, bedrooms, hub, type)
    if (intent.dayType !== "weekday") {
      const wkCount = clusters.filter((cl) => {
        if (!matchesPolicy(cl, nonBudgetPolicy)) return false;
        const p = cl.offers
          .map((o) => computeOfferTruePrice(o, intent.guests, "weekday", nights).trueTotalToman)
          .sort((a, b) => a - b)[0];
        return !effectiveBudget || p <= effectiveBudget;
      }).length;
      if (wkCount > strictMatchCount) {
        counterfactuals.push({
          id: "cf_weekday",
          action: "shift_weekday",
          labelFa: `اگر وسط هفته بیای: ${toPersianDigits(wkCount)} ویلای منطبق در دسترسه`,
          matchedCount: wkCount,
        });
      }
    }

    // 2) Expand budget by +25% (min +1.5M per night), checking against ALL non-budget matching clusters!
    if (intent.maxBudgetToman) {
      const bump = Math.max(1_500_000, Math.round((intent.maxBudgetToman * 0.25) / 500_000) * 500_000);
      const nextBudgetPerNight = intent.maxBudgetToman + bump;
      const nextBudgetTotal =
        intent.budgetScope === "total" ? nextBudgetPerNight : nextBudgetPerNight * nights;
      const expandedCount = clusters.filter((cl) => {
        if (!matchesPolicy(cl, nonBudgetPolicy)) return false;
        const price = clusterBestPriceMap.get(cl.clusterId) ?? Infinity;
        return price <= nextBudgetTotal;
      }).length;
      if (expandedCount > strictMatchCount) {
        counterfactuals.push({
          id: "cf_budget",
          action: "expand_budget",
          labelFa: `با ${formatShortToman(bump)} بودجه بیشتر: ${toPersianDigits(expandedCount)} گزینه باز می‌شه`,
          matchedCount: expandedCount,
          targetBudgetToman: nextBudgetPerNight,
        });
      }
    }

    // 3) Neighboring cheaper hub
    if (spatialSavingTip) {
      const neighborPolicy: FilterPolicy = { ...strictPolicy, enforceHub: false, enforceSubArea: false };
      const neighborCount = clusters.filter(
        (cl) => cl.hubSlug === spatialSavingTip!.toHubSlug && matchesPolicy(cl, neighborPolicy)
      ).length;
      if (neighborCount > 0) {
        counterfactuals.push({
          id: "cf_hub",
          action: "switch_hub",
          labelFa: `در «${spatialSavingTip.toHubFa}»: ${toPersianDigits(neighborCount)} گزینه خوش‌قیمت‌تر هست`,
          matchedCount: neighborCount,
          targetHubSlug: spatialSavingTip.toHubSlug,
        });
      }
    }

    // 4) Relax instantOnly
    if (instantOnly) {
      const allInstCount = clusters.filter((cl) =>
        matchesPolicy(cl, { ...strictPolicy, enforceInstant: false })
      ).length;
      if (allInstCount > strictMatchCount) {
        counterfactuals.push({
          id: "cf_instant",
          action: "relax_instant",
          labelFa: `برداشتن شرط «فقط رزرو آنی»: ${toPersianDigits(allInstCount)} اقامتگاه`,
          matchedCount: allInstCount,
        });
      }
    }

    // 5) Relax single-platform filter
    if (platformFilter && platformFilter !== "all") {
      const allPlatCount = clusters.filter((cl) =>
        matchesPolicy(cl, { ...strictPolicy, enforcePlatform: false })
      ).length;
      if (allPlatCount > strictMatchCount) {
        counterfactuals.push({
          id: "cf_platforms",
          action: "all_platforms",
          labelFa: `جست‌وجو در همه ۳ سایت: ${toPersianDigits(allPlatCount)} اقامتگاه`,
          matchedCount: allPlatCount,
        });
      }
    }
  }

  return {
    results: scored,
    totalCandidates,
    strictMatchCount,
    relaxedConstraintsFa,
    aiSummaryFa,
    topComparisonInsightFa,
    avgWeekdaySavingsPercent,
    spatialSavingTip,
    counterfactuals: counterfactuals.slice(0, 3),
    strictInBudgetCount,
  };
}

function buildGroundedVerdict(params: {
  cluster: PropertyCluster;
  bestOfferPrice: RankedPropertyResult["bestOfferPrice"];
  crossPlatformSavingsToman: number;
  priceDeltaVsMedianPercent: number;
  matchedAmenities: AmenityKey[];
  missingAmenities: AmenityKey[];
  dayType: DayType;
  guests: number;
  scores: ScoreBreakdown;
}): { headline: string; reasons: string[] } {
  const {
    cluster,
    bestOfferPrice,
    crossPlatformSavingsToman,
    priceDeltaVsMedianPercent,
    matchedAmenities,
    missingAmenities,
  } = params;

  const reasons: string[] = [];

  if (crossPlatformSavingsToman >= 150_000) {
    reasons.push(
      `مقایسه چندسایتی: در ${bestOfferPrice.platformNameFa} دقیقاً ${formatToman(crossPlatformSavingsToman)} ارزان‌تر از پلتفرم رقیب است.`
    );
  }

  if (priceDeltaVsMedianPercent <= -10) {
    reasons.push(
      `قیمت واقعی ${toPersianDigits(Math.abs(priceDeltaVsMedianPercent))}٪ پایین‌تر از میانگین ${cluster.hubFa} است.`
    );
  } else if (priceDeltaVsMedianPercent <= 10) {
    reasons.push(`قیمت واقعی هم‌تراز میانگین منصفانه بازار در ${cluster.hubFa} است.`);
  } else {
    reasons.push(
      `قیمت ${toPersianDigits(priceDeltaVsMedianPercent)}٪ بالاتر از میانگین منطقه است اما کیفیت/امکانات بالاتری ارائه می‌دهد.`
    );
  }

  if (matchedAmenities.length > 0) {
    reasons.push(
      `تطابق کامل با امکانات درخواستی: ${matchedAmenities.map((a) => AMENITY_META[a].shortFa).join("، ")}.`
    );
  }
  if (missingAmenities.length > 0) {
    reasons.push(
      `تذکر شفاف: ویژگی «${missingAmenities.map((a) => AMENITY_META[a].shortFa).join("، ")}» در متن آگهی تایید نشده است.`
    );
  }

  if (cluster.rating >= 4.7 && cluster.reviewCount >= 10) {
    reasons.push(
      `اعتماد بالا با امتیاز ${toPersianDigits(cluster.rating)} از ${toPersianDigits(cluster.reviewCount)} نظر واقعی${cluster.instantBooking ? " و رزرو آنی قطعی" : ""}.`
    );
  } else if (cluster.instantBooking) {
    reasons.push("دارای رزرو آنی و قطعی بدون معطلی برای تایید میزبان.");
  }

  let headline = "متعادل‌ترین انتخاب بر اساس قیمت واقعی و کیفیت";
  if (crossPlatformSavingsToman >= 250_000) {
    headline = `صرفه‌جویی ${formatShortToman(crossPlatformSavingsToman)} با مقایسه بین پلتفرم‌ها`;
  } else if (priceDeltaVsMedianPercent <= -15 && cluster.rating >= 4.5) {
    headline = "شکار خوش‌قیمت با امتیاز مطمئن مسافران";
  } else if (cluster.rating >= 4.8 && cluster.reviewCount >= 20) {
    headline = "بالاترین ثبات کیفیت و رضایت مسافران";
  } else if (bestOfferPrice.baitGapPercent >= 45) {
    headline = "مناسب، اما با جهش قابل‌توجه نسبت به قیمت پایه کارت";
  }

  return { headline, reasons: reasons.slice(0, 3) };
}

function buildTopSummary(
  intent: ParsedIntent,
  ranked: RankedPropertyResult[]
): { aiSummaryFa: string; topComparisonInsightFa: string } {
  if (ranked.length === 0) {
    return {
      aiSummaryFa: "نتیجه‌ای با این فیلترهای دقیق پیدا نشد. سقف بودجه یا محدوده مقصد را کمی بازتر کنید.",
      topComparisonInsightFa: "",
    };
  }

  const top1 = ranked[0];
  const top2 = ranked[1];
  const multiCount = ranked.filter((r) => r.cluster.platformCount >= 2).length;
  const avgJump = Math.round(
    ranked.slice(0, 10).reduce((s, r) => s + Math.max(0, r.bestOfferPrice.baitGapPercent), 0) /
      Math.min(10, ranked.length)
  );

  const aiSummaryFa = `بین ${toPersianDigits(ranked.length)} اقامتگاه بررسی‌شده برای ${toPersianDigits(intent.guests)} نفر در ${DAY_TYPE_LABELS[intent.dayType]}، «${top1.cluster.canonicalTitle}» در ${top1.bestOfferPrice.platformNameFa} با قیمت تمام‌شده ${formatToman(top1.bestOfferPrice.trueTotalToman)} (امتیاز کل ${toPersianDigits(top1.scores.total)}/۱۰۰) رتبه ۱ شد.${avgJump >= 12 ? ` میانگین اختلاف قیمت کارت با قیمت واقعی در این جست‌وجو ${toPersianDigits(avgJump)}٪ بود که تربِ ویلا آن را شفاف محاسبه کرد.` : ""}${multiCount > 0 ? ` همچنین ${toPersianDigits(multiCount)} اقامتگاه مشترک بین چند پلتفرم تطبیق و مقایسه شد.` : ""}`;

  let topComparisonInsightFa = "";
  if (top2) {
    const diff = top2.bestOfferPrice.trueTotalToman - top1.bestOfferPrice.trueTotalToman;
    if (diff > 100_000) {
      topComparisonInsightFa = `مقایسه رتبه ۱ و ۲: گزینه اول ${formatShortToman(diff)} ارزان‌تر از «${top2.cluster.canonicalTitle}» تمام می‌شود و ${top1.cluster.rating >= top2.cluster.rating ? "امتیاز بالاتری هم دارد" : `در عوض گزینه دوم امتیاز ${toPersianDigits(top2.cluster.rating)} دارد`}.`;
    } else if (diff < -100_000) {
      topComparisonInsightFa = `مقایسه رتبه ۱ و ۲: اگر اولویت صرفاً هزینه کمتر است، رتبه ۲ («${top2.cluster.canonicalTitle}») حدود ${formatShortToman(Math.abs(diff))} ارزان‌تر است، اما رتبه ۱ در تطابق امکانات و شفافیت/کیفیت امتیاز بهتری گرفت.`;
    } else {
      topComparisonInsightFa = `رتبه ۱ و ۲ قیمت واقعی تقریباً یکسانی دارند؛ برتری رتبه ۱ به دلیل امتیاز اعتماد (${toPersianDigits(top1.scores.trustQuality)}) و تطابق دقیق‌تر با نیاز شماست.`;
    }
  }

  return { aiSummaryFa, topComparisonInsightFa };
}
