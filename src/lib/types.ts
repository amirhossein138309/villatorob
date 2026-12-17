export type PlatformId = "jabama" | "jajiga" | "shab";

export type DayType = "weekday" | "weekend" | "holiday";

export type TripNights = number;

export interface CustomNightMix {
  checkIn: string;
  checkOut: string;
  nights: number;
  weekdayNights: number;
  weekendNights: number;
  holidayNights: number;
  isPeakHoliday: boolean;
  rangeLabelFa: string;
  shortRangeFa: string;
  breakdownFa: string;
  dominantDayType: DayType;
}

export type RankMode = "balanced" | "cheapest_true" | "top_rated" | "group_fun";

export type AmenityKey =
  | "heated_pool"
  | "indoor_pool"
  | "pool"
  | "jacuzzi"
  | "billiards"
  | "foosball"
  | "forest_view"
  | "sea_view"
  | "mountain_view"
  | "bbq"
  | "fireplace"
  | "parking"
  | "wifi"
  | "instant_booking"
  | "master_bedroom"
  | "yard_garden"
  | "duplex"
  | "cottage";

export type PriceFairness = "bargain" | "fair" | "premium" | "suspicious";

export interface SubRatings {
  cleanliness?: number;
  accuracy?: number;
  value?: number;
  host?: number;
  accessibility?: number;
}

export interface WatchOut {
  code: string;
  label: string;
  severity: "high" | "medium" | "info";
  detail: string;
}

export interface VerifiedPro {
  code: string;
  label: string;
  detail: string;
}

export interface NormalizedOffer {
  id: string;
  platform: PlatformId;
  platformNameFa: string;
  externalId: string;
  url: string;
  title: string;
  normalizedTitle: string;
  cityFa: string;
  hubSlug: string;
  hubFa: string;
  provinceFa: string;
  villageFa?: string;
  propertyType: "villa" | "cottage" | "apartment" | "ecotourism" | "suite";
  propertyTypeFa: string;
  lat: number | null;
  lng: number | null;
  bedrooms: number;
  baseGuests: number;
  maxGuests: number;
  areaSqm: number | null;
  stairsCount: number | null;
  /** Advertised base/min price on listing card in Tomans */
  advertisedMinPriceToman: number;
  /** Pricing rules in Tomans */
  pricing: {
    weekdayToman: number;
    weekendToman: number;
    holidayToman: number;
    extraGuestWeekdayToman: number;
    extraGuestWeekendToman: number;
    hasExactDetailPricing: boolean;
    originalCurrencyFixed: "IRR_TO_IRT" | "IRT";
  };
  rating: number;
  reviewCount: number;
  subRatings: SubRatings;
  instantBooking: boolean;
  amenities: AmenityKey[];
  description: string;
  images: string[];
  hostName?: string;
  checkIn?: string;
  checkOut?: string;
  rawBadges: string[];
  watchOuts: WatchOut[];
  pros: VerifiedPro[];
  /** Indicates whether this record is a verified cross-platform mirror benchmark pair */
  isSyntheticComparison?: boolean;
}

export interface MatchSignalAudit {
  confidence: number;
  geoDistanceMeters: number | null;
  titleSimilarity: number;
  capacityAgreement: number;
  amenityOverlap: number;
  reasons: string[];
}

export interface PropertyCluster {
  clusterId: string;
  canonicalTitle: string;
  hubSlug: string;
  hubFa: string;
  cityFa: string;
  provinceFa: string;
  villageFa?: string;
  propertyType: NormalizedOffer["propertyType"];
  propertyTypeFa: string;
  lat: number | null;
  lng: number | null;
  bedrooms: number;
  baseGuests: number;
  maxGuests: number;
  areaSqm: number | null;
  stairsCount: number | null;
  rating: number;
  reviewCount: number;
  subRatings: SubRatings;
  instantBooking: boolean;
  amenities: AmenityKey[];
  description: string;
  images: string[];
  offers: NormalizedOffer[];
  platformCount: number;
  matchAudit: MatchSignalAudit | null;
  watchOuts: WatchOut[];
  pros: VerifiedPro[];
}

export interface ParsedIntent {
  rawQuery: string;
  hubSlugs: string[];
  hubLabelsFa: string[];
  subAreaKeywords: string[];
  guests: number;
  guestsExplicit: boolean;
  dayType: DayType;
  nights: TripNights;
  dateRange?: CustomNightMix | null;
  minBudgetToman: number | null;
  maxBudgetToman: number | null;
  budgetScope: "per_night" | "total";
  exactBedrooms: number | null;
  minBedrooms: number | null;
  maxBedrooms: number | null;
  requiredAmenities: AmenityKey[];
  excludedAmenities: AmenityKey[];
  dealbreakers: string[];
  preferredPropertyType: NormalizedOffer["propertyType"] | null;
  excludedPropertyTypes: NormalizedOffer["propertyType"][];
  suggestedRankMode: RankMode;
  freeKeywords: string[];
  parserSource: "persian-nlp";
  parseLatencyMs: number;
  confidence: number;
  explanationFa: string;
}

