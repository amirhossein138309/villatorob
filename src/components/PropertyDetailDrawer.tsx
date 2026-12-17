"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  MapPin,
  MessageCircleQuestion,
  ShieldCheck,
  Star,
  TrendingDown,
  Users,
  X,
} from "lucide-react";
import {
  AMENITY_META,
  DAY_TYPE_LABELS,
  formatShortToman,
  formatToman,
  PLATFORM_META,
  toPersianDigits,
} from "@/lib/persian";
import type { CustomNightMix, DayType, RankedPropertyResult } from "@/lib/types";

interface PropertyDetailDrawerProps {
  item: RankedPropertyResult | null;
  guests: number;
  dayType: DayType;
  dateRange?: CustomNightMix;
  onSwitchToWeekday?: () => void;
  onClose: () => void;
}

export function PropertyDetailDrawer({
  item,
  guests,
  dayType,
  dateRange,
  onSwitchToWeekday,
  onClose,
}: PropertyDetailDrawerProps) {
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [checkedQuestions, setCheckedQuestions] = useState<string[]>([]);
  const [copiedHostMsg, setCopiedHostMsg] = useState(false);

  useEffect(() => {
    setActivePhotoIdx(0);
    setCheckedQuestions([]);
    setCopiedHostMsg(false);
  }, [item?.cluster.clusterId]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [item, onClose]);

  if (!item) return null;

  const { cluster, bestOfferPrice, scores } = item;
  const primaryOffer = cluster.offers[0];
  const plat = PLATFORM_META[bestOfferPrice.platform];
  const photos = cluster.images.slice(0, 6);
  const mainPhoto = photos[activePhotoIdx] || photos[0] || "";

  const subRatingItems = [
    { key: "cleanliness", label: "نظافت", val: cluster.subRatings.cleanliness },
    { key: "accuracy", label: "تطابق با عکس‌ها", val: cluster.subRatings.accuracy },
    { key: "value", label: "ارزش در برابر قیمت", val: cluster.subRatings.value },
    { key: "host", label: "نحوه پذیرش میزبان", val: cluster.subRatings.host },
    { key: "accessibility", label: "موقعیت و دسترسی", val: cluster.subRatings.accessibility },
  ].filter((x) => typeof x.val === "number" && x.val > 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`جزئیات ${cluster.canonicalTitle}`}
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-xs"
    >
      <div className="absolute inset-0" onClick={onClose} />
      <aside className="animate-drawer-in relative z-10 flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl dark:bg-[#101622] dark:text-slate-100">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-torob-red px-2.5 py-0.5 text-xs font-extrabold text-white">
                رتبه #{toPersianDigits(item.rank)}
              </span>
              <span
                className="rounded-full px-2.5 py-0.5 text-xs font-bold"
                style={{ backgroundColor: plat.bg, color: plat.color }}
              >
                منبع: {plat.nameFa}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {toPersianDigits(cluster.rating)} ({toPersianDigits(cluster.reviewCount)} نظر)
              </span>
            </div>
            <h2 className="mt-1.5 text-base font-extrabold text-slate-900 dark:text-white">
              {cluster.canonicalTitle}
            </h2>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
              <MapPin className="h-3.5 w-3.5 text-torob-red" />
              {cluster.provinceFa ? `${cluster.provinceFa}، ` : ""}
              {cluster.cityFa}
              {cluster.villageFa ? ` (${cluster.villageFa})` : ""} •{" "}
              {toPersianDigits(cluster.bedrooms)} خواب • ظرفیت تا {toPersianDigits(cluster.maxGuests)} نفر
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="بستن"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Interactive Hero Photo Gallery */}
          {photos.length > 0 && (
            <div className="space-y-2.5">
              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl bg-slate-100 border border-slate-200/80 select-none">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  key={mainPhoto}
                  src={mainPhoto}
                  alt={cluster.canonicalTitle}
                  className="h-full w-full object-cover"
                />
                {photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActivePhotoIdx((p) => (p - 1 + photos.length) % photos.length)}
                      aria-label="تصویر قبلی گالری"
                      className="absolute start-3 top-1/2 z-20 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-torob-ink shadow-md hover:bg-white transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-torob-red"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePhotoIdx((p) => (p + 1) % photos.length)}
                      aria-label="تصویر بعدی گالری"
                      className="absolute end-3 top-1/2 z-20 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-torob-ink shadow-md hover:bg-white transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-torob-red"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                  </>
                )}
                <span className="tabular-nums absolute bottom-2.5 end-2.5 z-10 rounded-full bg-black/60 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
                  {toPersianDigits(activePhotoIdx + 1)} / {toPersianDigits(photos.length)}
                </span>
              </div>
              {photos.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {photos.map((img, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setActivePhotoIdx(i)}
                      className={`relative h-16 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                        i === activePhotoIdx
                          ? "border-torob-red ring-2 ring-rose-100"
                          : "border-transparent opacity-75 hover:opacity-100"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Section 1: True Total Price Anatomy */}
          <section className="rounded-2xl border border-slate-200/80 bg-slate-50/90 p-4 dark:border-slate-800 dark:bg-[#161e2e]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                کالبدشکافی قیمت واقعی ({toPersianDigits(guests)} نفر •{" "}
                {dateRange ? dateRange.shortRangeFa : DAY_TYPE_LABELS[dayType]})
              </h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  bestOfferPrice.hasExactDetailPricing
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                    : "bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {bestOfferPrice.hasExactDetailPricing
                  ? "تعرفه دقیق صفحه جزئیات"
                  : "برآورد کالیبره‌شده بازار"}
              </span>
            </div>

            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>ترکیب شب‌های سفر:</span>
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  {bestOfferPrice.nightBreakdownFa}
                </span>
              </div>
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>
                  قیمت تبلیغ‌شده روی کارت ({toPersianDigits(bestOfferPrice.nights)} شب):
                </span>
                <span className="line-through">
                  {formatToman(bestOfferPrice.advertisedTotalToman)}
                </span>
              </div>
              <div className="flex justify-between text-slate-700 dark:text-slate-200">
                <span>نرخ پایه کل ({bestOfferPrice.nightBreakdownFa}):</span>
                <span className="font-bold">{formatToman(bestOfferPrice.nightBaseToman)}</span>
              </div>
              <div className="flex justify-between text-slate-700 dark:text-slate-200">
                <span>
                  هزینه نفر اضافه ({toPersianDigits(bestOfferPrice.extraGuestsCount)} نفر مازاد بر پایه{" "}
                  {toPersianDigits(cluster.baseGuests)} نفر):
                </span>
                <span className="font-bold">
                  {bestOfferPrice.extraGuestTotalToman > 0
                    ? `+${formatToman(bestOfferPrice.extraGuestTotalToman)}`
                    : "۰ تومان"}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2.5 text-base font-extrabold text-torob-red dark:border-slate-700 dark:text-rose-400">
                <span>جمع کل واقعی ({toPersianDigits(bestOfferPrice.nights)} شب):</span>
                <span>{formatToman(bestOfferPrice.trueTotalToman)}</span>
              </div>
              {bestOfferPrice.nights > 1 && (
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>میانگین واقعی هر شب:</span>
                  <strong className="text-slate-700 dark:text-slate-200">
                    {formatToman(bestOfferPrice.avgPerNightToman)}
                  </strong>
                </div>
              )}
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[11px]">
              <div
                className={`rounded-xl border p-2.5 ${
                  dayType === "weekday"
                    ? "border-torob-red bg-white shadow-2xs dark:bg-slate-900"
                    : "border-slate-200 bg-white/60 dark:border-slate-700 dark:bg-slate-900/50"
                }`}
              >
                <div className="text-slate-500 dark:text-slate-400">وسط هفته</div>
                <div className="mt-0.5 font-extrabold text-slate-900 dark:text-white">
                  {formatShortToman(primaryOffer.pricing.weekdayToman)}
                </div>
              </div>
              <div
                className={`rounded-xl border p-2.5 ${
                  dayType === "weekend"
                    ? "border-torob-red bg-white shadow-2xs dark:bg-slate-900"
                    : "border-slate-200 bg-white/60 dark:border-slate-700 dark:bg-slate-900/50"
                }`}
              >
                <div className="text-slate-500 dark:text-slate-400">آخر هفته</div>
                <div className="mt-0.5 font-extrabold text-slate-900 dark:text-white">
                  {formatShortToman(primaryOffer.pricing.weekendToman)}
                </div>
              </div>
              <div
                className={`rounded-xl border p-2.5 ${
                  dayType === "holiday"
                    ? "border-torob-red bg-white shadow-2xs dark:bg-slate-900"
                    : "border-slate-200 bg-white/60 dark:border-slate-700 dark:bg-slate-900/50"
                }`}
              >
                <div className="text-slate-500 dark:text-slate-400">تعطیلات پیک</div>
                <div className="mt-0.5 font-extrabold text-slate-900 dark:text-white">
                  {formatShortToman(primaryOffer.pricing.holidayToman)}
                </div>
              </div>
            </div>

            <p className="mt-3 text-[11px] text-slate-600 dark:text-slate-400">
              میانگین قیمت واقعی این شهر برای شرایط شما:{" "}
              <strong className="dark:text-slate-200">{formatToman(item.cityMedianToman)}</strong> (این اقامتگاه{" "}
              <strong className={item.priceDeltaVsMedianPercent <= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}>
                {item.priceDeltaVsMedianPercent <= 0
                  ? `${toPersianDigits(Math.abs(item.priceDeltaVsMedianPercent))}٪ ارزان‌تر`
                  : `${toPersianDigits(item.priceDeltaVsMedianPercent)}٪ گران‌تر`}
              </strong>{" "}
              از میانه بازار است).
            </p>

            {/* Per-Person Split + 1-Day Shift Savings Optimizer */}
            <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-xl bg-white p-3 ring-1 ring-slate-200/80 text-xs dark:bg-slate-900 dark:ring-slate-700">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-600 dark:text-slate-300">
                  <Users className="h-4 w-4 text-torob-red" />
                  دُنگ هر نفر ({toPersianDigits(guests)} نفر):
                </span>
                <span className="font-extrabold text-slate-900 dark:text-white">
                  {formatToman(item.perPersonToman)}
                </span>
              </div>

              {item.weekdayShiftSavingsToman >= 200_000 && dayType !== "weekday" ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-200/80 text-xs dark:bg-emerald-950/50 dark:ring-emerald-800/70">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 font-extrabold text-emerald-900 dark:text-emerald-300">
                      <TrendingDown className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{formatShortToman(item.weekdayShiftSavingsToman)} صرفه‌جویی وسط‌هفته!</span>
                    </div>
                    <div className="text-[10px] text-emerald-800 dark:text-emerald-400">
                      دُنگ نفری می‌شه {formatShortToman(item.weekdayPerPersonToman)}
                    </div>
                  </div>
                  {onSwitchToWeekday && (
                    <button
                      type="button"
                      onClick={() => {
                        onSwitchToWeekday();
                        onClose();
                      }}
                      className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[10px] font-extrabold text-white hover:bg-emerald-700"
                    >
                      <CalendarClock className="h-3 w-3" />
                      تغییر روز
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50/70 p-3 ring-1 ring-emerald-200/60 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:ring-emerald-800/60 dark:text-emerald-300">
                  <TrendingDown className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>به‌صرفه‌ترین بازه قیمتی (وسط هفته) انتخاب شده است ✓</span>
                </div>
              )}
            </div>

            {/* Feature 4: Market Price Pulse Histogram (Where this villa sits in city's real distribution) */}
            {item.priceDistribution && item.priceDistribution.bins.length > 1 && (() => {
              const dist = item.priceDistribution;
              const maxBinCount = Math.max(1, ...dist.bins.map((b) => b.count));
              return (
                <div className="mt-4 rounded-xl bg-white p-3.5 ring-1 ring-slate-200/80 dark:bg-slate-900 dark:ring-slate-700/80">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-800 dark:text-slate-100">
                      <BarChart3 className="h-3.5 w-3.5 text-torob-red" />
                      جایگاه این ویلا در بازار {dist.hubFa} ({toPersianDigits(dist.sampleCount)} اقامتگاه واقعی)
                    </span>
                    <span
                      className={`tabular-nums rounded-full px-2 py-0.5 font-bold ${
                        dist.percentileCheap <= 35
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                          : dist.percentileCheap >= 70
                            ? "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {dist.percentileCheap <= 45
                        ? `جزو ${toPersianDigits(dist.percentileCheap)}٪ خوش‌قیمت‌ترین‌ها`
                        : dist.percentileCheap >= 70
                          ? `رده بالارده (گران‌تر از ${toPersianDigits(dist.percentileCheap)}٪ بازار)`
                          : "هم‌سطح میانه بازار"}
                    </span>
                  </div>

                  {/* 8-Bin Histogram Bars (Natural RTL: ارزان‌ترین on right -> گران‌ترین on left) */}
                  <div className="mt-3 flex h-16 items-end gap-1.5 px-1">
                    {dist.bins.map((bin, idx) => {
                      const heightPct = bin.count > 0 ? Math.max(16, Math.round((bin.count / maxBinCount) * 100)) : 8;
                      const isHere = idx === dist.activeBinIndex;
                      return (
                        <div
                          key={idx}
                          className="group/bar relative flex flex-1 flex-col items-center justify-end h-full"
                          title={`${formatShortToman(bin.fromToman)} تا ${formatShortToman(bin.toToman)} (${toPersianDigits(bin.count)} ویلا)`}
                        >
                          {isHere && (
                            <span className="mb-1 rounded bg-torob-red px-1 py-0.5 text-[9px] font-extrabold text-white whitespace-nowrap">
                              این ویلا
                            </span>
                          )}
                          <div
                            className={`w-full rounded-t-md transition-all ${
                              isHere
                                ? "bg-torob-red shadow-sm shadow-torob-red/30"
                                : "bg-slate-200 dark:bg-slate-700/80 group-hover/bar:bg-slate-300 dark:group-hover/bar:bg-slate-600"
                            }`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div className="tabular-nums mt-1.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                    <span>ارزان‌ترین: {formatShortToman(dist.minToman)}</span>
                    <span>میانه: {formatShortToman(dist.medianToman)}</span>
                    <span>گران‌ترین: {formatShortToman(dist.maxToman)}</span>
                  </div>
                </div>
              );
            })()}
          </section>

          {/* Feature 2: Tailored Pre-Booking Host Verification Checklist */}
          {item.hostQuestions && item.hostQuestions.length > 0 && (
            <section className="rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/25">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-indigo-950 dark:text-indigo-200">
                  <MessageCircleQuestion className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  قبل از واریز، این {toPersianDigits(item.hostQuestions.length)} سوال رو از میزبان بپرس
                </h3>
                <button
                  type="button"
                  onClick={async () => {
                    const msg = [
                      `سلام وقت بخیر، درباره «${cluster.canonicalTitle}» برای ${toPersianDigits(guests)} نفر (${bestOfferPrice.nightBreakdownFa}) چند سوال سریع داشتم:`,
                      "",
                      ...item.hostQuestions.map((q, i) => `${toPersianDigits(i + 1)}. ${q.questionFa}`),
                      "",
                      "ممنون می‌شم راهنمایی بفرمایید 🙏",
                    ].join("\n");
                    await navigator.clipboard.writeText(msg);
                    setCopiedHostMsg(true);
                    setTimeout(() => setCopiedHostMsg(false), 2200);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-3 py-1 text-[11px] font-extrabold text-white shadow-xs transition-colors hover:bg-indigo-700"
                >
                  {copiedHostMsg ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedHostMsg ? "کپی شد ✓" : "کپی برای چت با میزبان"}</span>
                </button>
              </div>

              <div className="mt-3 space-y-2">
                {item.hostQuestions.map((q) => {
                  const checked = checkedQuestions.includes(q.id);
                  return (
                    <label
                      key={q.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition-colors ${
                        checked
                          ? "border-emerald-200 bg-emerald-50/60 opacity-75 dark:border-emerald-900/50 dark:bg-emerald-950/30"
                          : "border-indigo-100 bg-white dark:border-slate-800 dark:bg-slate-900/80"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setCheckedQuestions((prev) =>
                            prev.includes(q.id) ? prev.filter((id) => id !== q.id) : [...prev, q.id]
                          )
                        }
                        className="mt-0.5 h-4 w-4 accent-indigo-600 shrink-0"
                      />
                      <div className="min-w-0">
                        <span className="rounded-md bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200">
                          {q.categoryFa}
                        </span>
                        <p
                          className={`mt-1 font-bold leading-5 ${
                            checked
                              ? "line-through text-slate-400 dark:text-slate-500"
                              : "text-slate-900 dark:text-slate-100"
                          }`}
                        >
                          {q.questionFa}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          دلیل: {q.whyFa}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </section>
          )}

          {/* Section 2: Grounded Verdict + Score Breakdown */}
          <section className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/25">
            <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-emerald-950 dark:text-emerald-300">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              چرا این اقامتگاه رتبه #{toPersianDigits(item.rank)} گرفت؟
            </h3>
            <ul className="mt-2.5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              {item.verdictReasonsFa.map((r, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                { label: "تطابق با نیت", val: scores.intentMatch },
                { label: "ارزش قیمت", val: scores.trueValue },
                { label: "اعتماد و کیفیت", val: scores.trustQuality },
                { label: "شفافیت", val: scores.transparency },
              ].map((s) => (
                <div key={s.label} className="rounded-xl bg-white p-2.5 ring-1 ring-emerald-100 dark:bg-slate-900 dark:ring-slate-800">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">{s.label}</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{toPersianDigits(s.val)}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${s.val}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Section 3: Cross-Platform Peer Comparison */}
          <section className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
                <ArrowLeftRight className="h-4 w-4 text-torob-red" />
                مقایسه با گزینه‌های هم‌رده در پلتفرم‌های رقیب
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">هم‌شهر و هم‌ظرفیت</span>
            </div>

            {item.crossPlatformComparables.length > 0 ? (
              <div className="mt-3 space-y-2.5">
                {item.crossPlatformComparables.map((peer) => {
                  const pMeta = PLATFORM_META[peer.platform];
                  return (
                    <div
                      key={peer.clusterId}
                      className="flex flex-col gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-[#161e2e]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold"
                            style={{ backgroundColor: pMeta.bg, color: pMeta.color }}
                          >
                            {pMeta.nameFa}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            تشابه {toPersianDigits(peer.similarityPercent)}٪
                            {peer.geoDistanceMeters != null && peer.geoDistanceMeters < 20000
                              ? ` • فاصله ${(peer.geoDistanceMeters / 1000).toFixed(1)} کیلومتر`
                              : ""}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs font-bold text-slate-800 dark:text-slate-100">{peer.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {toPersianDigits(peer.bedrooms)} خواب • تا {toPersianDigits(peer.maxGuests)} نفر • امتیاز{" "}
                          {toPersianDigits(peer.rating)} ({toPersianDigits(peer.reviewCount)} نظر)
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                        <div className="text-end">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                            {formatToman(peer.trueTotalToman)}
                          </div>
                          <div
                            className={`text-[11px] font-bold ${
                              peer.priceDiffToman < 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {peer.priceDiffToman < 0
                              ? `${formatShortToman(Math.abs(peer.priceDiffToman))} ارزان‌تر`
                              : `+${formatShortToman(peer.priceDiffToman)} گران‌تر`}
                          </div>
                        </div>
                        <a
                          href={peer.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-bold text-slate-700 hover:border-torob-red hover:text-torob-red dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-rose-400"
                        >
                          مشاهده
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                در این شهر و ظرفیت فعلاً گزینه هم‌رده از پلتفرم دیگر در اسنپ‌شات فعلی ثبت نشده است.
              </p>
            )}
          </section>

          {/* Section 4: Watch-outs & Verified Pros */}
          <section className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4 dark:border-amber-900/50 dark:bg-amber-950/25">
              <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-amber-900 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                نکات پنهان و هشدارها ({toPersianDigits(item.activeWatchOuts.length)})
              </h3>
              {item.activeWatchOuts.length > 0 ? (
                <ul className="mt-2.5 space-y-2">
                  {item.activeWatchOuts.map((w) => (
                    <li key={w.code} className="text-xs">
                      <div className="font-bold text-amber-950 dark:text-amber-200">{w.label}</div>
                      <div className="text-[11px] text-amber-800/90 dark:text-amber-300/80 leading-5">{w.detail}</div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">
                  هشدار جدی یا ریسک پنهانی در داده‌های این اقامتگاه شناسایی نشد.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/25">
              <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-900 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                نقاط قوت تاییدشده ({toPersianDigits(cluster.pros.length)})
              </h3>
              {cluster.pros.length > 0 ? (
                <ul className="mt-2.5 space-y-2">
                  {cluster.pros.map((p) => (
                    <li key={p.code} className="text-xs">
                      <div className="font-bold text-emerald-950 dark:text-emerald-200">{p.label}</div>
                      <div className="text-[11px] text-emerald-800/90 dark:text-emerald-300/80 leading-5">{p.detail}</div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">امتیاز تفکیکی اضافه‌تری در منبع اصلی ثبت نشده است.</p>
              )}
            </div>
          </section>

          {/* Sub-ratings */}
          {subRatingItems.length > 0 && (
            <section className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800">
              <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">امتیازهای تفکیکی مسافران قبلی</h3>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {subRatingItems.map((sr) => (
                  <div key={sr.key} className="rounded-xl bg-slate-50 p-2.5 dark:bg-[#161e2e]">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-600 dark:text-slate-400">{sr.label}</span>
                      <span className="font-bold text-slate-900 dark:text-white">{toPersianDigits(sr.val!)} / ۵</span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className="h-full rounded-full bg-amber-400"
                        style={{ width: `${(sr.val! / 5) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Amenities & Description */}
          <section className="space-y-3">
            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">امکانات استخراج‌شده</h3>
            <div className="flex flex-wrap gap-1.5">
              {cluster.amenities.map((a) => (
                <span
                  key={a}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200"
                >
                  {AMENITY_META[a].labelFa}
                </span>
              ))}
            </div>
            {cluster.description && (
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs leading-6 text-slate-600 dark:border-slate-800 dark:bg-[#161e2e] dark:text-slate-300">
                <div className="mb-1 font-bold text-slate-800 dark:text-white">توضیحات اصلی میزبان:</div>
                {cluster.description}
              </div>
            )}
          </section>
        </div>

        {/* Sticky Footer CTA */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-[#0f1520]">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">قیمت واقعی محاسبه‌شده:</div>
            <div className="tabular-nums text-lg font-extrabold text-torob-red dark:text-rose-400">
              {formatToman(bestOfferPrice.trueTotalToman)}
            </div>
          </div>
          <a
            href={bestOfferPrice.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-l from-torob-red to-rose-600 px-6 py-3 text-sm font-extrabold text-white shadow-md shadow-torob-red/20 hover:brightness-105 transition-all"
          >
            <span>رفتن به رزرو در {plat.nameFa}</span>
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </aside>
    </div>
  );
}
