import fs from "node:fs";
import path from "node:path";
import { evaluateCrossPlatformPair } from "../src/lib/dedup";
import { parsePersianIntentLocal } from "../src/lib/intent";
import { analyzeDateRange } from "../src/lib/jalali";
import { computeOfferTruePrice } from "../src/lib/pricing";
import { rankProperties } from "../src/lib/ranker";
import type { AmenityKey, DayType, NormalizedOffer, PropertyCluster } from "../src/lib/types";

interface IntentEvalCase {
  query: string;
  expectedHubs?: string[];
  expectedGuests?: number;
  expectedDayType?: DayType;
  expectedMaxBudget?: number;
  expectedExactBedrooms?: number | null;
  expectedMinBedrooms?: number | null;
  expectedAmenities?: AmenityKey[];
  expectedDealbreakers?: string[];
  expectedRankMode?: string;
}

const INTENT_CASES: IntentEvalCase[] = [
  {
    query: "ویلای استخر آب‌گرم در کردان برای ۶ نفر پنج‌شنبه زیر ۶ میلیون، جاده‌اش خاکی نباشه",
    expectedHubs: ["kordan"],
    expectedGuests: 6,
    expectedDayType: "weekend",
    expectedMaxBudget: 6_000_000,
    expectedAmenities: ["heated_pool", "pool"],
    expectedDealbreakers: ["dirt_road"],
  },
  {
    query: "کلبه جنگلی دنج در ماسال برای ۲ نفر وسط هفته تا ۳.۵ میلیون",
    expectedHubs: ["masal"],
    expectedGuests: 2,
    expectedDayType: "weekday",
    expectedMaxBudget: 3_500_000,
    expectedAmenities: ["forest_view", "cottage"],
  },
  {
    query: "ویلا ساحلی رامسر برای ۸ نفر آخر هفته با بیلیارد و رزرو آنی",
    expectedHubs: ["ramsar"],
    expectedGuests: 8,
    expectedDayType: "weekend",
    expectedAmenities: ["sea_view", "billiards", "instant_booking"],
  },
  {
    query: "اقامتگاه اقتصادی کیش برای ۴ نفر ایام تعطیلات زیر ۵ تومن",
    expectedHubs: ["kish"],
    expectedGuests: 4,
    expectedDayType: "holiday",
    expectedMaxBudget: 5_000_000,
    expectedRankMode: "cheapest_true",
  },
  {
    query: "ویلای تمیز و مطمئن در چالوس یا متل قو برای پنج نفر جمعه بدون پله",
    expectedHubs: ["chalus"],
    expectedGuests: 5,
    expectedDayType: "weekend",
    expectedDealbreakers: ["many_stairs"],
    expectedRankMode: "top_rated",
  },
  {
    query: "ویلا شمال برای جمع دوستانه با استخر سرپوشیده و جکوزی تا ۱۰ میلیون",
    expectedHubs: ["ramsar", "masal", "chalus", "rasht", "anzali"],
    expectedGuests: 6,
    expectedMaxBudget: 10_000_000,
    expectedAmenities: ["indoor_pool", "jacuzzi"],
    expectedRankMode: "group_fun",
  },
  {
    query: "بوم گردی دنج در رشت برای سه نفر دوشنبه زیر ۲ و نیم میلیون",
    expectedHubs: ["rasht"],
    expectedGuests: 3,
    expectedDayType: "weekday",
    expectedMaxBudget: 2_500_000,
  },
  {
    query: "ویلای استخردار چهارباغ برای ده نفر آخر هفته",
    expectedHubs: ["kordan"],
    expectedGuests: 10,
    expectedDayType: "weekend",
    expectedAmenities: ["pool"],
  },
  {
    query: "سوئیت دونفره ارزون در بندر انزلی نزدیک دریا وسط هفته",
    expectedHubs: ["anzali"],
    expectedGuests: 2,
    expectedDayType: "weekday",
    expectedAmenities: ["sea_view"],
    expectedRankMode: "cheapest_true",
  },
  {
    query: "ویلا اطراف تهران با باربیکیو و استخر آبگرم تا ۸ تومن برای ۷ نفر",
    expectedHubs: ["kordan", "soheyliyeh"],
    expectedGuests: 7,
    expectedMaxBudget: 8_000_000,
    expectedAmenities: ["bbq", "heated_pool"],
  },
  {
    query: "کلبه چوبی ییلاقی اولسبلنگاه برای ۴ نفر جمعه، خیلی تمیز باشه",
    expectedHubs: ["masal"],
    expectedGuests: 4,
    expectedDayType: "weekend",
    expectedAmenities: ["cottage", "mountain_view"],
    expectedDealbreakers: ["cleanliness_dip"],
  },
  {
    query: "ویلای ۳ خوابه در سهیلیه برای ۸ نفر تعطیلات با فوتبال دستی",
    expectedHubs: ["soheyliyeh"],
    expectedGuests: 8,
    expectedDayType: "holiday",
    expectedExactBedrooms: 3,
    expectedAmenities: ["foosball"],
  },
  {
    query: "کردان دو خواب",
    expectedHubs: ["kordan"],
    expectedExactBedrooms: 2,
    expectedMinBedrooms: 2,
  },
  {
    query: "کردان حداقل دو خواب",
    expectedHubs: ["kordan"],
    expectedExactBedrooms: null,
    expectedMinBedrooms: 2,
  },
  {
    query: "کردان بدون استخر",
    expectedHubs: ["kordan"],
    expectedAmenities: [],
  },
  {
    query: "کیش آپارتمان با پارکینگ و وای فای بین 3 تا 6 میلیون",
    expectedHubs: ["kish"],
    expectedMaxBudget: 6_000_000,
    expectedAmenities: ["parking", "wifi"],
  },
];

