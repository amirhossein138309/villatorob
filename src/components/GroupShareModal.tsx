"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  MessageSquareShare,
  Star,
  TrendingDown,
  Users,
  X,
} from "lucide-react";
import {
  formatShortToman,
  formatToman,
  PLATFORM_META,
  toPersianDigits,
} from "@/lib/persian";
import { computeOfferTruePrice } from "@/lib/pricing";
import type { CustomNightMix, DayType, RankedPropertyResult } from "@/lib/types";

interface GroupShareModalProps {
  open: boolean;
  items: RankedPropertyResult[];
  initialGuests: number;
  dayType: DayType;
  dateRange: CustomNightMix;
  onClose: () => void;
}

export function GroupShareModal({
  open,
  items,
  initialGuests,
  dayType,
  dateRange,
  onClose,
}: GroupShareModalProps) {
  const nights = dateRange.nights;
  const [groupSize, setGroupSize] = useState(initialGuests);
  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (open) setGroupSize(initialGuests);
  }, [open, initialGuests]);

  useEffect(() => {
    if (!open) return;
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
  }, [open, onClose]);

  const selected = items.slice(0, 4);

  const computedRows = useMemo(() => {
    return selected.map((item) => {
      const offer = item.cluster.offers[0];
      const price = computeOfferTruePrice(offer, groupSize, dayType, nights, dateRange);
      const weekdayPrice = computeOfferTruePrice(offer, groupSize, "weekday", nights);
      const perPerson = Math.round(price.trueTotalToman / Math.max(1, groupSize));
      const weekdayPerPerson = Math.round(weekdayPrice.trueTotalToman / Math.max(1, groupSize));
      const shiftSavings = Math.max(0, price.trueTotalToman - weekdayPrice.trueTotalToman);
      return {
        item,
        price,
        perPerson,
        weekdayPerPerson,
        shiftSavings,
      };
    });
  }, [selected, groupSize, dayType, nights, dateRange]);

  const telegramSummary = useMemo(() => {
    if (computedRows.length === 0) return "";
    const lines: string[] = [
      `🏡 مقایسه ویلا برای سفر ${toPersianDigits(groupSize)} نفره (${dateRange.shortRangeFa} • ${dateRange.breakdownFa}) — تُرُبِ ویلا:`,
      "",
    ];
    computedRows.forEach((row, idx) => {
      const { item, price, perPerson, shiftSavings } = row;
      lines.push(
        `${toPersianDigits(idx + 1)}️⃣ ${item.cluster.canonicalTitle} (${PLATFORM_META[price.platform].nameFa})`
      );
      lines.push(
        `💰 قیمت واقعی کل: ${formatToman(price.trueTotalToman)} | 👥 دُنگ هر نفر: ${formatToman(perPerson)}`
      );
      lines.push(
        `⭐ امتیاز: ${toPersianDigits(item.cluster.rating)} (${toPersianDigits(item.cluster.reviewCount)} نظر) | 🛏 ${toPersianDigits(item.cluster.bedrooms)} خواب`
      );
      if (shiftSavings >= 200_000) {
        lines.push(`💡 نکته صرفه‌جویی: اگر وسط هفته بریم، ${formatShortToman(shiftSavings)} ارزون‌تر می‌شه!`);
      }
      const relevantWarning = item.activeWatchOuts.find(
        (w) => w.code !== "dynamic_extra_guests" || price.extraGuestsCount > 0
      );
      if (relevantWarning) {
        const label =
          relevantWarning.code === "dynamic_extra_guests"
            ? `+${formatShortToman(price.extraGuestTotalToman)} هزینه ${toPersianDigits(price.extraGuestsCount)} نفر اضافه`
            : relevantWarning.label;
        lines.push(`⚠️ نکته قابل‌توجه: ${label}`);
      }
      lines.push(`🔗 ${price.url}`);
      lines.push("");
    });
    lines.push("کدومش رو بریم؟ عددش رو ریپلای کنید 👇");
    return lines.join("\n");
  }, [computedRows, groupSize, dayType]);

  if (!open || selected.length === 0) return null;

  const copyTelegram = async () => {
    await navigator.clipboard.writeText(telegramSummary);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2200);
  };

  const copyShareUrl = async () => {
    const ids = selected.map((s) => s.cluster.clusterId).join(",");
    const shareUrl = `${window.location.origin}/?share=${encodeURIComponent(ids)}&guests=${groupSize}&checkIn=${dateRange.checkIn}&checkOut=${dateRange.checkOut}&peak=${dateRange.isPeakHoliday ? "1" : "0"}`;
    await navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2200);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="محاسبه دُنگ نفری و اشتراک در گروه دوستان"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 sm:p-4 backdrop-blur-xs"
    >
      <div className="absolute inset-0" onClick={onClose} />
      <div className="animate-modal-in relative z-10 flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#101622] dark:text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-rose-50 text-torob-red dark:bg-rose-950/60 dark:text-rose-400">
              <MessageSquareShare className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                محاسبه دُنگ نفری و اشتراک در گروه دوستان
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                تعداد نفرات گروه رو تنظیم کن تا دُنگ واقعی هر نفر و متن آماده نظرسنجی ساخته بشه
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="rounded-full border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Interactive Group-Size Slider */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-[#161e2e]">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
              <Users className="h-4 w-4 text-torob-red" />
              <span>تعداد نفرات گروه برای تقسیم دُنگ:</span>
              <span className="rounded-full bg-torob-red px-3 py-0.5 text-white font-extrabold">
                {toPersianDigits(groupSize)} نفر
              </span>
            </div>
            <div className="flex items-center gap-3 flex-1 max-w-xs">
              <span className="text-[11px] text-slate-400">۲</span>
              <input
                id="group-split-slider"
                name="groupSize"
                type="range"
                min={2}
                max={16}
                value={groupSize}
                onChange={(e) => setGroupSize(Number(e.target.value))}
                className="w-full accent-torob-red cursor-pointer"
              />
              <span className="text-[11px] text-slate-400">۱۶</span>
            </div>
          </div>

          {/* Selected Villas Split-Cost Cards */}
          <div className="grid gap-3 sm:grid-cols-2">
            {computedRows.map(({ item, price, perPerson, weekdayPerPerson, shiftSavings }, idx) => {
              const pMeta = PLATFORM_META[price.platform];
              return (
                <div
                  key={item.cluster.clusterId}
                  className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-[#161e2e]"
                >
                  <div className="flex gap-3">
                    {item.cluster.images[0] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.cluster.images[0]}
                        alt={item.cluster.canonicalTitle}
                        className="h-20 w-24 shrink-0 rounded-xl object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white dark:bg-white dark:text-slate-950">
                          گزینه {toPersianDigits(idx + 1)}
                        </span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: pMeta.bg, color: pMeta.color }}
                        >
                          {pMeta.nameFa}
                        </span>
                        <span className="ms-auto inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          {toPersianDigits(item.cluster.rating)}
                        </span>
                      </div>
                      <h3 className="mt-1 truncate text-xs font-extrabold text-slate-900 dark:text-white">
                        {item.cluster.canonicalTitle}
                      </h3>
                      <div className="mt-2 flex items-baseline justify-between tabular-nums">
                        <div>
                          <div className="text-[10px] text-slate-400">دُنگ هر نفر</div>
                          <div className="text-sm font-extrabold text-torob-red dark:text-rose-400">
                            {formatToman(perPerson)}
                          </div>
                        </div>
                        <div className="text-end">
                          <div className="text-[10px] text-slate-400">کل {toPersianDigits(nights)} شب</div>
                          <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                            {formatShortToman(price.trueTotalToman)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {shiftSavings >= 200_000 && (
                    <div className="mt-2.5 flex items-center justify-between rounded-xl bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <TrendingDown className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        وسط هفته: دُنگ نفری {formatShortToman(weekdayPerPerson)}
                      </span>
                      <a
                        href={price.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        لینک <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Copyable Telegram/WhatsApp Message Preview */}
          <div className="rounded-2xl border border-slate-200 bg-slate-950 p-4 text-slate-100 dark:border-slate-800">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-400">
                پیش‌نمایش پیام آماده برای گروه تلگرام / واتساپ
              </span>
              <span className="text-[10px] text-slate-400">قابل کپی با یک کلیک</span>
            </div>
            <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-6 text-slate-200">
              {telegramSummary}
            </pre>
          </div>
        </div>

        {/* Footer Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-800 dark:bg-[#0f1520]">
          <button
            type="button"
            onClick={copyShareUrl}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:border-torob-red hover:text-torob-red transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-rose-400"
          >
            {copiedLink ? <Check className="h-4 w-4 text-emerald-600" /> : <Link2 className="h-4 w-4" />}
            <span>{copiedLink ? "لینک اشتراکی کپی شد ✓" : "کپی لینک اشتراکی مقایسه"}</span>
          </button>

          <button
            type="button"
            onClick={copyTelegram}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-torob-red to-rose-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:brightness-105 transition-all"
          >
            {copiedText ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span>{copiedText ? "متن نظرسنجی کپی شد ✓" : "کپی متن برای تلگرام / واتساپ"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
