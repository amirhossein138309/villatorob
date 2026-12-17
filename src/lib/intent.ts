import {
  AMENITY_META,
  DAY_TYPE_LABELS,
  formatShortToman,
  HUBS,
  normalizePersian,
  PERSIAN_NUMBER_WORDS,
  REGION_GROUPS,
} from "./persian";
import type { AmenityKey, DayType, NormalizedOffer, ParsedIntent, RankMode, TripNights } from "./types";

const PROPERTY_TYPE_LABELS_FA: Record<NormalizedOffer["propertyType"], string> = {
  villa: "ویلا",
  cottage: "کلبه",
  apartment: "آپارتمان مبله",
  suite: "سوئیت",
  ecotourism: "بوم‌گردی",
};

function parseGuests(norm: string): { guests: number; guestsExplicit: boolean } {
  // Explicit digits: "6 نفر", "برای 8 نفر", "8نفره", "ما 6 نفریم"
  const digitMatch = norm.match(/(?:برای\s*|حدود\s*|ما\s*)?(\d{1,2})\s*نفر/);
  if (digitMatch) {
    const n = Number(digitMatch[1]);
    if (n >= 1 && n <= 30) return { guests: n, guestsExplicit: true };
  }
  // Persian number words: "شش نفر", "چهار نفره", "دونفره"
  for (const [word, val] of Object.entries(PERSIAN_NUMBER_WORDS)) {
    const re = new RegExp(`(?:^|\\s)${word}\\s*نفر`);
    if (re.test(norm)) return { guests: val, guestsExplicit: true };
  }
  if (/تک\s*نفره/.test(norm)) return { guests: 1, guestsExplicit: true };
  if (/دونفره|دو\s*نفره|زوج|ماه\s*عسل|دوتایی/.test(norm)) {
    return { guests: 2, guestsExplicit: true };
  }
  if (/جمع\s*دوستانه|دورهمی|تولد|خانوادگی\s*پرجمعیت/.test(norm)) {
    return { guests: 6, guestsExplicit: true };
  }
  return { guests: 4, guestsExplicit: false };
}

function parseDayType(norm: string): DayType {
  if (/تعطیل|تعطیلات|عید|پیک|ایام\s*خاص/.test(norm)) return "holiday";
  if (/اخر\s*هفته|پنج\s*شنبه|پنجشنبه|جمعه|چهارشنبه\s*شب/.test(norm)) return "weekend";
  if (/وسط\s*هفته|شنبه|یکشنبه|دوشنبه|سه\s*شنبه|عادی/.test(norm)) return "weekday";
  return "weekend"; // Default to weekend because that's when bait-price jumps hurt most!
}

function parseNights(norm: string): TripNights {
  const digitMatch = norm.match(/(?:^|\s)(\d{1,2})\s*شب/);
  if (digitMatch) {
    const n = Number(digitMatch[1]);
    if (n >= 1 && n <= 14) return n;
  }
  if (/(?:^|\s)(?:یه|یک)\s*هفته/.test(norm)) return 7;
  for (const [word, val] of Object.entries(PERSIAN_NUMBER_WORDS)) {
    if (val >= 1 && val <= 14 && new RegExp(`(?:^|\\s)${word}\\s*شب`).test(norm)) {
      return val;
    }
  }
  return 1;
}

function parseAmountToToman(numStr: string): number | null {
  const num = Number(numStr);
  if (!Number.isFinite(num) || num <= 0) return null;
  if (num >= 0.3 && num <= 120) return Math.round(num * 1_000_000);
  if (num >= 300_000 && num <= 150_000_000) return Math.round(num);
  return null;
}

