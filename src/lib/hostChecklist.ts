import { formatToman, toPersianDigits } from "./persian";
import type { HostQuestionItem, OfferTruePrice, PropertyCluster } from "./types";

/**
 * Generates 3-4 razor-sharp, villa-specific pre-booking questions for the traveler
 * to verify with the host before paying — derived directly from crawled watch-outs,
 * missing specs, and pricing rules.
 */
export function buildHostChecklist(
  cluster: PropertyCluster,
  offerPrice: OfferTruePrice,
  guests: number,
  dateRangeLabelFa?: string
): HostQuestionItem[] {
  const items: HostQuestionItem[] = [];
  const watchCodes = new Set(cluster.watchOuts.map((w) => w.code));

  // 1. Pool heating check if pool exists without confirmed heated_pool
  if (watchCodes.has("unconfirmed_pool_heating")) {
    items.push({
      id: "pool_heating",
      categoryFa: "گرمایش استخر",
      questionFa:
        "آیا موتورخانه استخر در این تاریخ فعال است و دمای آب بالای ۳۰ درجه تحویل داده می‌شود؟ آیا هزینه جداگانه‌ای برای گرمایش دارد؟",
      whyFa: "در متن آگهی، آب‌گرم بودن استخر به‌صراحت تایید نشده است.",
    });
  } else if (cluster.amenities.includes("heated_pool") || cluster.amenities.includes("indoor_pool")) {
    items.push({
      id: "pool_chlorine",
      categoryFa: "تصفیه استخر",
      questionFa: "سیستم تصفیه و گرمایش استخر به‌صورت ۲۴ ساعته فعاله و قبل از ورود ما آب تعویض/تصفیه می‌شه؟",
      whyFa: "مطمئن شوید کیفیت و دمای آب استخر مطابق انتظار است.",
    });
  }

  // 2. Dirt road check
  if (watchCodes.has("dirt_road")) {
    items.push({
      id: "road_access",
      categoryFa: "مسیر دسترسی",
      questionFa:
        "مسیر خاکی انتهایی دقیقاً چند متر است و آیا خودروی سواری معمولی (کم‌ارتفاع) بدون مشکل تا دم در ویلا می‌آید؟",
      whyFa: "در توضیحات آگهی به وجود مسیر خاکی یا شیب‌دار اشاره شده است.",
    });
  }

  // 3. Stairs / accessibility check
  if (watchCodes.has("many_stairs")) {
    items.push({
      id: "stairs_check",
      categoryFa: "دسترسی و پله",
      questionFa: cluster.stairsCount
        ? `این واحد ${toPersianDigits(cluster.stairsCount)} پله دارد؛ آیا اتاق‌خواب یا سرویس بهداشتی در طبقه همکف هم موجود است؟`
        : "ورودی اقامتگاه چند پله دارد و آیا برای همراه سالمند یا کودک مناسب است؟",
      whyFa: "تعداد پله‌ها می‌تواند برای سالمندان یا جابه‌جایی چمدان مهم باشد.",
    });
  }

  // 4. Bait price / extra guest total confirmation
  const dateContext = dateRangeLabelFa
    ? `تاریخ ${dateRangeLabelFa} (${offerPrice.nightBreakdownFa})`
    : offerPrice.nightBreakdownFa;
  if (offerPrice.extraGuestsCount > 0 || offerPrice.baitGapPercent >= 30 || !offerPrice.hasExactDetailPricing) {
    items.push({
      id: "final_price_confirm",
      categoryFa: "تایید قیمت نهایی",
      questionFa: `برای ${toPersianDigits(guests)} نفر در ${dateContext} مبلغ کل با احتساب نفر اضافه، نظافت و استخر حدود ${formatToman(offerPrice.trueTotalToman)} است؛ آیا هزینه جانبی دیگری موقع تحویل دریافت نمی‌شود؟`,
      whyFa:
        offerPrice.extraGuestsCount > 0
          ? `تعداد نفرات شما ${toPersianDigits(offerPrice.extraGuestsCount)} نفر بیش از ظرفیت پایه است.`
          : "اختلاف قیمت پایه با تعرفه واقعی قابل‌توجه است؛ بهتر است قیمت کل را قطعی کنید.",
    });
  }

  // 5. Host approval / availability check
  if (!cluster.instantBooking) {
    items.push({
      id: "instant_availability",
      categoryFa: "تایید سریع رزرو",
      questionFa: "آیا اقامتگاه در این تاریخ قطعاً خالی است و در صورت ثبت درخواست، ظرف چند دقیقه تایید می‌کنید؟",
      whyFa: "این اقامتگاه رزرو آنی ندارد و نیازمند تایید دستی میزبان است.",
    });
  }

  // 6. Cleanliness / photo accuracy / low reviews
  if (watchCodes.has("cleanliness_dip") || watchCodes.has("accuracy_dip") || watchCodes.has("low_reviews")) {
    items.push({
      id: "freshness_check",
      categoryFa: "نظافت و تطابق",
      questionFa: "آیا عکس‌های فعلی آگهی به‌روز هستند و پیش از تحویل، تعویض ملحفه‌ها و نظافت کامل انجام می‌شود؟",
      whyFa: "به دلیل تعداد نظر کم یا نوسان امتیاز نظافت/تطابق، استعلام پیش از پرداخت توصیه می‌شود.",
    });
  }

  // 7. Fallback practical check-in/out & rules question if < 3 items
  if (items.length < 3) {
    items.push({
      id: "checkin_rules",
      categoryFa: "تحویل و قوانین",
      questionFa:
        "ساعت دقیق تحویل و تخلیه چطور است؟ آیا مدرک محرمیت یا کارت ملی خاصی نیاز است و پارکینگ داخل محوطه امن است؟",
      whyFa: "برای جلوگیری از هرگونه معطلی یا سوءتفاهم هنگام تحویل کلید.",
    });
  }

  return items.slice(0, 4);
}
