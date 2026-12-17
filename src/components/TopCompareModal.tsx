"use client";

import { useEffect } from "react";
import { ExternalLink, Scale, Star, X } from "lucide-react";
import { AMENITY_META, formatToman, PLATFORM_META, toPersianDigits } from "@/lib/persian";
import type { RankedPropertyResult } from "@/lib/types";

interface TopCompareModalProps {
  open: boolean;
  items: RankedPropertyResult[];
  insightFa: string;
  onClose: () => void;
}

export function TopCompareModal({ open, items, insightFa, onClose }: TopCompareModalProps) {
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

  if (!open || items.length === 0) return null;
  const top3 = items.slice(0, 3);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="مقایسه کنارهم ۳ رتبه برتر"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 sm:p-4 backdrop-blur-xs"
    >
      <div className="absolute inset-0" onClick={onClose} />
      <div className="animate-modal-in relative z-10 max-h-[90vh] w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl flex flex-col dark:border-slate-800 dark:bg-[#101622] dark:text-slate-100">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Scale className="h-5 w-5 text-torob-red" />
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              مقایسه کنارهم ۳ رتبه برتر
            </h2>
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

        <div className="overflow-y-auto p-5 space-y-4">
          {insightFa && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs leading-6 text-emerald-950 font-semibold dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-200">
              {insightFa}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="tabular-nums w-full min-w-[660px] border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="w-40 py-3 px-3 text-slate-500 dark:text-slate-400 font-semibold align-bottom">معیار مقایسه</th>
                  {top3.map((r) => {
                    const pMeta = PLATFORM_META[r.bestOfferPrice.platform];
                    return (
                      <th key={r.cluster.clusterId} className="py-3 px-3 align-top">
                        {r.cluster.images[0] && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={r.cluster.images[0]}
                            alt={r.cluster.canonicalTitle}
                            className="mb-2.5 h-24 w-full rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                          />
                        )}
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-full bg-torob-red px-2 py-0.5 text-[10px] font-extrabold text-white">
                            رتبه #{toPersianDigits(r.rank)}
                          </span>
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                            style={{ backgroundColor: pMeta.bg, color: pMeta.color }}
                          >
                            {pMeta.nameFa}
                          </span>
                        </div>
                        <div className="mt-1.5 font-extrabold text-slate-900 dark:text-white line-clamp-2">
                          {r.cluster.canonicalTitle}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                <tr className="bg-rose-50/40 dark:bg-rose-950/25">
                  <td className="py-3.5 px-3 font-bold text-slate-700 dark:text-slate-200">قیمت واقعی شما</td>
                  {top3.map((r) => (
                    <td key={r.cluster.clusterId} className="py-3.5 px-3 font-extrabold text-torob-red dark:text-rose-400 text-sm">
                      {formatToman(r.bestOfferPrice.trueTotalToman)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold text-slate-600 dark:text-slate-400">قیمت تبلیغ‌شده کارت</td>
                  {top3.map((r) => (
                    <td key={r.cluster.clusterId} className="py-3 px-3 text-slate-500 dark:text-slate-400">
                      {formatToman(r.bestOfferPrice.advertisedMinPriceToman)}{" "}
                      <span className="text-[10px] text-amber-700 dark:text-amber-400 font-bold">
                        (+{toPersianDigits(r.bestOfferPrice.baitGapPercent)}٪ جهش)
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold text-slate-600 dark:text-slate-400">نسبت به میانگین شهر</td>
                  {top3.map((r) => (
                    <td key={r.cluster.clusterId} className="py-3 px-3 font-bold">
                      <span className={r.priceDeltaVsMedianPercent <= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}>
                        {r.priceDeltaVsMedianPercent <= 0
                          ? `${toPersianDigits(Math.abs(r.priceDeltaVsMedianPercent))}٪ ارزان‌تر`
                          : `${toPersianDigits(r.priceDeltaVsMedianPercent)}٪ گران‌تر`}
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold text-slate-600 dark:text-slate-400">امتیاز هوشمند تربِ ویلا</td>
                  {top3.map((r) => (
                    <td key={r.cluster.clusterId} className="py-3 px-3 font-extrabold text-emerald-700 dark:text-emerald-400">
                      {toPersianDigits(r.scores.total)} / ۱۰۰
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold text-slate-600 dark:text-slate-400">امتیاز مسافران</td>
                  {top3.map((r) => (
                    <td key={r.cluster.clusterId} className="py-3 px-3">
                      <span className="inline-flex items-center gap-1 font-bold text-slate-800 dark:text-slate-100">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {toPersianDigits(r.cluster.rating)} ({toPersianDigits(r.cluster.reviewCount)} نظر)
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold text-slate-600 dark:text-slate-400">خواب و ظرفیت</td>
                  {top3.map((r) => (
                    <td key={r.cluster.clusterId} className="py-3 px-3 text-slate-700 dark:text-slate-300">
                      {toPersianDigits(r.cluster.bedrooms)} خواب • پایه {toPersianDigits(r.cluster.baseGuests)} تا{" "}
                      {toPersianDigits(r.cluster.maxGuests)} نفر
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold text-slate-600 dark:text-slate-400">امکانات کلیدی</td>
                  {top3.map((r) => (
                    <td key={r.cluster.clusterId} className="py-3 px-3">
                      <div className="flex flex-wrap gap-1">
                        {r.cluster.amenities.slice(0, 4).map((a) => (
                          <span key={a} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] dark:bg-slate-800 dark:text-slate-300">
                            {AMENITY_META[a].shortFa}
                          </span>
                        ))}
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold text-slate-600 dark:text-slate-400">هشدارها</td>
                  {top3.map((r) => (
                    <td key={r.cluster.clusterId} className="py-3 px-3 text-[11px] text-amber-800 dark:text-amber-300">
                      {r.activeWatchOuts.length > 0
                        ? r.activeWatchOuts.slice(0, 2).map((w) => w.label).join(" • ")
                        : "بدون هشدار جدی ✓"}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 px-3" />
                  {top3.map((r) => (
                    <td key={r.cluster.clusterId} className="py-3 px-3">
                      <a
                        href={r.bestOfferPrice.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-[11px] font-bold text-white hover:bg-torob-red transition-colors dark:bg-white dark:text-slate-950 dark:hover:bg-torob-red dark:hover:text-white"
                      >
                        مشاهده در {PLATFORM_META[r.bestOfferPrice.platform].nameFa}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