function parseBudget(norm: string): {
  minBudgetToman: number | null;
  maxBudgetToman: number | null;
  budgetScope: "per_night" | "total";
} {
  const budgetScope: "per_night" | "total" =
    /(?:کلا|جمع|جمعا|در\s*کل|مجموعا|کل\s*سفر)/.test(norm) ? "total" : "per_night";

  // Range pattern: "بین 3 تا 5 میلیون", "از 4 تا 6 تومن"
  const rangeMatch = norm.match(
    /(?:بین|از)\s*(\d+(?:\.\d+)?)\s*(?:میلیون|ملیون|تومن|تومان)?\s*(?:تا|الی)\s*(\d+(?:\.\d+)?)\s*(?:میلیون|ملیون|تومن|تومان)/
  );
  if (rangeMatch) {
    const lo = parseAmountToToman(rangeMatch[1]);
    const hi = parseAmountToToman(rangeMatch[2]);
    if (lo && hi && hi >= lo) {
      return { minBudgetToman: lo, maxBudgetToman: hi, budgetScope };
    }
  }

  let minBudgetToman: number | null = null;
  let maxBudgetToman: number | null = null;

  // Min budget: "بالای 5 میلیون", "بیش از 4 تومن", "حداقل 3 میلیون", "از 5 میلیون به بالا"
  const minMatch =
    norm.match(/(?:بالای|بیش\s*از|بیشتر\s*از|حداقل|گران\s*تر\s*از)\s*(\d+(?:\.\d+)?)\s*(?:میلیون|ملیون|تومن|تومان)/) ||
    norm.match(/(?:از\s*)?(\d+(?:\.\d+)?)\s*(?:میلیون|ملیون|تومن|تومان)\s*(?:به\s*بالا|یا\s*بیشتر)/);
  if (minMatch) {
    minBudgetToman = parseAmountToToman(minMatch[1]);
  }

  // Half-million pattern: "زیر 2 و نیم میلیون", "تا 4 و نیم تومن"
  const halfMatch = norm.match(
    /(?:زیر|تا|حداکثر|بودجه|سقف|نهایتا|کمتر\s*از|ارزان\s*تر\s*از)?\s*(\d{1,2})\s*و\s*نیم\s*(?:میلیون|ملیون|تومن|تومان)/
  );
  if (halfMatch && !minMatch) {
    maxBudgetToman = Math.round((Number(halfMatch[1]) + 0.5) * 1_000_000);
  }

  // Explicit max / ceiling budget
  if (maxBudgetToman === null) {
    const maxMatch = norm.match(
      /(?:زیر|تا|حداکثر|بودجه|سقف|نهایتا|کمتر\s*از|ارزان\s*تر\s*از|ارزون\s*تر\s*از)\s*(\d+(?:\.\d+)?)\s*(?:میلیون|ملیون|تومن|تومان)/
    );
    if (maxMatch) {
      maxBudgetToman = parseAmountToToman(maxMatch[1]);
    } else if (!minMatch) {
      // Bare amount like "5 میلیون" or "6 تومن"
      const bareMatch = norm.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(?:میلیون|ملیون|تومن|تومان)/);
      if (bareMatch) {
        maxBudgetToman = parseAmountToToman(bareMatch[1]);
      }
    }
  }

  // Persian word numbers + میلیون: "زیر پنج میلیون", "تا چهار تومن"
  if (maxBudgetToman === null && minBudgetToman === null) {
    for (const [word, val] of Object.entries(PERSIAN_NUMBER_WORDS)) {
      if (new RegExp(`(?:بالای|بیش\\s*از|حداقل)\\s*${word}\\s*(?:میلیون|ملیون|تومن|تومان)`).test(norm)) {
        minBudgetToman = val * 1_000_000;
        break;
      }
      if (new RegExp(`(?:زیر|تا|حداکثر|بودجه|سقف|کمتر\\s*از)\\s*${word}\\s*(?:میلیون|ملیون|تومن|تومان)`).test(norm)) {
        maxBudgetToman = val * 1_000_000;
        break;
      }
    }
  }

  return { minBudgetToman, maxBudgetToman, budgetScope };
}

