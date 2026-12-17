"use client";

import { useEffect, useMemo, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, Info, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  addDaysIso,
  analyzeDateRange,
  buildJalaliMonthGrid,
  diffDaysIso,
  getJalaliParts,
  getPersianWeekdayLabels,
  getPresetDateRange,
  parseIsoDate,
} from "@/lib/jalali";
import { toPersianDigits } from "@/lib/persian";
import type { CustomNightMix } from "@/lib/types";

interface PersianDateRangePickerProps {
  value: CustomNightMix;
  onChange: (range: CustomNightMix) => void;
}

export function PersianDateRangePicker({ value, onChange }: PersianDateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [monthOffset, setMonthOffset] = useState(0);

  // Draft selection inside popover
  const [draftStart, setDraftStart] = useState<string>(value.checkIn);
  const [draftEnd, setDraftEnd] = useState<string | null>(value.checkOut);
  const [draftPeak, setDraftPeak] = useState<boolean>(value.isPeakHoliday);

  useEffect(() => {
    if (open) {
      setDraftStart(value.checkIn);
      setDraftEnd(value.checkOut);
      setDraftPeak(value.isPeakHoliday);
    }
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const monthGrid = useMemo(() => buildJalaliMonthGrid(monthOffset), [monthOffset]);
  const weekdays = getPersianWeekdayLabels();

  const draftPreview = useMemo(() => {
    const end = draftEnd || addDaysIso(draftStart, 1);
    return analyzeDateRange(draftStart, end, draftPeak);
  }, [draftStart, draftEnd, draftPeak]);

  const handleDayClick = (iso: string) => {
    // If both start & end were chosen, start fresh selection
    if (draftStart && draftEnd) {
      setDraftStart(iso);
      setDraftEnd(null);
      return;
    }
    // Choosing checkout date
    const diff = diffDaysIso(draftStart, iso);
    if (diff <= 0) {
      // Clicked same or earlier day -> reset start
      setDraftStart(iso);
      setDraftEnd(null);
      return;
    }
    if (diff > 14) {
      setDraftEnd(addDaysIso(draftStart, 14));
      return;
    }
    setDraftEnd(iso);
  };

  const applyPreset = (
    preset: "upcoming_weekend" | "budget_weekday" | "three_night_mix" | "holiday_trip"
  ) => {
    const range = getPresetDateRange(preset);
    onChange(range);
    setOpen(false);
  };

  const confirmSelection = () => {
    onChange(draftPreview);
    setOpen(false);
  };

  return (
    <>
      {/* Single Clean Airbnb-Style Trigger Pill */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-white px-3.5 py-1.5 text-xs font-bold text-torob-ink shadow-2xs transition-all hover:border-torob-red/50 hover:shadow-xs active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-torob-red dark:border-slate-800 dark:bg-[#131924] dark:text-slate-100 dark:hover:border-rose-400/60"
      >
        <Calendar className="h-3.5 w-3.5 text-torob-red dark:text-rose-400 shrink-0" />
        <span className="tabular-nums whitespace-nowrap">{value.shortRangeFa}</span>
        <span className="h-3.5 w-px bg-slate-200 dark:bg-slate-700" />
        <span className="tabular-nums whitespace-nowrap text-torob-red dark:text-rose-400">
          {toPersianDigits(value.nights)} شب
        </span>
        {value.isPeakHoliday && (
          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900 dark:bg-amber-950/70 dark:text-amber-300">
            تعطیلات
          </span>
        )}
      </button>

      {/* Clean Centered Jalali Calendar Modal */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="انتخاب تاریخ ورود و خروج"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 sm:p-4 backdrop-blur-xs"
        >
          <div className="absolute inset-0" onClick={() => setOpen(false)} />
          <div className="animate-modal-in relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#131924] dark:text-slate-100">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-extrabold text-torob-ink dark:text-white">
                  انتخاب تاریخ ورود و خروج
                </h2>
                <p className="mt-0.5 text-[11px] text-torob-muted dark:text-slate-400">
                  {!draftEnd
                    ? "حالا روز خروج را روی تقویم انتخاب کنید"
                    : `${draftPreview.rangeLabelFa} (${draftPreview.breakdownFa})`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="بستن تقویم"
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-torob-ink dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Quick 1-Click Presets */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "upcoming_weekend" as const, label: "آخر هفته پیش‌رو" },
                  { id: "budget_weekday" as const, label: "وسط هفته اقتصادی" },
                  { id: "three_night_mix" as const, label: "۳ شب (چهارشنبه تا شنبه)" },
                  { id: "holiday_trip" as const, label: "ایام تعطیلات" },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-torob-ink transition-colors hover:border-torob-red hover:bg-rose-50 hover:text-torob-red dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-rose-400 dark:hover:text-rose-300"
                  >
                    <Sparkles className="h-3 w-3 text-torob-red dark:text-rose-400" />
                    <span>{p.label}</span>
                  </button>
                ))}
              </div>

              {/* Check-in / Check-out Readout Boxes */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-700/80 dark:bg-slate-900/60">
                  <div className="text-[10px] text-torob-muted dark:text-slate-400">تاریخ ورود</div>
                  <div className="mt-0.5 font-extrabold text-torob-ink dark:text-white">
                    {getJalaliParts(parseIsoDate(draftStart)).fullLabelFa}
                  </div>
                </div>
                <div
                  className={cn(
                    "rounded-2xl border px-3 py-2",
                    !draftEnd
                      ? "border-torob-red bg-rose-50/60 dark:border-rose-500/70 dark:bg-rose-950/30"
                      : "border-slate-200 bg-slate-50/70 dark:border-slate-700/80 dark:bg-slate-900/60"
                  )}
                >
                  <div className="text-[10px] text-torob-muted dark:text-slate-400">تاریخ خروج</div>
                  <div className="mt-0.5 font-extrabold text-torob-ink dark:text-white">
                    {draftEnd
                      ? getJalaliParts(parseIsoDate(draftEnd)).fullLabelFa
                      : "انتخاب کنید..."}
                  </div>
                </div>
              </div>

              {/* Month Navigation Header */}
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  disabled={monthOffset <= 0}
                  onClick={() => setMonthOffset((m) => Math.max(0, m - 1))}
                  aria-label="ماه قبل"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-torob-ink transition-colors hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <span className="text-sm font-extrabold text-torob-ink dark:text-white">
                  {monthGrid.titleFa}
                </span>
                <button
                  type="button"
                  disabled={monthOffset >= 4}
                  onClick={() => setMonthOffset((m) => Math.min(4, m + 1))}
                  aria-label="ماه بعد"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-torob-ink transition-colors hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>

              {/* Calendar Grid (Saturday..Friday) */}
              <div>
                <div className="grid grid-cols-7 text-center text-[11px] font-bold text-torob-muted dark:text-slate-400 pb-2">
                  {weekdays.map((wd, i) => (
                    <div key={wd} className={i >= 5 ? "text-torob-red dark:text-rose-400" : ""}>
                      {wd}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-y-1 text-center">
                  {Array.from({ length: monthGrid.leadingEmptySlots }).map((_, idx) => (
                    <div key={`empty_${idx}`} />
                  ))}

                  {monthGrid.days.map((cell) => {
                    const isStart = cell.iso === draftStart;
                    const isEnd = draftEnd !== null && cell.iso === draftEnd;
                    const inSpan =
                      draftEnd !== null && cell.iso > draftStart && cell.iso < draftEnd;

                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        disabled={cell.isPast}
                        onClick={() => handleDayClick(cell.iso)}
                        className={cn(
                          "tabular-nums relative mx-auto flex h-9 w-9 flex-col items-center justify-center rounded-full text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-torob-red",
                          cell.isPast && "cursor-not-allowed opacity-30",
                          !cell.isPast &&
                            !isStart &&
                            !isEnd &&
                            !inSpan &&
                            "hover:bg-slate-100 dark:hover:bg-slate-800",
                          inSpan &&
                            "rounded-lg bg-rose-100/80 text-torob-red dark:bg-rose-950/60 dark:text-rose-300",
                          (isStart || isEnd) &&
                            "bg-torob-red text-white shadow-sm shadow-torob-red/30",
                          cell.isToday && !isStart && !isEnd && "ring-1 ring-slate-400 dark:ring-slate-500",
                          cell.isWeekend && !isStart && !isEnd && !inSpan && "text-torob-red dark:text-rose-400"
                        )}
                      >
                        <span>{cell.dayFa}</span>
                        {cell.isWeekend && !isStart && !isEnd && (
                          <span className="h-1 w-1 rounded-full bg-torob-red/70 dark:bg-rose-400/80" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Legend + Optional Peak Holiday Switch */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] dark:border-slate-800">
                <div className="flex items-center gap-2 text-torob-muted dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-torob-red" />
                    پنج‌شنبه و جمعه (نرخ آخر هفته)
                  </span>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-1.5 font-bold text-torob-ink dark:text-slate-200">
                  <input
                    id="peak-holiday-toggle"
                    name="isPeakHoliday"
                    type="checkbox"
                    checked={draftPeak}
                    onChange={(e) => setDraftPeak(e.target.checked)}
                    className="h-3.5 w-3.5 accent-amber-600"
                  />
                  <span>جزو تعطیلات رسمی / پیک</span>
                </label>
              </div>

              {/* Honest Transparency Note */}
              <div className="flex items-start gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-[10.5px] leading-5 text-torob-muted dark:bg-slate-900/70 dark:text-slate-400">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span>
                  نرخ کل دقیقاً بر اساس ترکیب شب‌های وسط هفته، آخر هفته و تعطیلات بازه انتخابی شما محاسبه می‌شود (وضعیت خالی بودن قطعی در سایت مبدا چک می‌شود).
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-[#0f1520]">
              <div className="text-xs font-bold text-torob-ink dark:text-slate-200">
                {draftPreview.breakdownFa}
              </div>
              <button
                type="button"
                onClick={confirmSelection}
                className="rounded-full bg-torob-red px-5 py-2 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-torob-redDark active:scale-95"
              >
                اعمال ({toPersianDigits(draftPreview.nights)} شب)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