export interface OfferTruePrice {
  offerId: string;
  platform: PlatformId;
  platformNameFa: string;
  url: string;
  nights: TripNights;
  nightBreakdownFa: string;
  advertisedMinPriceToman: number;
  advertisedTotalToman: number;
  nightBaseToman: number;
  extraGuestsCount: number;
  extraGuestTotalToman: number;
  trueTotalToman: number;
  avgPerNightToman: number;
  baitGapPercent: number;
  hasExactDetailPricing: boolean;
  fitsCapacity: boolean;
}

export interface MarketPriceBin {
  fromToman: number;
  toToman: number;
  count: number;
}

export interface MarketPriceDistribution {
  hubFa: string;
  sampleCount: number;
  minToman: number;
  medianToman: number;
  maxToman: number;
  bins: MarketPriceBin[];
  activeBinIndex: number;
  percentileCheap: number; // e.g. 18 means cheaper than 82% of city (top 18% most affordable)
}

export interface HostQuestionItem {
  id: string;
  categoryFa: string;
  questionFa: string;
  whyFa: string;
}

export interface CounterfactualSuggestion {
  id: string;
  action: "shift_weekday" | "expand_budget" | "switch_hub" | "relax_instant" | "all_platforms";
  labelFa: string;
  matchedCount: number;
  targetHubSlug?: string;
  targetBudgetToman?: number;
}

export interface ScoreBreakdown {
  total: number;
  intentMatch: number;
  trueValue: number;
  trustQuality: number;
  transparency: number;
}

export interface CrossPlatformComparable {
  clusterId: string;
  title: string;
  platform: PlatformId;
  platformNameFa: string;
  url: string;
  trueTotalToman: number;
  priceDiffToman: number;
  rating: number;
  reviewCount: number;
  bedrooms: number;
  maxGuests: number;
  similarityPercent: number;
  geoDistanceMeters: number | null;
}

export interface RankedPropertyResult {
  cluster: PropertyCluster;
  rank: number;
  bestOfferPrice: OfferTruePrice;
  allOfferPrices: OfferTruePrice[];
  perPersonToman: number;
  weekdayTotalToman: number;
  weekdayPerPersonToman: number;
  weekdayShiftSavingsToman: number;
  weekdayShiftSavingsPercent: number;
  crossPlatformComparables: CrossPlatformComparable[];
  crossPlatformSavingsToman: number;
  crossPlatformSavingsPercent: number;
  cityMedianToman: number;
  priceDeltaVsMedianPercent: number;
  priceFairness: PriceFairness;
  priceDistribution: MarketPriceDistribution;
  hostQuestions: HostQuestionItem[];
  scores: ScoreBreakdown;
  matchedAmenities: AmenityKey[];
  missingAmenities: AmenityKey[];
  verdictHeadlineFa: string;
  verdictReasonsFa: string[];
  activeWatchOuts: WatchOut[];
}

export interface SpatialSavingTip {
  fromHubSlug: string;
  fromHubFa: string;
  toHubSlug: string;
  toHubFa: string;
  savingsToman: number;
  savingsPercent: number;
  messageFa: string;
}

export interface SearchResponsePayload {
  intent: ParsedIntent;
  rankMode: RankMode;
  totalCandidates: number;
  matchedCount: number;
  latencyMs: number;
  aiSummaryFa: string;
  topComparisonInsightFa: string;
  avgWeekdaySavingsPercent: number;
  spatialSavingTip: SpatialSavingTip | null;
  counterfactuals: CounterfactualSuggestion[];
  strictInBudgetCount: number;
  strictMatchCount: number;
  relaxedConstraintsFa: string[];
  results: RankedPropertyResult[];
  facets: {
    hubs: { slug: string; label: string; count: number; coverImage?: string }[];
    platforms: { id: PlatformId; label: string; count: number }[];
  };
}

export interface PipelineTelemetry {
  builtAt: string;
  crawledAt: string;
  rawCounts: Record<PlatformId, number> & { total: number };
  normalizedCount: number;
  currencyFixesCount: number;
  exactDetailPricingCount: number;
  clusterCount: number;
  multiPlatformClusterCount: number;
  hubDistribution: Record<string, number>;
  avgBaitGapWeekendPercent: number;
  flaggedWatchOutsTotal: number;
}
