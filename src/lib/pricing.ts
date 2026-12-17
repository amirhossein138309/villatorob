import type {
  CustomNightMix,
  DayType,
  MarketPriceBin,
  MarketPriceDistribution,
  NormalizedOffer,
  OfferTruePrice,
  PriceFairness,
  TripNights,
} from "./types";
import { toPersianDigits } from "./persian";

/**
 * Returns realistic Iranian multi-night composition when no explicit calendar range is provided.
 */
export function getTripNightMix(
  dayType: DayType,
  nights: TripNights = 1
): { weekday: number; weekend: number; holiday: number; breakdownFa: string } {
  const safeN = Math.max(1, Math.min(14, Math.round(nights)));
  if (dayType === "weekday") {
    return {
      weekday: safeN,
      weekend: 0,
      holiday: 0,
      breakdownFa: `${toPersianDigits(safeN)} شب وسط هفته`,
    };
  }
  if (dayType === "weekend") {
    if (safeN === 1) return { weekday: 0, weekend: 1, holiday: 0, breakdownFa: "۱ شب آخر هفته" };
    if (safeN === 2) return { weekday: 0, weekend: 2, holiday: 0, breakdownFa: "۲ شب آخر هفته (پنج‌شنبه و جمعه)" };
    const wknd = Math.min(2, safeN);
    const wkdy = safeN - wknd;
    return {
      weekday: wkdy,
      weekend: wknd,
      holiday: 0,
      breakdownFa: `${toPersianDigits(wkdy)} شب وسط هفته + ${toPersianDigits(wknd)} شب آخر هفته`,
    };
  }
  // holiday
  if (safeN <= 2) {
    return {
      weekday: 0,
      weekend: 0,
      holiday: safeN,
      breakdownFa: `${toPersianDigits(safeN)} شب تعطیلات پیک`,
    };
  }
  const hol = Math.min(2, safeN);
  const wknd = safeN - hol;
  return {
    weekday: 0,
    weekend: wknd,
    holiday: hol,
    breakdownFa: `${toPersianDigits(wknd)} شب آخر هفته + ${toPersianDigits(hol)} شب تعطیلات`,
  };
}

export function computeOfferTruePrice(
  offer: NormalizedOffer,
  guests: number,
  dayType: DayType,
  nights: TripNights = 1,
  customMix?: CustomNightMix | null
): OfferTruePrice {
  const mix = customMix
    ? {
        weekday: customMix.weekdayNights,
        weekend: customMix.weekendNights,
        holiday: customMix.holidayNights,
        breakdownFa: customMix.breakdownFa,
      }
    : getTripNightMix(dayType, nights);

  const effectiveNights = Math.max(1, mix.weekday + mix.weekend + mix.holiday);

  const nightBaseToman =
    mix.weekday * offer.pricing.weekdayToman +
    mix.weekend * offer.pricing.weekendToman +
    mix.holiday * offer.pricing.holidayToman;

  const extraGuestsCount = Math.max(0, guests - offer.baseGuests);
  const extraGuestTotalToman =
    extraGuestsCount *
    (mix.weekday * offer.pricing.extraGuestWeekdayToman +
      (mix.weekend + mix.holiday) * offer.pricing.extraGuestWeekendToman);

  const trueTotalToman = nightBaseToman + extraGuestTotalToman;
  const avgPerNightToman = Math.round(trueTotalToman / effectiveNights);

  const advSingle =
    offer.advertisedMinPriceToman > 0
      ? offer.advertisedMinPriceToman
      : Math.round(nightBaseToman / effectiveNights);
  const advertisedTotalToman = advSingle * effectiveNights;
  const baitGapPercent =
    advertisedTotalToman > 0
      ? Math.round(((trueTotalToman - advertisedTotalToman) / advertisedTotalToman) * 100)
      : 0;

  return {
    offerId: offer.id,
    platform: offer.platform,
    platformNameFa: offer.platformNameFa,
    url: offer.url,
    nights: effectiveNights,
    nightBreakdownFa: mix.breakdownFa,
    advertisedMinPriceToman: advSingle,
    advertisedTotalToman,
    nightBaseToman,
    extraGuestsCount,
    extraGuestTotalToman,
    trueTotalToman,
    avgPerNightToman,
    baitGapPercent,
    hasExactDetailPricing: offer.pricing.hasExactDetailPricing,
    fitsCapacity: guests <= offer.maxGuests,
  };
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function classifyPriceFairness(
  trueTotalToman: number,
  cityMedianToman: number,
  baitGapPercent: number
): { fairness: PriceFairness; deltaPercent: number } {
  if (cityMedianToman <= 0) {
    return { fairness: "fair", deltaPercent: 0 };
  }
  const deltaPercent = Math.round(((trueTotalToman - cityMedianToman) / cityMedianToman) * 100);

  if (baitGapPercent >= 85 || deltaPercent <= -55) {
    return { fairness: "suspicious", deltaPercent };
  }
  if (deltaPercent <= -12) {
    return { fairness: "bargain", deltaPercent };
  }
  if (deltaPercent >= 25) {
    return { fairness: "premium", deltaPercent };
  }
  return { fairness: "fair", deltaPercent };
}

export function buildMarketPriceDistribution(
  hubFa: string,
  hubPrices: number[],
  currentPrice: number
): MarketPriceDistribution {
  const valid = hubPrices.filter((p) => p > 0).sort((a, b) => a - b);
  if (valid.length === 0) {
    return {
      hubFa,
      sampleCount: 1,
      minToman: currentPrice,
      medianToman: currentPrice,
      maxToman: currentPrice,
      bins: [{ fromToman: currentPrice, toToman: currentPrice, count: 1 }],
      activeBinIndex: 0,
      percentileCheap: 50,
    };
  }

  // Trim extreme top 5% outlier for readable histogram scale while keeping actual min/max
  const minToman = valid[0];
  const maxToman = valid[valid.length - 1];
  const p95 = valid[Math.min(valid.length - 1, Math.floor(valid.length * 0.95))];
  const upperBound = Math.max(p95, currentPrice, minToman + 500_000);
  const binCount = 8;
  const step = Math.max(100_000, Math.ceil((upperBound - minToman) / binCount));

  const bins: MarketPriceBin[] = Array.from({ length: binCount }, (_, idx) => ({
    fromToman: minToman + idx * step,
    toToman: minToman + (idx + 1) * step,
    count: 0,
  }));

  for (const p of valid) {
    const bIdx = Math.min(binCount - 1, Math.max(0, Math.floor((p - minToman) / step)));
    bins[bIdx].count++;
  }

  const activeBinIndex = Math.min(
    binCount - 1,
    Math.max(0, Math.floor((currentPrice - minToman) / step))
  );

  const cheaperOrEqual = valid.filter((p) => p <= currentPrice).length;
  const percentileCheap = Math.max(
    1,
    Math.min(99, Math.round((cheaperOrEqual / valid.length) * 100))
  );

  return {
    hubFa,
    sampleCount: valid.length,
    minToman,
    medianToman: Math.round(median(valid)),
    maxToman,
    bins,
    activeBinIndex,
    percentileCheap,
  };
}
