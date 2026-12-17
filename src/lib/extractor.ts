import { normalizePersian } from "./persian";
import type { AmenityKey, NormalizedOffer, SubRatings, VerifiedPro, WatchOut } from "./types";

const AMENITY_PATTERNS: { key: AmenityKey; patterns: RegExp[]; negatePatterns?: RegExp[] }[] = [
  {
    key: "heated_pool",
    patterns: [/اب\s*گرم/, /ابگرم/, /استخر\s*گرم/, /گرمایش\s*استخر/, /چهارفصل/, /چهار\s*فصل/, /warmwaterpool/],
    negatePatterns: [/(?:بدون|فاقد)\s*(?:استخر\s*)?(?:اب\s*گرم|ابگرم|گرمایش)/],
  },
  {
    key: "indoor_pool",
    patterns: [/استخر\s*سرپوشیده/, /سرپوشیده/],
    negatePatterns: [/(?:بدون|فاقد)\s*استخر\s*سرپوشیده/],
  },
  {
    key: "pool",
    patterns: [/استخر/, /(?:^|\s)شنا(?:\s|$)/, /warmwaterpool/, /amazingpool/],
    negatePatterns: [/(?:بدون|فاقد)\s*استخر/, /استخر\s*ندارد/],
  },
  {
    key: "jacuzzi",
    patterns: [/جکوزی/, /سونا/],
    negatePatterns: [/(?:بدون|فاقد)\s*(?:جکوزی|سونا)/],
  },
  { key: "billiards", patterns: [/بیلیارد/, /اسنوکر/] },
  { key: "foosball", patterns: [/فوتبال\s*دستی/, /پینگ\s*پنگ/, /ایرهاکی/] },
  {
    key: "forest_view",
    patterns: [/جنگل/, /جنگلی/, /ییلاق/, /درخت/, /بکر/, /jungleacc/, /jungleview/, /junglecategory/],
  },
  {
    key: "sea_view",
    patterns: [/ساحل/, /دریا/, /پلاژ/, /خزر/, /خلیج/, /coastalacc/, /seaview/, /coastalcategory/, /seasidedamoon/],
  },
  { key: "mountain_view", patterns: [/(?:^|\s)کوه(?:\s|$)/, /کوهستان/, /کوهپایه/, /منظره/, /ویو\s*ابدی/] },
  { key: "bbq", patterns: [/باربیکیو/, /کباب/, /الاچیق/, /منقل/] },
  { key: "fireplace", patterns: [/شومینه/, /اتشکده/, /اتشدان/, /بخاری\s*هیزمی/] },
  {
    key: "parking",
    patterns: [/پارکینگ/, /جای\s*پارک/],
    negatePatterns: [/(?:بدون|فاقد)\s*پارکینگ/, /پارکینگ\s*ندارد/],
  },
  {
    key: "wifi",
    patterns: [/وای\s*فای/, /اینترنت/, /wifi/],
    negatePatterns: [/(?:بدون|فاقد)\s*(?:وای\s*فای|اینترنت)/, /اینترنت\s*ندارد/],
  },
  { key: "master_bedroom", patterns: [/مستر/] },
  { key: "yard_garden", patterns: [/(?:^|\s)باغ(?:چه)?(?:\s|$)/, /ویلا\s*باغ/, /حیاط/, /محوطه/, /فضای\s*سبز/, /largegarden/] },
  { key: "duplex", patterns: [/دوبلکس/, /تریبلکس/, /روف\s*گاردن/, /duplexacc/] },
  { key: "cottage", patterns: [/کلبه/, /سوئیسی/, /سوییسی/, /چوبی/, /مثلثی/, /ای\s*فریم/, /triangularcategory/] },
];

export function extractAmenities(
  title: string,
  description: string,
  tags: string[],
  instantBooking: boolean
): AmenityKey[] {
  const norm = normalizePersian(`${title} ${description} ${tags.join(" ")}`);
  const found = new Set<AmenityKey>();

  for (const rule of AMENITY_PATTERNS) {
    if (rule.negatePatterns?.some((np) => np.test(norm))) continue;
    if (rule.patterns.some((p) => p.test(norm))) {
      found.add(rule.key);
    }
  }
  if (found.has("heated_pool") || found.has("indoor_pool")) {
    found.add("pool");
  }
  if (instantBooking) {
    found.add("instant_booking");
  }
  return Array.from(found);
}