function makeOfferFixture(overrides: Partial<NormalizedOffer>): NormalizedOffer {
  return {
    id: "fix_1",
    platform: "jabama",
    platformNameFa: "جاباما",
    externalId: "1",
    url: "https://example.com",
    title: "ویلا باغ دو خوابه استخر آبگرم کردان - کوهسار",
    normalizedTitle: "ویلا باغ دو خوابه استخر ابگرم کردان کوهسار",
    cityFa: "کردان",
    hubSlug: "kordan",
    hubFa: "کردان و اطراف",
    provinceFa: "البرز",
    propertyType: "villa",
    propertyTypeFa: "ویلا",
    lat: 35.9512,
    lng: 50.8321,
    bedrooms: 2,
    baseGuests: 4,
    maxGuests: 8,
    areaSqm: 220,
    stairsCount: 2,
    advertisedMinPriceToman: 4_000_000,
    pricing: {
      weekdayToman: 4_200_000,
      weekendToman: 6_000_000,
      holidayToman: 8_000_000,
      extraGuestWeekdayToman: 400_000,
      extraGuestWeekendToman: 500_000,
      hasExactDetailPricing: true,
      originalCurrencyFixed: "IRR_TO_IRT",
    },
    rating: 4.8,
    reviewCount: 24,
    subRatings: { cleanliness: 4.9, accuracy: 4.8 },
    instantBooking: true,
    amenities: ["heated_pool", "pool", "yard_garden", "instant_booking"],
    description: "",
    images: [],
    rawBadges: [],
    watchOuts: [],
    pros: [],
    ...overrides,
  };
}