function parseBedrooms(norm: string): {
  exactBedrooms: number | null;
  minBedrooms: number | null;
  maxBedrooms: number | null;
} {
  let count: number | null = null;
  const digitMatch = norm.match(/(\d)\s*خواب/);
  if (digitMatch) {
    count = Number(digitMatch[1]);
  } else if (/(?:^|\s)تک\s*خواب/.test(norm)) {
    count = 1;
  } else {
    for (const [word, val] of Object.entries(PERSIAN_NUMBER_WORDS)) {
      if (val <= 6 && new RegExp(`(?:^|\\s)${word}\\s*خواب`).test(norm)) {
        count = val;
        break;
      }
    }
  }
  if (count === null) return { exactBedrooms: null, minBedrooms: null, maxBedrooms: null };

  const isAtLeast =
    /(?:حداقل|بیش\s*از|بیشتر\s*از|بالای)\s*(?:\d|یک|تک|دو|سه|چهار|پنج|شش)\s*خواب/.test(norm) ||
    /خواب[ه]?\s*(?:به\s*بالا|یا\s*بیشتر|به\s*بعد)/.test(norm);

  if (isAtLeast) {
    return { exactBedrooms: null, minBedrooms: count, maxBedrooms: null };
  }

  const isStrictlyLess = /(?:کمتر\s*از)\s*(?:\d|یک|تک|دو|سه|چهار|پنج|شش)\s*خواب/.test(norm);
  if (isStrictlyLess) {
    return { exactBedrooms: null, minBedrooms: null, maxBedrooms: Math.max(1, count - 1) };
  }

  const isAtMost =
    /(?:حداکثر|نهایتا|تا)\s*(?:\d|یک|تک|دو|سه|چهار|پنج|شش)\s*خواب/.test(norm) ||
    /خواب[ه]?\s*(?:به\s*پایین|یا\s*کمتر)/.test(norm);
  if (isAtMost) {
    return { exactBedrooms: null, minBedrooms: null, maxBedrooms: count };
  }

  return { exactBedrooms: count, minBedrooms: count, maxBedrooms: count };
}

function parseHubs(norm: string): {
  slugs: string[];
  labels: string[];
  subAreaKeywords: string[];
} {
  const slugs = new Set<string>();
  const labels = new Set<string>();
  const subAreas = new Set<string>();

  for (const hub of HUBS) {
    for (let i = 0; i < hub.aliases.length; i++) {
      const aliasNorm = normalizePersian(hub.aliases[i]);
      if (norm.includes(aliasNorm)) {
        slugs.add(hub.slug);
        labels.add(hub.labelFa);
        // If user named a specific sub-area/village (not the main hub name or English slug or generic province name)
        const isPrimaryName =
          i <= 1 ||
          aliasNorm === "البرز" ||
          aliasNorm === "جنوب" ||
          aliasNorm === "جزیره کیش" ||
          aliasNorm === "بندر انزلی" ||
          aliasNorm === "بندرانزلی";
        if (!isPrimaryName && aliasNorm.length >= 3) {
          subAreas.add(aliasNorm);
        }
      }
    }
  }

  if (slugs.size === 0) {
    for (const [regionKey, grp] of Object.entries(REGION_GROUPS)) {
      if (norm.includes(normalizePersian(regionKey))) {
        grp.hubs.forEach((s) => slugs.add(s));
        labels.add(grp.labelFa);
      }
    }
  }

  return {
    slugs: Array.from(slugs),
    labels: Array.from(labels),
    subAreaKeywords: Array.from(subAreas),
  };
}

interface AmenityQueryRule {
  key: AmenityKey;
  positive: RegExp;
  negative: RegExp;
  implies?: AmenityKey[];
}

