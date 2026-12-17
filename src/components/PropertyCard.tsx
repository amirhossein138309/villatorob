"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Heart,
  Loader2,
  Star,
  TrendingDown,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { formatShortToman, formatToman, PLATFORM_META, toPersianDigits } from "@/lib/persian";
import type { RankedPropertyResult } from "@/lib/types";

interface PropertyCardProps {
  item: RankedPropertyResult;
  isFavorite?: boolean;
  onToggleFavorite?: (clusterId: string) => void;
  onSelect: (item: RankedPropertyResult) => void;
}

export function PropertyCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-[#131924]">
      <div className="aspect-[4/3] w-full skeleton-shimmer" />
      <div className="p-4 space-y-2.5">
        <div className="flex justify-between gap-4">
          <div className="h-4 w-3/4 rounded-md skeleton-shimmer" />
          <div className="h-4 w-10 rounded-md skeleton-shimmer" />
        </div>
        <div className="h-3.5 w-1/2 rounded-md skeleton-shimmer" />
        <div className="h-px w-full bg-slate-100 dark:bg-slate-800 my-1" />
        <div className="h-5 w-2/3 rounded-md skeleton-shimmer" />
        <div className="h-3.5 w-1/2 rounded-md skeleton-shimmer" />
      </div>
    </div>
  );
}