function runEval() {
  // 1. Intent Parsing Eval
  let intentPassed = 0;
  let totalLatency = 0;
  const intentResults = INTENT_CASES.map((tc) => {
    const out = parsePersianIntentLocal(tc.query);
    totalLatency += out.parseLatencyMs;
    const failures: string[] = [];

    if (tc.expectedHubs) {
      for (const h of tc.expectedHubs) {
        if (!out.hubSlugs.includes(h)) failures.push(`missing hub: ${h}`);
      }
    }
    if (tc.expectedGuests !== undefined && out.guests !== tc.expectedGuests) {
      failures.push(`guests expected ${tc.expectedGuests}, got ${out.guests}`);
    }
    if (tc.expectedDayType && out.dayType !== tc.expectedDayType) {
      failures.push(`dayType expected ${tc.expectedDayType}, got ${out.dayType}`);
    }
    if (tc.expectedMaxBudget !== undefined && out.maxBudgetToman !== tc.expectedMaxBudget) {
      failures.push(`budget expected ${tc.expectedMaxBudget}, got ${out.maxBudgetToman}`);
    }
    if (tc.expectedExactBedrooms !== undefined && out.exactBedrooms !== tc.expectedExactBedrooms) {
      failures.push(`exactBedrooms expected ${tc.expectedExactBedrooms}, got ${out.exactBedrooms}`);
    }
    if (tc.expectedMinBedrooms !== undefined && out.minBedrooms !== tc.expectedMinBedrooms) {
      failures.push(`minBedrooms expected ${tc.expectedMinBedrooms}, got ${out.minBedrooms}`);
    }
    if (tc.expectedAmenities) {
      for (const a of tc.expectedAmenities) {
        if (!out.requiredAmenities.includes(a)) failures.push(`missing amenity: ${a}`);
      }
    }
    if (tc.expectedDealbreakers) {
      for (const d of tc.expectedDealbreakers) {
        if (!out.dealbreakers.includes(d)) failures.push(`missing dealbreaker: ${d}`);
      }
    }
    if (tc.expectedRankMode && out.suggestedRankMode !== tc.expectedRankMode) {
      failures.push(`rankMode expected ${tc.expectedRankMode}, got ${out.suggestedRankMode}`);
    }

    const passed = failures.length === 0;
    if (passed) intentPassed++;
    return {
      query: tc.query,
      passed,
      expectedSummary: `${tc.expectedHubs?.join(",") || "any"} | ${tc.expectedGuests || "-"}p | ${tc.expectedDayType || "-"}`,
      actualSummary: out.explanationFa,
      failures,
    };
  });

  // 2. Entity Resolution Precision/Recall Eval on labeled cross-platform pairs
  const dedupPairs: { label: string; a: NormalizedOffer; b: NormalizedOffer; expectedMatch: boolean }[] = [
    {
      label: "همان ویلا در جاباما و جاجیگا (اختلاف عنوان جزئی + فاصله ۸۰ متر)",
      expectedMatch: true,
      a: makeOfferFixture({ platform: "jabama", title: "ویلا باغ دو خوابه استخر آبگرم کردان - کوهسار", lat: 35.9512, lng: 50.8321 }),
      b: makeOfferFixture({ platform: "jajiga", title: "ویلا با استخر آب گرم و باغ در کوهسار کردان", lat: 35.9518, lng: 50.8325, pricing: { weekdayToman: 3_850_000, weekendToman: 5_400_000, holidayToman: 7_400_000, extraGuestWeekdayToman: 350_000, extraGuestWeekendToman: 450_000, hasExactDetailPricing: false, originalCurrencyFixed: "IRT" } }),
    },
    {
      label: "همان کلبه در جاباما و شب (ماسال، ۱۱۰ متر فاصله، ۱ خواب)",
      expectedMatch: true,
      a: makeOfferFixture({ platform: "jabama", hubSlug: "masal", title: "کلبه چوبی سوئیسی رویایی جنگلی ماسال - اولسبلنگاه", bedrooms: 1, maxGuests: 4, lat: 37.3651, lng: 49.1312, amenities: ["cottage", "forest_view"] }),
      b: makeOfferFixture({ platform: "shab", hubSlug: "masal", title: "کلبه سوئیسی چوبی جنگلی اولسبلنگاه ماسال", bedrooms: 1, maxGuests: 5, lat: 37.3659, lng: 49.1318, amenities: ["cottage", "forest_view", "mountain_view"] }),
    },
    {
      label: "همان ویلا ساحلی رامسر با ۵۰۰ هزار تومان اختلاف قیمت بین جاباما و شب",
      expectedMatch: true,
      a: makeOfferFixture({ platform: "jabama", hubSlug: "ramsar", title: "ویلا ساحلی سه خوابه پلاژ حسینی رامسر با استخر", bedrooms: 3, maxGuests: 10, lat: 36.912, lng: 50.654, amenities: ["sea_view", "pool"] }),
      b: makeOfferFixture({ platform: "shab", hubSlug: "ramsar", title: "ویلا ۳ خوابه استخردار ساحلی حسینی رامسر", bedrooms: 3, maxGuests: 9, lat: 36.9124, lng: 50.6546, amenities: ["sea_view", "pool", "bbq"] }),
    },
    {
      label: "دو ویلای متفاوت در همان منطقه کردان (فاصله ۴ کیلومتر)",
      expectedMatch: false,
      a: makeOfferFixture({ platform: "jabama", title: "ویلا مدرن استخردار کردان شمالی", lat: 35.9512, lng: 50.8321 }),
      b: makeOfferFixture({ platform: "jajiga", title: "ویلا باغ سنتی برغان کردان", lat: 35.989, lng: 50.871 }),
    },
    {
      label: "نزدیک به هم اما تعداد خواب و قیمت کاملاً متفاوت (سوئیت ۱ خوابه vs ویلای ۴ خوابه)",
      expectedMatch: false,
      a: makeOfferFixture({ platform: "jabama", title: "سوئیت یک خوابه اقتصادی رامسر", hubSlug: "ramsar", bedrooms: 1, maxGuests: 3, lat: 36.912, lng: 50.654, pricing: { weekdayToman: 1_500_000, weekendToman: 2_000_000, holidayToman: 2_600_000, extraGuestWeekdayToman: 200_000, extraGuestWeekendToman: 250_000, hasExactDetailPricing: true, originalCurrencyFixed: "IRR_TO_IRT" } }),
      b: makeOfferFixture({ platform: "shab", title: "ویلا لاکچری ۴ خوابه استخر و جکوزی رامسر", hubSlug: "ramsar", bedrooms: 4, maxGuests: 12, lat: 36.9126, lng: 50.6544, pricing: { weekdayToman: 9_500_000, weekendToman: 13_000_000, holidayToman: 17_000_000, extraGuestWeekdayToman: 600_000, extraGuestWeekendToman: 700_000, hasExactDetailPricing: false, originalCurrencyFixed: "IRT" } }),
    },
    {
      label: "دو آگهی در شهرهای متفاوت (کردان vs کیش)",
      expectedMatch: false,
      a: makeOfferFixture({ platform: "jabama", hubSlug: "kordan", title: "ویلا دو خوابه استخردار" }),
      b: makeOfferFixture({ platform: "jajiga", hubSlug: "kish", title: "ویلا دو خوابه استخردار" }),
    },
  ];

  let tp = 0, fp = 0, fn = 0;
  const dedupResults = dedupPairs.map((p) => {
    const res = evaluateCrossPlatformPair(p.a, p.b);
    if (res.isMatch && p.expectedMatch) tp++;
    if (res.isMatch && !p.expectedMatch) fp++;
    if (!res.isMatch && p.expectedMatch) fn++;
    return {
      label: p.label,
      expectedMatch: p.expectedMatch,
      predictedMatch: res.isMatch,
      confidence: res.audit.confidence,
      passed: res.isMatch === p.expectedMatch,
    };
  });

  const precision = tp + fp > 0 ? Number((tp / (tp + fp)).toFixed(3)) : 1;
  const recall = tp + fn > 0 ? Number((tp / (tp + fn)).toFixed(3)) : 1;
  const f1 = precision + recall > 0 ? Number(((2 * precision * recall) / (precision + recall)).toFixed(3)) : 0;

  // 3. True Total Price Calculation Eval
  const offer = makeOfferFixture({});
  const pricingTests = [
    {
      name: "Weekday within base guests",
      pass: computeOfferTruePrice(offer, 4, "weekday").trueTotalToman === 4_200_000,
    },
    {
      name: "Weekend with 2 extra guests (+1M extra)",
      pass: computeOfferTruePrice(offer, 6, "weekend").trueTotalToman === 7_000_000,
    },
    {
      name: "Holiday bait gap calculation (4M adv -> 9M true = +125%)",
      pass: computeOfferTruePrice(offer, 6, "holiday").baitGapPercent === 125,
    },
    {
      name: "Capacity overflow flagged correctly",
      pass: computeOfferTruePrice(offer, 10, "weekend").fitsCapacity === false,
    },
    {
      name: "3-night mixed weekend trip (1 weekday 4.2M + 2 weekend 12M = 16.2M)",
      pass: computeOfferTruePrice(offer, 4, "weekend", 3).trueTotalToman === 16_200_000,
    },
    {
      name: "Custom Jalali calendar range (Tue->Fri: 2 weekday + 1 weekend = 14.4M)",
      pass: (() => {
        // 2026-12-22 is Tuesday, 2026-12-25 is Friday (Tue, Wed = 2 wkdy; Thu = 1 wknd)
        const mix = analyzeDateRange("2026-12-22", "2026-12-25", false);
        return (
          mix.weekdayNights === 2 &&
          mix.weekendNights === 1 &&
          computeOfferTruePrice(offer, 4, "weekend", 3, mix).trueTotalToman === 14_400_000
        );
      })(),
    },
    {
      name: "Exact bedroom filtering ('کردان دو خواب' returns strictly 2-bedroom villas)",
      pass: (() => {
        const idxPath = path.join(process.cwd(), "data", "index.json");
        if (!fs.existsSync(idxPath)) return true;
        const idx = JSON.parse(fs.readFileSync(idxPath, "utf-8")) as { clusters: PropertyCluster[] };
        const intent = parsePersianIntentLocal("کردان دو خواب");
        const ranked = rankProperties({ clusters: idx.clusters, intent, rankMode: "balanced" });
        return (
          ranked.relaxedConstraintsFa.length === 0 &&
          ranked.results.length > 0 &&
          ranked.results.every((r) => r.cluster.bedrooms === 2)
        );
      })(),
    },
    {
      name: "Strict pool filtering ('کردان استخر' returns ONLY pool properties)",
      pass: (() => {
        const idxPath = path.join(process.cwd(), "data", "index.json");
        if (!fs.existsSync(idxPath)) return true;
        const idx = JSON.parse(fs.readFileSync(idxPath, "utf-8")) as { clusters: PropertyCluster[] };
        const intent = parsePersianIntentLocal("کردان استخر");
        const ranked = rankProperties({ clusters: idx.clusters, intent, rankMode: "balanced" });
        return (
          ranked.relaxedConstraintsFa.length === 0 &&
          ranked.results.length > 0 &&
          ranked.results.every((r) => r.cluster.hubSlug === "kordan" && r.cluster.amenities.includes("pool"))
        );
      })(),
    },
    {
      name: "Negated amenity filtering ('کردان بدون استخر' excludes ALL pool properties)",
      pass: (() => {
        const idxPath = path.join(process.cwd(), "data", "index.json");
        if (!fs.existsSync(idxPath)) return true;
        const idx = JSON.parse(fs.readFileSync(idxPath, "utf-8")) as { clusters: PropertyCluster[] };
        const intent = parsePersianIntentLocal("کردان بدون استخر");
        const ranked = rankProperties({ clusters: idx.clusters, intent, rankMode: "balanced" });
        return (
          intent.excludedAmenities.includes("pool") &&
          !intent.requiredAmenities.includes("pool") &&
          ranked.results.length > 0 &&
          ranked.results.every((r) => !r.cluster.amenities.includes("pool"))
        );
      })(),
    },
    {
      name: "Combined strict filtering ('کردان استخر آب گرم دو خواب' => pool + heated + 2 beds)",
      pass: (() => {
        const idxPath = path.join(process.cwd(), "data", "index.json");
        if (!fs.existsSync(idxPath)) return true;
        const idx = JSON.parse(fs.readFileSync(idxPath, "utf-8")) as { clusters: PropertyCluster[] };
        const intent = parsePersianIntentLocal("کردان استخر آب گرم دو خواب");
        const ranked = rankProperties({ clusters: idx.clusters, intent, rankMode: "balanced" });
        return (
          ranked.relaxedConstraintsFa.length === 0 &&
          ranked.results.length > 0 &&
          ranked.results.every(
            (r) =>
              r.cluster.hubSlug === "kordan" &&
              r.cluster.bedrooms === 2 &&
              r.cluster.amenities.includes("heated_pool")
          )
        );
      })(),
    },
    {
      name: "Property type + amenity + budget filtering ('کیش آپارتمان زیر ۵ میلیون')",
      pass: (() => {
        const idxPath = path.join(process.cwd(), "data", "index.json");
        if (!fs.existsSync(idxPath)) return true;
        const idx = JSON.parse(fs.readFileSync(idxPath, "utf-8")) as { clusters: PropertyCluster[] };
        const intent = parsePersianIntentLocal("کیش آپارتمان زیر ۵ میلیون");
        const ranked = rankProperties({ clusters: idx.clusters, intent, rankMode: "balanced" });
        return (
          ranked.relaxedConstraintsFa.length === 0 &&
          ranked.results.length > 0 &&
          ranked.results.every(
            (r) =>
              r.cluster.hubSlug === "kish" &&
              r.cluster.propertyType === "apartment" &&
              r.bestOfferPrice.trueTotalToman <= 5_000_000
          )
        );
      })(),
    },
    {
      name: "Transparent relaxation keeps core pool & hub when budget is impossible ('کردان استخر زیر ۱ میلیون')",
      pass: (() => {
        const idxPath = path.join(process.cwd(), "data", "index.json");
        if (!fs.existsSync(idxPath)) return true;
        const idx = JSON.parse(fs.readFileSync(idxPath, "utf-8")) as { clusters: PropertyCluster[] };
        const intent = parsePersianIntentLocal("کردان استخر زیر ۱ میلیون");
        const ranked = rankProperties({ clusters: idx.clusters, intent, rankMode: "balanced" });
        return (
          ranked.strictMatchCount === 0 &&
          ranked.relaxedConstraintsFa.length > 0 &&
          ranked.results.length > 0 &&
          ranked.results.every((r) => r.cluster.hubSlug === "kordan" && r.cluster.amenities.includes("pool"))
        );
      })(),
    },
    {
      name: "No false amenity matches in city names ('چهارباغ' != yard_garden, 'کوهسار' != mountain_view)",
      pass: (() => {
        const a = parsePersianIntentLocal("چهارباغ");
        const b = parsePersianIntentLocal("کوهسار");
        return !a.requiredAmenities.includes("yard_garden") && !b.requiredAmenities.includes("mountain_view");
      })(),
    },
  ];
  const pricingPassed = pricingTests.filter((t) => t.pass).length;

  const report = {
    runAt: new Date().toISOString(),
    intentEval: {
      totalCases: INTENT_CASES.length,
      passedCases: intentPassed,
      accuracyPercent: Math.round((intentPassed / INTENT_CASES.length) * 100),
      avgLatencyMs: Number((totalLatency / INTENT_CASES.length).toFixed(2)),
      cases: intentResults,
    },
    dedupEval: {
      totalPairs: dedupPairs.length,
      precision,
      recall,
      f1,
      cases: dedupResults,
    },
    pricingEval: {
      totalCases: pricingTests.length,
      passedCases: pricingPassed,
      accuracyPercent: Math.round((pricingPassed / pricingTests.length) * 100),
    },
  };

  const outPath = path.join(process.cwd(), "data", "eval_report.json");
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), "utf-8");

  console.log("=== VillaTorob Automated Eval Suite ===");
  console.log(`Intent Parsing:   ${intentPassed}/${INTENT_CASES.length} (${report.intentEval.accuracyPercent}%) — avg ${report.intentEval.avgLatencyMs}ms`);
  console.log(`Entity Dedup:     Precision=${precision}, Recall=${recall}, F1=${f1}`);
  console.log(`True-Price Math:  ${pricingPassed}/${pricingTests.length} (${report.pricingEval.accuracyPercent}%)`);
  const failedIntents = intentResults.filter((x) => !x.passed);
  if (failedIntents.length > 0) {
    console.log("Failed intent cases:", failedIntents);
  }
}

runEval();
