import type { AmenityKey, DayType } from "./types";

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function toEnglishDigits(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const pIdx = PERSIAN_DIGITS.indexOf(ch);
    if (pIdx !== -1) {
      out += String(pIdx);
      continue;
    }
    const aIdx = ARABIC_DIGITS.indexOf(ch);
    if (aIdx !== -1) {
      out += String(aIdx);
      continue;
    }
    out += ch;
  }
  return out;
}

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

export function normalizePersian(input: string): string {
  if (!input) return "";
  return toEnglishDigits(input)
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ة/g, "ه")
    .replace(/ۀ/g, "ه")
    .replace(/أ|إ|آ/g, "ا")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ی")
    .replace(/\u200c/g, " ")
    .replace(/[‌ـ،؛؟!«»"()\[\]{}\-_/\\|:,]+/g, " ")
    .replace(/(?<!\d)\.(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function formatToman(amount: number): string {
  const rounded = Math.round(amount / 10000) * 10000;
  return `${toPersianDigits(rounded.toLocaleString("en-US"))} تومان`;
}

export function formatShortToman(amount: number): string {
  if (amount >= 1_000_000) {
    const m = amount / 1_000_000;
    const formatted = Number.isInteger(m) ? String(m) : m.toFixed(1).replace(/\.0$/, "");
    return `${toPersianDigits(formatted)} میلیون`;
  }
  return `${toPersianDigits(Math.round(amount / 1000))} هزار`;
}

export interface HubDefinition {
  slug: string;
  labelFa: string;
  region: "near_tehran" | "north" | "south" | "other";
  aliases: string[];
}

export const HUBS: HubDefinition[] = [
  {
    slug: "kordan",
    labelFa: "کردان و اطراف",
    region: "near_tehran",
    aliases: [
      "کردان",
      "kordan",
      "چهارباغ",
      "کوهسار",
      "برغان",
      "کرج",
      "ساوجبلاغ",
      "طاووسیه",
      "تهراندشت",
      "تهران دشت",
      "سرخاب",
      "اغشت",
      "زعفرانیه کرج",
      "البرز",
    ],
  },
  {
    slug: "soheyliyeh",
    labelFa: "سهیلیه و تهراندشت",
    region: "near_tehran",
    aliases: ["سهیلیه", "soheyliyeh", "لشکرآباد", "لشکراباد", "سنقرآباد", "سنقراباد", "قاسم آباد", "رمنده"],
  },
  {
    slug: "ramsar",
    labelFa: "رامسر",
    region: "north",
    aliases: ["رامسر", "ramsar", "جواهرده", "اربکله", "کتالم", "سادات شهر", "تنکابن", "شیرود"],
  },
  {
    slug: "masal",
    labelFa: "ماسال و اولسبلنگاه",
    region: "north",
    aliases: ["ماسال", "masal", "اولسبلنگاه", "شاندرمن", "تالش", "اسالم", "صومعه سرا", "فومن", "قلعه رودخان", "ماسوله"],
  },
  {
    slug: "chalus",
    labelFa: "چالوس و متل‌قو",
    region: "north",
    aliases: ["چالوس", "chalus", "نوشهر", "نمک آبرود", "نمک ابرود", "متل قو", "سلمانشهر", "کلارآباد", "کلاراباد", "کلاردشت", "عباس آباد", "سی سنگان"],
  },
  {
    slug: "rasht",
    labelFa: "رشت و گیلان",
    region: "north",
    aliases: ["رشت", "rasht", "لاهیجان", "سیاهکل", "کوچصفهان", "خمام", "زیباکنار", "آستانه", "استانه", "کیاشهر", "خشکبیجار", "شفت"],
  },
  {
    slug: "anzali",
    labelFa: "بندر انزلی",
    region: "north",
    aliases: ["انزلی", "بندر انزلی", "anzali", "بندرانزلی", "کپورچال", "غازیان", "رضوانشهر"],
  },
  {
    slug: "kish",
    labelFa: "کیش و جنوب",
    region: "south",
    aliases: ["کیش", "kish", "جزیره کیش", "قشم", "هرمزگان", "بندرعباس", "جنوب"],
  },
];

export const REGION_GROUPS: Record<string, { hubs: string[]; labelFa: string }> = {
  شمال: { hubs: ["ramsar", "masal", "chalus", "rasht", "anzali"], labelFa: "شمال کشور" },
  مازندران: { hubs: ["ramsar", "chalus"], labelFa: "مازندران" },
  گیلان: { hubs: ["masal", "rasht", "anzali"], labelFa: "گیلان" },
  "اطراف تهران": { hubs: ["kordan", "soheyliyeh"], labelFa: "اطراف تهران" },
  "نزدیک تهران": { hubs: ["kordan", "soheyliyeh"], labelFa: "نزدیک تهران" },
  تهران: { hubs: ["kordan", "soheyliyeh"], labelFa: "اطراف تهران" },
  جنوب: { hubs: ["kish"], labelFa: "جنوب و کیش" },
};

export function resolveHubFromText(city?: string, province?: string, title?: string, fallbackSlug?: string): { slug: string; labelFa: string } {
  const combined = normalizePersian(`${city || ""} ${province || ""} ${title || ""}`);
  for (const hub of HUBS) {
    for (const alias of hub.aliases) {
      if (combined.includes(normalizePersian(alias))) {
        return { slug: hub.slug, labelFa: hub.labelFa };
      }
    }
  }
  if (fallbackSlug) {
    const bySlug = HUBS.find((h) => h.slug === fallbackSlug);
    if (bySlug) return { slug: bySlug.slug, labelFa: bySlug.labelFa };
  }
  if (combined.includes("مازندران")) return { slug: "ramsar", labelFa: "رامسر" };
  if (combined.includes("گیلان")) return { slug: "rasht", labelFa: "رشت و گیلان" };
  if (combined.includes("البرز") || combined.includes("تهران")) return { slug: "kordan", labelFa: "کردان و اطراف" };
  return { slug: "kordan", labelFa: "کردان و اطراف" };
}

export const AMENITY_META: Record<AmenityKey, { labelFa: string; shortFa: string }> = {
  heated_pool: { labelFa: "استخر آب‌گرم", shortFa: "استخر آب‌گرم" },
  indoor_pool: { labelFa: "استخر سرپوشیده", shortFa: "استخر سرپوشیده" },
  pool: { labelFa: "استخر", shortFa: "استخر" },
  jacuzzi: { labelFa: "جکوزی", shortFa: "جکوزی" },
  billiards: { labelFa: "بیلیارد", shortFa: "بیلیارد" },
  foosball: { labelFa: "فوتبال‌دستی", shortFa: "فوتبال‌دستی" },
  forest_view: { labelFa: "جنگلی / ویو جنگل", shortFa: "جنگلی" },
  sea_view: { labelFa: "ساحلی / نزدیک دریا", shortFa: "ساحلی" },
  mountain_view: { labelFa: "کوهستانی / ییلاقی", shortFa: "کوهستانی" },
  bbq: { labelFa: "باربیکیو / آلاچیق", shortFa: "باربیکیو" },
  fireplace: { labelFa: "شومینه / آتشکده", shortFa: "آتشکده" },
  parking: { labelFa: "پارکینگ اختصاصی", shortFa: "پارکینگ" },
  wifi: { labelFa: "وای‌فای", shortFa: "وای‌فای" },
  instant_booking: { labelFa: "رزرو آنی و قطعی", shortFa: "رزرو آنی" },
  master_bedroom: { labelFa: "اتاق مستر", shortFa: "مستر" },
  yard_garden: { labelFa: "حیاط و باغ اختصاصی", shortFa: "باغ و حیاط" },
  duplex: { labelFa: "دوبلکس / تریبلکس", shortFa: "دوبلکس" },
  cottage: { labelFa: "کلبه چوبی / سوئیسی", shortFa: "کلبه چوبی" },
};

export const DAY_TYPE_LABELS: Record<DayType, string> = {
  weekday: "وسط هفته (شنبه تا چهارشنبه)",
  weekend: "آخر هفته (پنج‌شنبه و جمعه)",
  holiday: "ایام تعطیلات و پیک",
};

export const PLATFORM_META = {
  jabama: { nameFa: "جاباما", color: "#0f766e", bg: "#ccfbf1" },
  jajiga: { nameFa: "جاجیگا", color: "#b45309", bg: "#fef3c7" },
  shab: { nameFa: "شب", color: "#4338ca", bg: "#e0e7ff" },
} as const;

const BOILERPLATE_STOPWORDS = new Set([
  "ویلا",
  "ویلای",
  "اجاره",
  "رزرو",
  "اقامتگاه",
  "سوئیت",
  "سوییت",
  "اپارتمان",
  "واحد",
  "منزل",
  "خانه",
  "خونه",
  "در",
  "با",
  "به",
  "از",
  "و",
  "یا",
  "یک",
  "دو",
  "سه",
  "چهار",
  "خوابه",
  "خواب",
  "لوکس",
  "شیک",
  "مدرن",
  "زیبا",
  "تمیز",
  "دنج",
  "اختصاصی",
  "مبله",
  "بسیار",
  "فوق",
  "العاده",
]);

export function extractSignificantTokens(title: string): string[] {
  return normalizePersian(title)
    .split(" ")
    .filter((t) => t.length >= 2 && !BOILERPLATE_STOPWORDS.has(t));
}

export function tokenJaccard(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let inter = 0;
  for (const x of setA) {
    if (setB.has(x)) inter++;
  }
  const union = setA.size + setB.size - inter;
  return union === 0 ? 0 : inter / union;
}

export function charBigramDice(strA: string, strB: string): number {
  const a = normalizePersian(strA).replace(/\s+/g, "");
  const b = normalizePersian(strB).replace(/\s+/g, "");
  if (a.length < 2 || b.length < 2) return 0;
  const bigramsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) || 0) + 1);
  }
  let overlap = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const cnt = bigramsA.get(bg) || 0;
    if (cnt > 0) {
      overlap++;
      bigramsA.set(bg, cnt - 1);
    }
  }
  return (2 * overlap) / (a.length - 1 + (b.length - 1));
}

export function haversineMeters(
  lat1: number | null,
  lng1: number | null,
  lat2: number | null,
  lng2: number | null
): number | null {
  if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) return null;
  if (Math.abs(lat1) < 1 || Math.abs(lat2) < 1) return null;
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export const PERSIAN_NUMBER_WORDS: Record<string, number> = {
  یک: 1,
  یه: 1,
  دو: 2,
  دوتا: 2,
  سه: 3,
  سه‌تا: 3,
  چهار: 4,
  پنج: 5,
  شش: 6,
  شیش: 6,
  هفت: 7,
  هشت: 8,
  نه: 9,
  ده: 10,
  یازده: 11,
  دوازده: 12,
  پانزده: 15,
  بیست: 20,
};