export function extractPropertyType(
  title: string,
  rawType?: string
): { type: NormalizedOffer["propertyType"]; labelFa: string } {
  const norm = normalizePersian(`${title} ${rawType || ""}`);
  if (/کلبه|سوئیسی|سوییسی|چوبی|cottage/.test(norm)) {
    return { type: "cottage", labelFa: "کلبه" };
  }
  if (/بوم\s*گردی|بومگردی|boomgardi|eco/.test(norm)) {
    return { type: "ecotourism", labelFa: "بوم‌گردی" };
  }
  if (/اپارتمان|پنت\s*هاوس|برج|apartment/.test(norm)) {
    return { type: "apartment", labelFa: "آپارتمان مبله" };
  }
  if (/سوئیت|سوییت|مجتمع|واحد|suite|unitroom/.test(norm)) {
    return { type: "suite", labelFa: "سوئیت / واحد" };
  }
  return { type: "villa", labelFa: "ویلا" };
}

export function extractWatchOuts(params: {
  title: string;
  description: string;
  advertisedMinPriceToman: number;
  pricing: NormalizedOffer["pricing"];
  stairsCount: number | null;
  instantBooking: boolean;
  reviewCount: number;
  rating: number;
  subRatings: SubRatings;
  amenities: AmenityKey[];
}): WatchOut[] {
  const watchOuts: WatchOut[] = [];
  const norm = normalizePersian(`${params.title} ${params.description}`);

  // 1. Dirt road / difficult access detection from Persian text
  if (/خاکی|سنگلاخ|شیب\s*تند|بدون\s*اسفالت/.test(norm) && !/بدون\s*جاده\s*خاکی|مسیر\s*کاملا\s*اسفالت/.test(norm)) {
    watchOuts.push({
      code: "dirt_road",
      label: "بخشی از مسیر خاکی است",
      severity: "medium",
      detail: "در توضیحات به وجود مسیر خاکی یا شیب‌دار اشاره شده؛ برای خودروهای کم‌ارتفاع دقت کنید.",
    });
  }

  // 2. Weak antenna / internet signal
  if (/انتن\s*دهی\s*ضعیف|فاقد\s*اینترنت|اینترنت\s*ضعیف|بدون\s*وای\s*فای/.test(norm)) {
    watchOuts.push({
      code: "weak_signal",
      label: "محدودیت آنتن یا اینترنت",
      severity: "info",
      detail: "در متن آگهی به ضعف آنتن‌دهی یا نبود اینترنت اشاره شده است.",
    });
  }

  // 3. Stairs / elderly accessibility
  if ((params.stairsCount != null && params.stairsCount >= 12) || /پله\s*زیاد|بدون\s*اسانسور/.test(norm)) {
    watchOuts.push({
      code: "many_stairs",
      label: params.stairsCount ? `دارای ${params.stairsCount} پله` : "دارای پله (نامناسب سالمند)",
      severity: "medium",
      detail: "برای سالمندان یا افراد دارای محدودیت حرکتی، تعداد پله‌ها را قبل از رزرو بررسی کنید.",
    });
  }

  // 4. Bait price jump (advertised min_price vs real weekday/weekend price)
  if (params.advertisedMinPriceToman > 0) {
    const weekendJump = (params.pricing.weekendToman - params.advertisedMinPriceToman) / params.advertisedMinPriceToman;
    const baseJump = (params.pricing.weekdayToman - params.advertisedMinPriceToman) / params.advertisedMinPriceToman;
    if (baseJump >= 0.22) {
      watchOuts.push({
        code: "bait_base_price",
        label: `اختلاف ${Math.round(baseJump * 100)}٪ قیمت کارت با نرخ واقعی`,
        severity: "high",
        detail: "نرخ نمایش‌داده‌شده در کارت جست‌وجو کمتر از تعرفه واقعی پایه اقامتگاه است.",
      });
    } else if (weekendJump >= 0.45) {
      watchOuts.push({
        code: "steep_weekend_jump",
        label: `جهش ${Math.round(weekendJump * 100)}٪ قیمت در آخر هفته`,
        severity: "medium",
        detail: "قیمت آخر هفته نسبت به قیمت پایه نمایش‌داده‌شده افزایش قابل‌توجهی دارد.",
      });
    }
  }

  // 5. High extra guest fee
  if (params.pricing.extraGuestWeekdayToman >= 450_000) {
    watchOuts.push({
      code: "high_extra_guest_fee",
      label: "هزینه نفر اضافه نسبتاً بالا",
      severity: "info",
      detail: `بابت هر نفر مازاد بر ظرفیت پایه، حدود ${Math.round(params.pricing.extraGuestWeekdayToman / 1000).toLocaleString("en-US")} هزار تومان اضافه می‌شود.`,
    });
  }

  // 6. Pool without confirmed heating
  if (params.amenities.includes("pool") && !params.amenities.includes("heated_pool") && !params.amenities.includes("indoor_pool")) {
    watchOuts.push({
      code: "unconfirmed_pool_heating",
      label: "آب‌گرم بودن استخر تایید نشده",
      severity: "info",
      detail: "در عنوان/توضیحات، وجود سیستم گرمایش استخر به‌صراحت ذکر نشده؛ برای فصول خنک استعلام بگیرید.",
    });
  }

  // 7. Non-instant booking
  if (!params.instantBooking) {
    watchOuts.push({
      code: "requires_host_approval",
      label: "نیازمند تایید میزبان (غیر آنی)",
      severity: "info",
      detail: "رزرو قطعی نیست و ممکن است میزبان درخواست را رد کند یا زمان‌بر باشد.",
    });
  }

  // 8. Low review count
  if (params.reviewCount < 5) {
    watchOuts.push({
      code: "low_reviews",
      label: "تعداد نظرات کم (جدید یا کم‌سابقه)",
      severity: "info",
      detail: "کمتر از ۵ نظر ثبت شده است؛ امتیاز فعلی هنوز پایداری آماری بالایی ندارد.",
    });
  }

  // 9. Cleanliness or accuracy sub-rating warning
  if (params.subRatings.cleanliness && params.subRatings.cleanliness < 4.3) {
    watchOuts.push({
      code: "cleanliness_dip",
      label: `امتیاز نظافت پایین‌تر از حد مطلوب (${params.subRatings.cleanliness})`,
      severity: "high",
      detail: "مسافران قبلی به نظافت این اقامتگاه امتیاز کمتری نسبت به میانگین داده‌اند.",
    });
  }
  if (params.subRatings.accuracy && params.subRatings.accuracy < 4.3) {
    watchOuts.push({
      code: "accuracy_dip",
      label: `تطابق با عکس‌ها (${params.subRatings.accuracy})`,
      severity: "high",
      detail: "امتیاز تطابق واقعی اقامتگاه با عکس‌ها پایین‌تر از استاندارد کیفی است.",
    });
  }

  return watchOuts;
}