const AMENITY_QUERY_RULES: AmenityQueryRule[] = [
  {
    key: "heated_pool",
    positive: /اب\s*گرم|ابگرم|استخر\s*گرم|گرمایش\s*استخر|چهارفصل|چهار\s*فصل/,
    negative: /(?:بدون|فاقد|بی)\s*(?:استخر\s*)?(?:اب\s*گرم|ابگرم|گرمایش)|(?:اب\s*گرم|ابگرم)\s*(?:نباشه|نداشته|نمیخوام)/,
    implies: ["pool"],
  },
  {
    key: "indoor_pool",
    positive: /سرپوشیده/,
    negative: /(?:بدون|فاقد)\s*(?:استخر\s*)?سرپوشیده|سرپوشیده\s*(?:نباشه|نداشته|نمیخوام)/,
    implies: ["pool"],
  },
  {
    key: "pool",
    positive: /استخر|(?:^|\s)شنا(?:\s|$)/,
    negative: /(?:بدون|فاقد|بی)\s*استخر|استخر\s*(?:نباشه|نداشته|نمیخوام|نداره)/,
  },
  {
    key: "jacuzzi",
    positive: /جکوزی|سونا/,
    negative: /(?:بدون|فاقد|بی)\s*(?:جکوزی|سونا)|(?:جکوزی|سونا)\s*(?:نباشه|نداشته|نمیخوام)/,
  },
  {
    key: "billiards",
    positive: /بیلیارد|اسنوکر/,
    negative: /(?:بدون|فاقد)\s*بیلیارد|بیلیارد\s*(?:نباشه|نداشته|نمیخوام)/,
  },
  {
    key: "foosball",
    positive: /فوتبال\s*دستی|پینگ\s*پنگ|ایرهاکی/,
    negative: /(?:بدون|فاقد)\s*فوتبال\s*دستی|فوتبال\s*دستی\s*(?:نباشه|نداشته)/,
  },
  {
    key: "forest_view",
    positive: /جنگل|جنگلی/,
    negative: /جنگلی\s*نباشه/,
  },
  {
    key: "sea_view",
    positive: /ساحل|دریا|ساحلی|پلاژ/,
    negative: /ساحلی\s*نباشه/,
  },
  {
    key: "mountain_view",
    positive: /(?:^|\s)کوه(?:\s|$)|کوهستان|کوهپایه|ییلاق/,
    negative: /کوهستانی\s*نباشه/,
  },
  {
    key: "bbq",
    positive: /باربیکیو|الاچیق|منقل|کباب/,
    negative: /(?:بدون|فاقد)\s*(?:باربیکیو|الاچیق)/,
  },
  {
    key: "fireplace",
    positive: /شومینه|اتشکده|اتشدان|بخاری\s*هیزمی/,
    negative: /(?:بدون|فاقد)\s*(?:شومینه|اتشکده)/,
  },
  {
    key: "parking",
    positive: /پارکینگ|جای\s*پارک/,
    negative: /(?:بدون|فاقد)\s*پارکینگ|پارکینگ\s*(?:نباشه|نمیخوام)/,
  },
  {
    key: "wifi",
    positive: /وای\s*فای|اینترنت|wifi/,
    negative: /(?:بدون|فاقد)\s*(?:وای\s*فای|اینترنت)/,
  },
  {
    key: "instant_booking",
    positive: /رزرو\s*انی|رزرو\s*قطعی|رزرو\s*فوری|فقط\s*انی|(?:^|\s)انی(?:\s|$)/,
    negative: /غیر\s*انی/,
  },
  {
    key: "master_bedroom",
    positive: /مستر/,
    negative: /(?:بدون|فاقد)\s*مستر/,
  },
  {
    key: "yard_garden",
    positive: /(?:^|\s)باغ(?:چه)?(?:\s|$)|ویلا\s*باغ|حیاط|محوطه|فضای\s*سبز/,
    negative: /(?:بدون|فاقد)\s*(?:حیاط|باغ)/,
  },
  {
    key: "duplex",
    positive: /دوبلکس|تریبلکس|روف\s*گاردن/,
    negative: /دوبلکس\s*(?:نباشه|نمیخوام)|(?:بدون|فاقد)\s*دوبلکس/,
  },
  {
    key: "cottage",
    positive: /کلبه|سوئیسی|سوییسی|چوبی|مثلثی|ای\s*فریم/,
    negative: /کلبه\s*(?:نباشه|نمیخوام)/,
  },
];

function parseAmenities(norm: string): {
  requiredAmenities: AmenityKey[];
  excludedAmenities: AmenityKey[];
} {
  const req = new Set<AmenityKey>();
  const excl = new Set<AmenityKey>();

  for (const rule of AMENITY_QUERY_RULES) {
    if (rule.negative.test(norm)) {
      excl.add(rule.key);
      continue;
    }
    if (rule.positive.test(norm)) {
      req.add(rule.key);
      if (rule.implies) {
        for (const imp of rule.implies) {
          if (!excl.has(imp)) req.add(imp);
        }
      }
    }
  }

  // If user explicitly excluded pool (e.g. "بدون استخر"), never require heated_pool or indoor_pool
  if (excl.has("pool")) {
    req.delete("pool");
    req.delete("heated_pool");
    req.delete("indoor_pool");
  }

  // Keep instant_booking also matching "قطعی" / "فوری" when standalone
  if (!excl.has("instant_booking") && /قطعی|فوری/.test(norm)) {
    req.add("instant_booking");
  }

  return {
    requiredAmenities: Array.from(req),
    excludedAmenities: Array.from(excl),
  };
}