export function PropertyCard({
  item,
  isFavorite = false,
  onToggleFavorite,
  onSelect,
}: PropertyCardProps) {
  const { cluster, bestOfferPrice, priceFairness, priceDeltaVsMedianPercent } = item;
  const plat = PLATFORM_META[bestOfferPrice.platform];
  const images = cluster.images.slice(0, 6);

  const [imgIdx, setImgIdx] = useState(0);
  const [imgLoading, setImgLoading] = useState(false);
  const [brokenIndices, setBrokenIndices] = useState<number[]>([]);

  useEffect(() => {
    setImgIdx(0);
    setImgLoading(false);
    setBrokenIndices([]);
  }, [cluster.clusterId]);

  const validIndices = images.map((_, i) => i).filter((i) => !brokenIndices.includes(i));
  const safeIdx = validIndices.includes(imgIdx) ? imgIdx : (validIndices[0] ?? 0);
  const coverImage = validIndices.length > 0 ? images[safeIdx] : "";
  const hasMultipleImages = validIndices.length > 1;
  const currentPosInValid = Math.max(0, validIndices.indexOf(safeIdx));

  useEffect(() => {
    if (!hasMultipleImages) return;
    const nextPos = (currentPosInValid + 1) % validIndices.length;
    const prevPos = (currentPosInValid - 1 + validIndices.length) % validIndices.length;
    [validIndices[nextPos], validIndices[prevPos]].forEach((idx) => {
      const url = images[idx];
      if (url) {
        const pre = new window.Image();
        pre.src = url;
      }
    });
  }, [currentPosInValid, hasMultipleImages, images, validIndices]);

  const goToRelative = (delta: 1 | -1) => (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!hasMultipleImages) return;
    const nextPos = (currentPosInValid + delta + validIndices.length) % validIndices.length;
    const nextRealIdx = validIndices[nextPos];
    if (nextRealIdx !== safeIdx) {
      setImgLoading(true);
      setImgIdx(nextRealIdx);
    }
  };

  const goToIndex = (targetIdx: number) => (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (targetIdx !== safeIdx) {
      setImgLoading(true);
      setImgIdx(targetIdx);
    }
  };

  const primaryWarning = item.activeWatchOuts.find((w) => w.severity === "high");

  return (
    <article
      onClick={() => onSelect(item)}
      className={cn(
        "group flex cursor-pointer flex-col overflow-hidden rounded-2xl border bg-white transition-all duration-250",
        "shadow-[0_2px_10px_rgba(15,23,42,0.05)] hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(15,23,42,0.10)]",
        "dark:bg-[#131924] dark:shadow-[0_4px_18px_rgba(0,0,0,0.35)] dark:hover:shadow-[0_14px_34px_rgba(0,0,0,0.55)]",
        item.rank === 1
          ? "border-rose-200 hover:border-torob-red/60 dark:border-rose-500/40 dark:hover:border-rose-400/70"
          : "border-slate-200/90 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
      )}
    >
      {/* Distinct Framed Photo Stage */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800/80 select-none">
        {coverImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={coverImage}
            src={coverImage}
            alt={`${cluster.canonicalTitle} - تصویر ${toPersianDigits(currentPosInValid + 1)}`}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            loading="lazy"
            onLoad={() => setImgLoading(false)}
            onError={() => {
              setImgLoading(false);
              setBrokenIndices((prev) => (prev.includes(safeIdx) ? prev : [...prev, safeIdx]));
            }}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-100 dark:bg-slate-800 text-xs text-torob-muted dark:text-slate-400">
            بدون تصویر
          </div>
        )}

        {imgLoading && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/20">
            <Loader2 className="h-5 w-5 animate-spin text-white" />
          </div>
        )}

        {/* Top Start: High-Contrast Crisp Badge */}
        <div className="pointer-events-none absolute start-3 top-3 z-10">
          {item.rank === 1 ? (
            <span className="rounded-full bg-torob-red px-2.5 py-1 text-[11px] font-extrabold text-white shadow-md">
              پیشنهاد اول • {plat.nameFa}
            </span>
          ) : (
            <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-torob-ink shadow-sm backdrop-blur-sm dark:bg-slate-900/90 dark:text-slate-100">
              {plat.nameFa}
            </span>
          )}
        </div>

        {/* Top End: Clean Wishlist Heart */}
        {onToggleFavorite && (
          <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleFavorite(cluster.clusterId);
            }}
            aria-label={isFavorite ? "حذف از نشان‌شده‌ها" : "افزودن به نشان‌شده‌ها"}
            aria-pressed={isFavorite}
            className="absolute end-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-xs transition-transform hover:scale-110 hover:bg-black/50 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Heart
              className={cn(
                "h-[18px] w-[18px] transition-colors",
                isFavorite ? "fill-torob-red text-torob-red" : "text-white"
              )}
            />
          </button>
        )}

        {/* Carousel Arrows */}
        {hasMultipleImages && (
          <>
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={goToRelative(-1)}
              aria-label="تصویر قبلی"
              className="absolute start-2.5 top-1/2 z-20 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-torob-ink shadow-md transition-all opacity-80 sm:opacity-0 sm:group-hover:opacity-95 hover:!opacity-100 hover:scale-105 active:scale-95 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-torob-red dark:bg-slate-900/90 dark:text-white"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={goToRelative(1)}
              aria-label="تصویر بعدی"
              className="absolute end-2.5 top-1/2 z-20 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-torob-ink shadow-md transition-all opacity-80 sm:opacity-0 sm:group-hover:opacity-95 hover:!opacity-100 hover:scale-105 active:scale-95 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-torob-red dark:bg-slate-900/90 dark:text-white"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={2.5} />
            </button>

            {/* Bottom Center Dots */}
            <div className="absolute inset-x-0 bottom-2.5 z-20 flex items-center justify-center gap-1.5">
              {validIndices.map((realIdx) => (
                <button
                  key={realIdx}
                  type="button"
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={goToIndex(realIdx)}
                  aria-label={`تصویر ${toPersianDigits(validIndices.indexOf(realIdx) + 1)}`}
                  className={cn(
                    "h-1.5 rounded-full shadow-xs transition-all",
                    realIdx === safeIdx ? "w-4 bg-white" : "w-1.5 bg-white/60 hover:bg-white/90"
                  )}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Clearly Padded, Calm Card Content */}
      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        {/* Row 1: Title + Rating */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[14.5px] font-bold leading-6 text-torob-ink line-clamp-1 transition-colors group-hover:text-torob-red dark:text-slate-100 dark:group-hover:text-rose-400">
            {cluster.canonicalTitle}
          </h3>
          <div className="tabular-nums flex shrink-0 items-center gap-1 pt-0.5 text-xs font-bold text-torob-ink dark:text-slate-200">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span>{toPersianDigits(cluster.rating)}</span>
          </div>
        </div>

        {/* Row 2: Clean Metadata */}
        <div className="tabular-nums mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-torob-muted dark:text-slate-400">
          <span className="truncate max-w-[135px]">{cluster.cityFa}</span>
          <span>·</span>
          <span>{toPersianDigits(cluster.bedrooms)} خواب</span>
          <span>·</span>
          <span>تا {toPersianDigits(cluster.maxGuests)} نفر</span>
          {cluster.instantBooking && (
            <>
              <span>·</span>
              <span className="inline-flex items-center gap-0.5 font-semibold text-torob-emerald dark:text-emerald-400">
                <Zap className="h-3 w-3" />
                آنی
              </span>
            </>
          )}
        </div>

        {/* Hairline Divider Separating Specs from Price */}
        <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800/90">
          {/* Row 3: Clean Non-Wrapping True Price + Crossed Card Price */}
          <div className="tabular-nums flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-1.5 min-w-0">
              <span className="whitespace-nowrap text-[15px] font-extrabold text-torob-ink dark:text-white">
                {formatToman(bestOfferPrice.trueTotalToman)}
              </span>
              {bestOfferPrice.nights > 1 ? (
                <span className="whitespace-nowrap text-[10px] font-bold text-torob-muted dark:text-slate-400">
                  ({toPersianDigits(bestOfferPrice.nights)} شب)
                </span>
              ) : bestOfferPrice.baitGapPercent > 12 ? (
                <span className="whitespace-nowrap text-[11px] text-slate-400 line-through dark:text-slate-500">
                  {formatShortToman(bestOfferPrice.advertisedMinPriceToman).replace(" میلیون", "م")}
                </span>
              ) : null}
            </div>
            <span className="whitespace-nowrap shrink-0 text-[11px] font-semibold text-torob-muted dark:text-slate-400">
              نفری {formatShortToman(item.perPersonToman)}
            </span>
          </div>

          {/* Row 4: Single Quiet Value Signal */}
          <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
            {primaryWarning ? (
              <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400 truncate">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                <span className="truncate">{primaryWarning.label}</span>
              </span>
            ) : priceFairness === "bargain" ? (
              <span className="tabular-nums inline-flex items-center gap-1 font-bold text-torob-emerald dark:text-emerald-400">
                <TrendingDown className="h-3.5 w-3.5 shrink-0" />
                {toPersianDigits(Math.abs(priceDeltaVsMedianPercent))}٪ زیر میانگین {cluster.hubFa}
              </span>
            ) : item.weekdayShiftSavingsToman >= 450_000 ? (
              <span className="tabular-nums text-torob-muted dark:text-slate-400">
                وسط هفته {formatShortToman(item.weekdayShiftSavingsToman)} ارزان‌تر
              </span>
            ) : (
              <span className="text-torob-muted dark:text-slate-400">قیمت منصفانه بازار</span>
            )}

            <span className="shrink-0 font-bold text-torob-red dark:text-rose-400 opacity-0 transition-opacity group-hover:opacity-100">
              جزئیات ←
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