export function extractVerifiedPros(params: {
  rating: number;
  reviewCount: number;
  subRatings: SubRatings;
  instantBooking: boolean;
  amenities: AmenityKey[];
  rawBadges: string[];
  hasExactDetailPricing: boolean;
}): VerifiedPro[] {
  const pros: VerifiedPro[] = [];

  if (params.subRatings.cleanliness && params.subRatings.cleanliness >= 4.7) {
    pros.push({
      code: "high_cleanliness",
      label: `نظافت عالی (${params.subRatings.cleanliness} از ۵)`,
      detail: "تاییدشده توسط امتیاز تفکیکی مسافران قبلی",
    });
  }
  if (params.subRatings.accuracy && params.subRatings.accuracy >= 4.7) {
    pros.push({
      code: "high_accuracy",
      label: `تطابق بالا با عکس‌ها (${params.subRatings.accuracy})`,
      detail: "کمترین ریسک غافلگیری هنگام تحویل",
    });
  }
  if (params.rating >= 4.7 && params.reviewCount >= 20) {
    pros.push({
      code: "proven_track_record",
      label: `سابقه مطمئن (${params.reviewCount} نظر و امتیاز ${params.rating})`,
      detail: "پایداری امتیاز بالا در میان مسافران متعدد",
    });
  }
  if (params.instantBooking) {
    pros.push({
      code: "instant_confirm",
      label: "رزرو آنی و قطعی",
      detail: "بدون معطلی برای پاسخ میزبان",
    });
  }
  if (params.amenities.includes("heated_pool")) {
    pros.push({
      code: "heated_pool_confirmed",
      label: "استخر آب‌گرم تاییدشده",
      detail: "مناسب استفاده در چهار فصل",
    });
  }
  if (params.rawBadges.some((b) => /fair|guarantee|prime|exclusive/i.test(b))) {
    pros.push({
      code: "platform_verified",
      label: "دارای نشان تضمین/منصفانه پلتفرم",
      detail: "برگزیده شده توسط سیستم کیفی پلتفرم مبدا",
    });
  }

  return pros.slice(0, 4);
}