function parseDealbreakers(norm: string): string[] {
  const db = new Set<string>();
  if (/خاکی\s*نباشه|جاده\s*خاکی\s*نداشته|بدون\s*خاکی|اسفالت\s*باشه|مسیر\s*خوب|جاده\s*اسفالت/.test(norm)) {
    db.add("dirt_road");
  }
  if (/پله\s*نداشته|بدون\s*پله|پله\s*کم|سالمند|ویلچر|همکف/.test(norm)) {
    db.add("many_stairs");
  }
  if (/تایید\s*میزبان\s*نخواد|معطلی\s*نداشته|فقط\s*انی|رزرو\s*انی|رزرو\s*قطعی/.test(norm)) {
    db.add("requires_host_approval");
  }
  if (/فیک\s*نباشه|تطابق|نظافت\s*مهمه|خیلی\s*تمیز|تمیز\s*باشه/.test(norm)) {
    db.add("cleanliness_dip");
    db.add("accuracy_dip");
  }
  if (/تازه\s*کار\s*نباشه|با\s*سابقه|نظر\s*زیاد|پر\s*نظر/.test(norm)) {
    db.add("low_reviews");
  }
  return Array.from(db);
}

function parsePropertyType(norm: string): {
  preferredPropertyType: NormalizedOffer["propertyType"] | null;
  excludedPropertyTypes: NormalizedOffer["propertyType"][];
} {
  const excluded: NormalizedOffer["propertyType"][] = [];
  if (/اپارتمان\s*(?:نباشه|نمیخوام)/.test(norm)) excluded.push("apartment");
  if (/(?:سوئیت|سوییت)\s*(?:نباشه|نمیخوام)/.test(norm)) excluded.push("suite");
  if (/کلبه\s*(?:نباشه|نمیخوام)/.test(norm)) excluded.push("cottage");
  if (/بوم\s*گردی\s*(?:نباشه|نمیخوام)/.test(norm)) excluded.push("ecotourism");
  if (/ویلا\s*(?:نباشه|نمیخوام)/.test(norm)) excluded.push("villa");

  let preferred: NormalizedOffer["propertyType"] | null = null;
  if (!excluded.includes("cottage") && /کلبه|سوئیسی|سوییسی|چوبی|ای\s*فریم/.test(norm)) {
    preferred = "cottage";
  } else if (!excluded.includes("ecotourism") && /بوم\s*گردی|بومگردی/.test(norm)) {
    preferred = "ecotourism";
  } else if (!excluded.includes("apartment") && /اپارتمان|پنت\s*هاوس|برج/.test(norm)) {
    preferred = "apartment";
  } else if (!excluded.includes("suite") && /سوئیت|سوییت/.test(norm)) {
    preferred = "suite";
  } else if (!excluded.includes("villa") && /ویلا/.test(norm)) {
    preferred = "villa";
  }

  return { preferredPropertyType: preferred, excludedPropertyTypes: excluded };
}

function inferRankMode(norm: string): RankMode {
  if (/ارزون|ارزان|اقتصادی|کم\s*هزینه|به\s*صرفه|شکار/.test(norm)) return "cheapest_true";
  if (/تمیز|لوکس|باکیفیت|مطمئن|بهترین\s*امتیاز|بدون\s*ریسک/.test(norm)) return "top_rated";
  if (/دورهمی|تولد|جمع\s*دوستانه|تفریح|بیلیارد|استخر\s*و\s*جکوزی/.test(norm)) return "group_fun";
  return "balanced";
}

export function buildIntentExplanationFa(intent: Omit<ParsedIntent, "explanationFa">): string {
  const parts: string[] = [];
  if (intent.hubLabelsFa.length > 0) {
    parts.push(`مقصد: ${intent.hubLabelsFa.join("، ")}`);
  } else {
    parts.push("مقصد: کل ایران");
  }
  if (intent.preferredPropertyType) {
    parts.push(PROPERTY_TYPE_LABELS_FA[intent.preferredPropertyType]);
  }
  parts.push(`${intent.guests} نفر`);
  if (intent.nights > 1) {
    parts.push(`${intent.nights} شب`);
  }
  parts.push(DAY_TYPE_LABELS[intent.dayType]);
  if (intent.exactBedrooms !== null) {
    parts.push(`${intent.exactBedrooms} خوابه`);
  } else if (intent.minBedrooms !== null) {
    parts.push(`حداقل ${intent.minBedrooms} خواب`);
  } else if (intent.maxBedrooms !== null) {
    parts.push(`حداکثر ${intent.maxBedrooms} خواب`);
  }
  if (intent.minBudgetToman && intent.maxBudgetToman) {
    parts.push(`بودجه ${formatShortToman(intent.minBudgetToman)} تا ${formatShortToman(intent.maxBudgetToman)}`);
  } else if (intent.maxBudgetToman) {
    parts.push(`سقف واقعی تا ${formatShortToman(intent.maxBudgetToman)}`);
  } else if (intent.minBudgetToman) {
    parts.push(`از ${formatShortToman(intent.minBudgetToman)} به بالا`);
  }
  if (intent.requiredAmenities.length > 0) {
    parts.push(
      `امکانات: ${intent.requiredAmenities
        .slice(0, 4)
        .map((a) => AMENITY_META[a].shortFa)
        .join("، ")}`
    );
  }
  if (intent.excludedAmenities.length > 0) {
    parts.push(
      `بدون: ${intent.excludedAmenities.map((a) => AMENITY_META[a].shortFa).join("، ")}`
    );
  }
  if (intent.dealbreakers.includes("dirt_road")) {
    parts.push("حذف جاده خاکی");
  }
  if (intent.dealbreakers.includes("many_stairs")) {
    parts.push("حذف پله زیاد");
  }
  return parts.join(" • ");
}

export function parsePersianIntentLocal(rawQuery: string): ParsedIntent {
  const t0 = performance.now();
  const norm = normalizePersian(rawQuery);

  const { slugs: hubSlugs, labels: hubLabelsFa, subAreaKeywords } = parseHubs(norm);
  const { guests, guestsExplicit } = parseGuests(norm);
  const dayType = parseDayType(norm);
  const nights = parseNights(norm);
  const { minBudgetToman, maxBudgetToman, budgetScope } = parseBudget(norm);
  const { exactBedrooms, minBedrooms, maxBedrooms } = parseBedrooms(norm);
  const { requiredAmenities, excludedAmenities } = parseAmenities(norm);
  const dealbreakers = parseDealbreakers(norm);
  const { preferredPropertyType, excludedPropertyTypes } = parsePropertyType(norm);
  const suggestedRankMode = inferRankMode(norm);

  const freeKeywords = norm
    .split(" ")
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w))
    .slice(0, 8);

  const signalsFound =
    (hubSlugs.length > 0 ? 1 : 0) +
    (maxBudgetToman || minBudgetToman ? 1 : 0) +
    (requiredAmenities.length > 0 || excludedAmenities.length > 0 ? 1 : 0) +
    (exactBedrooms !== null || minBedrooms !== null || maxBedrooms !== null ? 1 : 0) +
    (dealbreakers.length > 0 ? 1 : 0) +
    (rawQuery.trim().length > 4 ? 1 : 0);

  const confidence = Math.min(0.97, Number((0.55 + signalsFound * 0.08).toFixed(2)));
  const parseLatencyMs = Math.max(1, Math.round(performance.now() - t0));

  const base: Omit<ParsedIntent, "explanationFa"> = {
    rawQuery,
    hubSlugs,
    hubLabelsFa,
    subAreaKeywords,
    guests,
    guestsExplicit,
    dayType,
    nights,
    minBudgetToman,
    maxBudgetToman,
    budgetScope,
    exactBedrooms,
    minBedrooms,
    maxBedrooms,
    requiredAmenities,
    excludedAmenities,
    dealbreakers,
    preferredPropertyType,
    excludedPropertyTypes,
    suggestedRankMode,
    freeKeywords,
    parserSource: "persian-nlp",
    parseLatencyMs,
    confidence,
  };

  return {
    ...base,
    explanationFa: buildIntentExplanationFa(base),
  };
}
