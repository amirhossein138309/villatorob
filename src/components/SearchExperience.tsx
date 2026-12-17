"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  Heart,
  LayoutGrid,
  Loader2,
  Map as MapIcon,
  MessageSquareShare,
  RotateCcw,
  Scale,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { GroupShareModal } from "./GroupShareModal";
import { Navbar } from "./Navbar";
import { PersianDateRangePicker } from "./PersianDateRangePicker";
import { PropertyCard, PropertyCardSkeleton } from "./PropertyCard";
import { PropertyDetailDrawer } from "./PropertyDetailDrawer";
import { TopCompareModal } from "./TopCompareModal";
import { UrlAuditorModal } from "./UrlAuditorModal";
import { cn } from "@/lib/cn";
import { addDaysIso, analyzeDateRange, getPresetDateRange } from "@/lib/jalali";
import { AMENITY_META, formatShortToman, toPersianDigits } from "@/lib/persian";
import type {
  CounterfactualSuggestion,
  CustomNightMix,
  DayType,
  PlatformId,
  RankedPropertyResult,
  RankMode,
  SearchResponsePayload,
} from "@/lib/types";
import { runClientSearch, type LiveAuditResult } from "@/lib/clientEngine";

const PriceFairnessMap = dynamic(
  () => import("./PriceFairnessMap").then((m) => m.PriceFairnessMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[540px] items-center justify-center rounded-2xl border border-slate-200 bg-white text-xs font-bold text-torob-muted dark:border-slate-800 dark:bg-[#131924] dark:text-slate-400">
        <Loader2 className="me-2 h-5 w-5 animate-spin text-torob-red" />
        در حال بارگذاری نقشه...
      </div>
    ),
  }
);

const QUICK_CHIPS = [
  {
    label: "کردان استخر آب‌گرم",
    query: "ویلای استخر آب‌گرم در کردان برای ۶ نفر پنج‌شنبه زیر ۱۰ میلیون، جاده‌اش خاکی نباشه",
  },
  {
    label: "کلبه جنگلی ماسال",
    query: "کلبه جنگلی دنج در ماسال برای ۲ نفر وسط هفته تا ۴ میلیون",
  },
  {
    label: "ویلا ساحلی رامسر",
    query: "ویلا ساحلی رامسر برای ۸ نفر آخر هفته با استخر و رزرو آنی",
  },
  {
    label: "اقتصادی کیش",
    query: "اقامتگاه اقتصادی کیش برای ۴ نفر ایام تعطیلات زیر ۶ تومن",
  },
];

const RANK_MODES: { id: RankMode; label: string }[] = [
  { id: "balanced", label: "پیشنهاد هوشمند" },
  { id: "cheapest_true", label: "ارزان‌ترین واقعی" },
  { id: "top_rated", label: "بالاترین امتیاز" },
  { id: "group_fun", label: "مناسب جمع و تفریح" },
];

export function SearchExperience() {
  const [viewMode, setViewMode] = useState<"grid" | "map">("grid");
  const [auditorOpen, setAuditorOpen] = useState(false);
  const [auditResult, setAuditResult] = useState<LiveAuditResult | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [query, setQuery] = useState(QUICK_CHIPS[0].query);
  const [data, setData] = useState<SearchResponsePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [guestsOverride, setGuestsOverride] = useState<number | undefined>(undefined);
  const [dateRangeOverride, setDateRangeOverride] = useState<CustomNightMix | undefined>(undefined);
  const [hubOverride, setHubOverride] = useState<string | undefined>(undefined);
  const [maxBudgetOverride, setMaxBudgetOverride] = useState<number | null | undefined>(undefined);
  const [rankModeOverride, setRankModeOverride] = useState<RankMode | undefined>(undefined);
  const [platformFilter, setPlatformFilter] = useState<PlatformId | "all">("all");
  const [instantOnly, setInstantOnly] = useState(false);

  const [favorites, setFavorites] = useState<string[]>([]);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(24);

  const [selectedItem, setSelectedItem] = useState<RankedPropertyResult | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [groupShareOpen, setGroupShareOpen] = useState(false);

  const runSearch = useCallback(
    async (opts: {
      q: string;
      guests?: number;
      dateRange?: CustomNightMix;
      hubSlug?: string;
      maxBudgetToman?: number | null;
      rankMode?: RankMode;
      platform?: PlatformId | "all";
      instant?: boolean;
    }) => {
      setLoading(true);
      setSearchError(null);
      try {
        const json = await runClientSearch({
          query: opts.q,
          guests: opts.guests,
          checkIn: opts.dateRange?.checkIn,
          checkOut: opts.dateRange?.checkOut,
          isPeakHoliday: opts.dateRange?.isPeakHoliday,
          hubSlug: opts.hubSlug,
          maxBudgetToman: opts.maxBudgetToman,
          rankMode: opts.rankMode,
          platform: opts.platform ?? "all",
          instantOnly: opts.instant ?? false,
        });
        setData(json);
        setVisibleCount(24);
      } catch {
        setSearchError("در دریافت نتایج مشکلی پیش آمد. لطفاً دوباره امتحان کنید.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shareParam = params.get("share");
    const guestsParam = Number(params.get("guests"));
    const checkInParam = params.get("checkIn");
    const checkOutParam = params.get("checkOut");
    const peakParam = params.get("peak") === "1";

    const initGuests =
      Number.isFinite(guestsParam) && guestsParam >= 1 && guestsParam <= 20 ? guestsParam : undefined;
    const initRange =
      checkInParam && checkOutParam && /^\d{4}-\d{2}-\d{2}$/.test(checkInParam) && /^\d{4}-\d{2}-\d{2}$/.test(checkOutParam)
        ? analyzeDateRange(checkInParam, checkOutParam, peakParam)
        : undefined;

    if (shareParam) {
      const ids = shareParam.split(",").filter(Boolean);
      if (ids.length > 0) {
        setFavorites(ids);
        setShowFavoritesOnly(true);
        if (initGuests) setGuestsOverride(initGuests);
        if (initRange) setDateRangeOverride(initRange);
        runSearch({ q: "", guests: initGuests, dateRange: initRange, hubSlug: "all" });
        return;
      }
    }

    runSearch({ q: QUICK_CHIPS[0].query });
  }, [runSearch]);

  useEffect(() => {
    if (!filtersOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFiltersOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filtersOpen]);

  const toggleFavorite = (clusterId: string) => {
    setFavorites((prev) =>
      prev.includes(clusterId) ? prev.filter((id) => id !== clusterId) : [...prev, clusterId]
    );
  };

  const resetAllFilters = () => {
    setShowFavoritesOnly(false);
    setGuestsOverride(undefined);
    setDateRangeOverride(undefined);
    setHubOverride("all");
    setMaxBudgetOverride(undefined);
    setRankModeOverride("balanced");
    setPlatformFilter("all");
    setInstantOnly(false);
    setQuery("");
    runSearch({ q: "", hubSlug: "all", rankMode: "balanced", platform: "all", instant: false });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowFavoritesOnly(false);
    setGuestsOverride(undefined);
    setDateRangeOverride(undefined);
    setHubOverride(undefined);
    setMaxBudgetOverride(undefined);
    setRankModeOverride(undefined);
    runSearch({
      q: query,
      platform: platformFilter,
      instant: instantOnly,
    });
  };

  const handleChipClick = (presetQuery: string) => {
    setQuery(presetQuery);
    setShowFavoritesOnly(false);
    setGuestsOverride(undefined);
    setDateRangeOverride(undefined);
    setHubOverride(undefined);
    setMaxBudgetOverride(undefined);
    setRankModeOverride(undefined);
    setPlatformFilter("all");
    setInstantOnly(false);
    runSearch({ q: presetQuery });
  };

  // Derive a real Jalali date range matching the parsed intent when user hasn't picked custom dates yet
  const inferredDateRange: CustomNightMix = (() => {
    const dt: DayType = data?.intent.dayType ?? "weekend";
    const n = data?.intent.nights ?? 1;
    const base =
      dt === "weekday"
        ? getPresetDateRange("budget_weekday")
        : dt === "holiday"
          ? getPresetDateRange("holiday_trip")
          : getPresetDateRange("upcoming_weekend");
    return analyzeDateRange(base.checkIn, addDaysIso(base.checkIn, Math.max(1, n)), dt === "holiday");
  })();

  const activeDateRange = dateRangeOverride ?? data?.intent.dateRange ?? inferredDateRange;
  const activeGuests = guestsOverride ?? data?.intent.guests ?? 4;
  const activeDayType: DayType = activeDateRange.dominantDayType;
  const activeHub = hubOverride ?? (data?.intent.hubSlugs.length === 1 ? data.intent.hubSlugs[0] : "all");
  const activeRankMode = rankModeOverride ?? data?.rankMode ?? "balanced";

  const extraFiltersCount =
    (platformFilter !== "all" ? 1 : 0) +
    (instantOnly ? 1 : 0) +
    (activeRankMode !== "balanced" ? 1 : 0);

  const triggerFilterUpdate = (next: {
    guests?: number;
    dateRange?: CustomNightMix;
    hubSlug?: string;
    maxBudgetToman?: number | null;
    rankMode?: RankMode;
    platform?: PlatformId | "all";
    instant?: boolean;
  }) => {
    const g = next.guests !== undefined ? next.guests : guestsOverride;
    const dr = next.dateRange !== undefined ? next.dateRange : dateRangeOverride;
    const h = next.hubSlug !== undefined ? next.hubSlug : hubOverride;
    const b = next.maxBudgetToman !== undefined ? next.maxBudgetToman : maxBudgetOverride;
    const r = next.rankMode !== undefined ? next.rankMode : rankModeOverride;
    const p = next.platform !== undefined ? next.platform : platformFilter;
    const inst = next.instant !== undefined ? next.instant : instantOnly;

    if (next.guests !== undefined) setGuestsOverride(next.guests);
    if (next.dateRange !== undefined) setDateRangeOverride(next.dateRange);
    if (next.hubSlug !== undefined) setHubOverride(next.hubSlug);
    if (next.maxBudgetToman !== undefined) setMaxBudgetOverride(next.maxBudgetToman);
    if (next.rankMode !== undefined) setRankModeOverride(next.rankMode);
    if (next.platform !== undefined) setPlatformFilter(next.platform);
    if (next.instant !== undefined) setInstantOnly(next.instant);

    runSearch({
      q: query,
      guests: g,
      dateRange: dr,
      hubSlug: h,
      maxBudgetToman: b,
      rankMode: r,
      platform: p,
      instant: inst,
    });
  };

  const handleHubTabClick = (slug: string) => {
    setShowFavoritesOnly(false);
    const isPresetQuery = QUICK_CHIPS.some((c) => c.query === query);
    const queryHasHub = (data?.intent.hubSlugs.length || 0) > 0;

    if (slug === "all") {
      setQuery("");
      setGuestsOverride(undefined);
      setMaxBudgetOverride(undefined);
      setHubOverride("all");
      runSearch({
        q: "",
        dateRange: dateRangeOverride,
        hubSlug: "all",
        rankMode: rankModeOverride,
        platform: platformFilter,
        instant: instantOnly,
      });
      return;
    }

    if (isPresetQuery || queryHasHub) {
      setQuery("");
      setGuestsOverride(undefined);
      setMaxBudgetOverride(undefined);
      setHubOverride(slug);
      runSearch({
        q: "",
        dateRange: dateRangeOverride,
        hubSlug: slug,
        rankMode: rankModeOverride,
        platform: platformFilter,
        instant: instantOnly,
      });
      return;
    }

    triggerFilterUpdate({ hubSlug: slug });
  };

  const shiftToWeekdayDates = () => {
    const wk = getPresetDateRange("budget_weekday");
    const sameNightsRange = analyzeDateRange(
      wk.checkIn,
      addDaysIso(wk.checkIn, Math.min(3, Math.max(1, activeDateRange.nights))),
      false
    );
    triggerFilterUpdate({ dateRange: sameNightsRange });
  };

  const applyCounterfactual = (cf: CounterfactualSuggestion) => {
    if (cf.action === "shift_weekday") {
      shiftToWeekdayDates();
    } else if (cf.action === "expand_budget" && cf.targetBudgetToman) {
      triggerFilterUpdate({ maxBudgetToman: cf.targetBudgetToman });
    } else if (cf.action === "switch_hub" && cf.targetHubSlug) {
      triggerFilterUpdate({ hubSlug: cf.targetHubSlug });
    } else if (cf.action === "relax_instant") {
      triggerFilterUpdate({ instant: false });
    } else if (cf.action === "all_platforms") {
      triggerFilterUpdate({ platform: "all" });
    }
  };

  const visibleResults = (data?.results || []).filter((item) =>
    showFavoritesOnly ? favorites.includes(item.cluster.clusterId) : true
  );

  const groupShareItems = (() => {
    const favMatches = (data?.results || []).filter((r) => favorites.includes(r.cluster.clusterId));
    return favMatches.length > 0 ? favMatches : (data?.results || []).slice(0, 3);
  })();

  const totalCatalogCount = (data?.facets.hubs || []).reduce((sum, h) => sum + h.count, 0);
  const displayedResults = visibleResults.slice(0, visibleCount);
  const remainingCount = Math.max(0, visibleResults.length - displayedResults.length);

  const topPick = data?.results[0];

  const activeParsedPills: string[] = (() => {
    if (!data?.intent) return [];
    const it = data.intent;
    const pills: string[] = [];
    if (it.preferredPropertyType) {
      const typeMap = {
        villa: "ویلا",
        cottage: "کلبه",
        apartment: "آپارتمان",
        suite: "سوئیت",
        ecotourism: "بوم‌گردی",
      };
      pills.push(typeMap[it.preferredPropertyType]);
    }
    if (it.exactBedrooms !== null) pills.push(`${toPersianDigits(it.exactBedrooms)} خوابه`);
    else if (it.minBedrooms !== null) pills.push(`حداقل ${toPersianDigits(it.minBedrooms)} خواب`);
    else if (it.maxBedrooms !== null) pills.push(`حداکثر ${toPersianDigits(it.maxBedrooms)} خواب`);
    for (const a of it.requiredAmenities) {
      pills.push(AMENITY_META[a].shortFa);
    }
    for (const a of it.excludedAmenities) {
      pills.push(`بدون ${AMENITY_META[a].shortFa}`);
    }
    if (it.minBudgetToman && it.maxBudgetToman) {
      pills.push(`${formatShortToman(it.minBudgetToman)} تا ${formatShortToman(it.maxBudgetToman)}`);
    } else if (it.maxBudgetToman) {
      pills.push(`تا ${formatShortToman(it.maxBudgetToman)}`);
    } else if (it.minBudgetToman) {
      pills.push(`از ${formatShortToman(it.minBudgetToman)}`);
    }
    if (it.dealbreakers.includes("dirt_road")) pills.push("بدون جاده خاکی");
    if (it.dealbreakers.includes("many_stairs")) pills.push("بدون پله زیاد");
    if (it.dealbreakers.includes("cleanliness_dip")) pills.push("نظافت تاییدشده");
    if (it.subAreaKeywords.length > 0) pills.push(`محله: ${it.subAreaKeywords.join("، ")}`);
    return pills;
  })();

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6f9] transition-colors duration-200 dark:bg-[#0b0f17]">
      <Navbar
        favoritesCount={favorites.length}
        showFavoritesOnly={showFavoritesOnly}
        onToggleFavoritesOnly={() => setShowFavoritesOnly((v) => !v)}
        onOpenAuditor={() => setAuditorOpen(true)}
      />

      {/* Calm, Focused Search Header */}
      <section className="border-b border-slate-200/70 bg-white transition-colors dark:border-slate-800/80 dark:bg-[#0f1520]">
        <div className="mx-auto max-w-4xl px-4 pb-6 pt-7 sm:px-6 sm:pb-7 sm:pt-9 text-center">
          <h1 className="text-2xl font-extrabold tracking-tight text-torob-ink dark:text-white sm:text-[32px]">
            قیمت <span className="text-torob-red dark:text-rose-400">واقعی</span> ویلا رو پیدا کن
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-torob-muted dark:text-slate-400">
            مقایسه جاباما، شب و جاجیگا با احتساب آخر هفته و نفر اضافه — بدون غافلگیری قیمت
          </p>

          {/* Iconic Single Search Capsule */}
          <form onSubmit={handleSubmit} className="mt-5">
            <div className="flex items-center gap-2 rounded-full border border-slate-200/90 bg-white p-1.5 shadow-[0_6px_24px_rgba(20,24,31,0.06)] transition-all focus-within:border-torob-red/60 focus-within:shadow-[0_8px_28px_rgba(215,57,72,0.10)] dark:border-slate-700/90 dark:bg-[#151c29] dark:shadow-[0_8px_28px_rgba(0,0,0,0.35)] dark:focus-within:border-rose-400/70">
              <div className="flex flex-1 items-center gap-2.5 ps-3.5 pe-1">
                <Search className="h-4.5 w-4.5 text-slate-400 shrink-0" />
                <input
                  id="villatorob-search-input"
                  name="query"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="کجا و چه ویلایی می‌خوای؟ (مثلاً: کردان ۶ نفر پنج‌شنبه استخر آب‌گرم)"
                  className="w-full bg-transparent py-2 text-xs sm:text-sm font-medium text-torob-ink placeholder:text-slate-400 outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="پاک کردن"
                    className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-torob-ink dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-torob-red px-5 sm:px-6 py-2.5 text-xs sm:text-sm font-bold text-white transition-colors hover:bg-torob-redDark active:scale-95 disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>جست‌وجو</span>}
              </button>
            </div>
          </form>

          {/* 4 Quiet Quick Suggestions */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
            {QUICK_CHIPS.map((c) => {
              const active = query === c.query;
              return (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => handleChipClick(c.query)}
                  className={cn(
                    "rounded-full px-3 py-1 text-[11px] font-semibold transition-colors",
                    active
                      ? "bg-torob-ink text-white dark:bg-white dark:text-slate-950"
                      : "bg-slate-100 text-torob-muted hover:bg-slate-200/80 hover:text-torob-ink dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                  )}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Airbnb-Style Clean Destination Category Bar */}
      {data && data.facets.hubs.length > 0 && (
        <div className="border-b border-slate-200/80 bg-white transition-colors dark:border-slate-800/80 dark:bg-[#0f1520]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="no-scrollbar flex items-center gap-6 overflow-x-auto pt-3">
              <button
                type="button"
                onClick={() => handleHubTabClick("all")}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 border-b-2 pb-3 text-xs font-bold transition-colors",
                  activeHub === "all"
                    ? "border-torob-ink text-torob-ink dark:border-white dark:text-white"
                    : "border-transparent text-torob-muted hover:border-slate-300 hover:text-torob-ink dark:text-slate-400 dark:hover:border-slate-600 dark:hover:text-slate-200"
                )}
              >
                <span className="whitespace-nowrap">همه شهرها</span>
                {totalCatalogCount > 0 && (
                  <span className="tabular-nums text-[10px] font-medium opacity-65">
                    ({toPersianDigits(totalCatalogCount)})
                  </span>
                )}
              </button>
              {data.facets.hubs.map((h) => {
                const active = activeHub === h.slug;
                return (
                  <button
                    key={h.slug}
                    type="button"
                    onClick={() => handleHubTabClick(h.slug)}
                    className={cn(
                      "flex shrink-0 items-center gap-2 border-b-2 pb-3 text-xs font-bold transition-colors",
                      active
                        ? "border-torob-red text-torob-red dark:border-rose-400 dark:text-rose-400"
                        : "border-transparent text-torob-muted hover:border-slate-300 hover:text-torob-ink dark:text-slate-400 dark:hover:border-slate-600 dark:hover:text-slate-200"
                    )}
                  >
                    {h.coverImage && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={h.coverImage}
                        alt=""
                        className="h-6 w-6 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700"
                        loading="lazy"
                      />
                    )}
                    <span className="whitespace-nowrap">{h.label}</span>
                    <span className="tabular-nums text-[10px] font-medium opacity-65">
                      ({toPersianDigits(h.count)})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Workspace on Subtle Neutral Canvas so Cards Clearly Separate */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 space-y-5">
        {/* Clean Single-Row Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Start: Real Persian Date Picker + Guests + Filters */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Unified Jalali Check-in / Check-out Picker */}
            <PersianDateRangePicker
              value={activeDateRange}
              onChange={(range) => triggerFilterUpdate({ dateRange: range })}
            />

            {/* Guest Counter */}
            <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-2.5 py-1 text-xs shadow-2xs dark:border-slate-800 dark:bg-[#131924]">
              <button
                type="button"
                onClick={() => triggerFilterUpdate({ guests: Math.max(1, activeGuests - 1) })}
                aria-label="کاهش نفرات"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 font-bold text-torob-ink hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                −
              </button>
              <span className="tabular-nums px-1 font-bold text-torob-ink dark:text-slate-100">
                {toPersianDigits(activeGuests)} نفر
              </span>
              <button
                type="button"
                onClick={() => triggerFilterUpdate({ guests: Math.min(20, activeGuests + 1) })}
                aria-label="افزایش نفرات"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 font-bold text-torob-ink hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                +
              </button>
            </div>

            {/* Single Clean Filters Button */}
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold shadow-2xs transition-colors",
                extraFiltersCount > 0
                  ? "border-torob-ink bg-torob-ink text-white dark:border-white dark:bg-white dark:text-slate-950"
                  : "border-slate-200/80 bg-white text-torob-ink hover:border-slate-300 dark:border-slate-800 dark:bg-[#131924] dark:text-slate-100 dark:hover:border-slate-700"
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>فیلترها</span>
              {extraFiltersCount > 0 && (
                <span className="tabular-nums flex h-4 w-4 items-center justify-center rounded-full bg-torob-red text-[10px] font-extrabold text-white">
                  {toPersianDigits(extraFiltersCount)}
                </span>
              )}
            </button>
          </div>

          {/* End: Compare + Group Split + Map Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            {data && data.results.length >= 2 && (
              <>
                <button
                  type="button"
                  onClick={() => setGroupShareOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3 py-1.5 text-xs font-bold text-torob-ink shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#131924] dark:text-slate-100 dark:hover:border-slate-700"
                >
                  <MessageSquareShare className="h-3.5 w-3.5 text-torob-emerald dark:text-emerald-400" />
                  <span>دُنگ گروهی</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCompareOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3 py-1.5 text-xs font-bold text-torob-ink shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#131924] dark:text-slate-100 dark:hover:border-slate-700"
                >
                  <Scale className="h-3.5 w-3.5 text-torob-red dark:text-rose-400" />
                  <span className="hidden sm:inline">مقایسه ۳ برتر</span>
                  <span className="sm:hidden">مقایسه</span>
                </button>
              </>
            )}

            {/* View Toggle: List vs Map */}
            <div className="inline-flex rounded-full border border-slate-200/80 bg-white p-0.5 text-xs shadow-2xs dark:border-slate-800 dark:bg-[#131924]">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-3 py-1 font-bold transition-all",
                  viewMode === "grid"
                    ? "bg-torob-ink text-white shadow-xs dark:bg-white dark:text-slate-950"
                    : "text-torob-muted hover:text-torob-ink dark:text-slate-400 dark:hover:text-white"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>لیست</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("map")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-3 py-1 font-bold transition-all",
                  viewMode === "map"
                    ? "bg-torob-red text-white shadow-xs"
                    : "text-torob-muted hover:text-torob-ink dark:text-slate-400 dark:hover:text-white"
                )}
              >
                <MapIcon className="h-3.5 w-3.5" />
                <span>نقشه</span>
              </button>
            </div>
          </div>
        </div>

        {/* Active Parsed Constraints Strip (compact transparency of enforced query filters) */}
        {data && !showFavoritesOnly && activeParsedPills.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-bold text-torob-muted dark:text-slate-400">
              فیلترهای فعال جست‌وجو:
            </span>
            {activeParsedPills.map((pill) => (
              <span
                key={pill}
                className="rounded-full border border-slate-200/90 bg-white px-2.5 py-0.5 font-bold text-torob-ink shadow-2xs dark:border-slate-700/80 dark:bg-[#131924] dark:text-slate-200"
              >
                {pill}
              </span>
            ))}
          </div>
        )}

        {/* Transparent Relaxation Notice (ONLY shown when 0 listings matched ALL strict filters) */}
        {data && !showFavoritesOnly && data.relaxedConstraintsFa && data.relaxedConstraintsFa.length > 0 && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300/80 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200"
          >
            <div className="flex items-center gap-2 font-semibold leading-6">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                دقیقاً با تمام شرط‌ها اقامتگاهی پیدا نشد — نزدیک‌ترین گزینه‌ها با باز کردن شرط{" "}
                <strong className="font-extrabold">«{data.relaxedConstraintsFa.join("، ")}»</strong>{" "}
                نمایش داده شده‌اند.
              </span>
            </div>
            <button
              type="button"
              onClick={resetAllFilters}
              className="shrink-0 rounded-full border border-amber-400/80 bg-white px-3 py-1 text-[11px] font-bold text-amber-950 transition-colors hover:bg-amber-100 dark:border-amber-700 dark:bg-[#131924] dark:text-amber-200 dark:hover:bg-amber-900/50"
            >
              پاک کردن فیلترها
            </button>
          </div>
        )}

        {/* Ultra-Slim 1-Line Smart Insight Strip */}
        {data && topPick && !showFavoritesOnly && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 text-xs shadow-2xs dark:border-slate-800 dark:bg-[#131924]">
            <div className="flex flex-wrap items-center gap-2 min-w-0 leading-6">
              <Sparkles className="h-4 w-4 text-torob-red dark:text-rose-400 shrink-0" />
              <span className="text-torob-ink dark:text-slate-200 font-semibold">
                بهترین انتخاب بین{" "}
                <strong className="tabular-nums">{toPersianDigits(data.matchedCount)}</strong> ویلا:{" "}
                <button
                  type="button"
                  onClick={() => setSelectedItem(topPick)}
                  className="font-extrabold text-torob-red hover:underline dark:text-rose-400"
                >
                  {topPick.cluster.canonicalTitle}
                </button>{" "}
                <span className="tabular-nums text-torob-muted dark:text-slate-400">
                  ({formatShortToman(topPick.bestOfferPrice.trueTotalToman)} • نفری{" "}
                  {formatShortToman(topPick.perPersonToman)})
                </span>
              </span>
            </div>

            {activeDayType !== "weekday" && data.avgWeekdaySavingsPercent >= 12 && (
              <button
                type="button"
                onClick={shiftToWeekdayDates}
                className="tabular-nums inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800 transition-colors hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
              >
                <CalendarClock className="h-3.5 w-3.5 text-torob-emerald dark:text-emerald-400" />
                وسط هفته {toPersianDigits(data.avgWeekdaySavingsPercent)}٪ ارزان‌تره
              </button>
            )}
          </div>
        )}

        {/* Feature 3: Counterfactual Query Relaxation Chips (Only appears when strict matches are scarce) */}
        {data && !showFavoritesOnly && data.counterfactuals && data.counterfactuals.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200/80 bg-amber-50/70 px-4 py-2.5 text-xs dark:border-amber-900/50 dark:bg-amber-950/30">
            <span className="font-extrabold text-amber-950 dark:text-amber-300">
              نتایج محدود است؟ پیشنهاد هوشمند برای گزینه‌های بیشتر:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {data.counterfactuals.map((cf) => (
                <button
                  key={cf.id}
                  type="button"
                  onClick={() => applyCounterfactual(cf)}
                  className="tabular-nums rounded-full border border-amber-300/80 bg-white px-3 py-1 text-[11px] font-bold text-amber-950 shadow-2xs transition-colors hover:border-torob-red hover:bg-torob-red hover:text-white dark:border-amber-700/70 dark:bg-[#131924] dark:text-amber-200 dark:hover:border-torob-red dark:hover:bg-torob-red dark:hover:text-white"
                >
                  {cf.labelFa}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Favorites Mode Indicator */}
        {showFavoritesOnly && (
          <div className="flex items-center justify-between rounded-2xl border border-rose-200/80 bg-rose-50 px-4 py-2.5 text-xs dark:border-rose-900/60 dark:bg-rose-950/40">
            <span className="inline-flex items-center gap-1.5 font-bold text-torob-red dark:text-rose-400">
              <Heart className="h-4 w-4 fill-torob-red" />
              نمایش {toPersianDigits(visibleResults.length)} اقامتگاه نشان‌شده
            </span>
            <button
              type="button"
              onClick={() => setShowFavoritesOnly(false)}
              className="font-bold text-torob-ink hover:underline dark:text-slate-200"
            >
              نمایش همه
            </button>
          </div>
        )}

        {/* Error State */}
        {searchError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <div className="flex items-center gap-2 font-bold">
              <AlertCircle className="h-4 w-4 text-torob-red shrink-0" />
              <span>{searchError}</span>
            </div>
            <button
              type="button"
              onClick={() =>
                runSearch({
                  q: query,
                  guests: guestsOverride,
                  dateRange: dateRangeOverride,
                  hubSlug: hubOverride,
                  maxBudgetToman: maxBudgetOverride,
                  rankMode: rankModeOverride,
                  platform: platformFilter,
                  instant: instantOnly,
                })
              }
              className="inline-flex items-center gap-1 rounded-full bg-torob-red px-3.5 py-1.5 font-bold text-white hover:bg-torob-redDark"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              تلاش مجدد
            </button>
          </div>
        )}

        {/* Clearly Separated Cards Grid OR Price-Fairness Map */}
        {loading && !data ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <PropertyCardSkeleton key={i} />
            ))}
          </div>
        ) : visibleResults.length > 0 ? (
          viewMode === "map" ? (
            <PriceFairnessMap
              items={visibleResults}
              guests={activeGuests}
              spatialSavingTip={data?.spatialSavingTip || null}
              onJumpToHub={(slug) => triggerFilterUpdate({ hubSlug: slug })}
              onSelectProperty={(it) => setSelectedItem(it)}
            />
          ) : (
            <div className="space-y-6">
              <div
                className={cn(
                  "grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 transition-opacity duration-200",
                  loading ? "opacity-55" : "opacity-100"
                )}
              >
                {displayedResults.map((item) => (
                  <PropertyCard
                    key={item.cluster.clusterId}
                    item={item}
                    isFavorite={favorites.includes(item.cluster.clusterId)}
                    onToggleFavorite={toggleFavorite}
                    onSelect={(it) => setSelectedItem(it)}
                  />
                ))}
              </div>

              {remainingCount > 0 && (
                <div className="flex flex-col items-center justify-center gap-3 pt-2">
                  <p className="tabular-nums text-xs font-semibold text-torob-muted dark:text-slate-400">
                    نمایش {toPersianDigits(displayedResults.length)} از {toPersianDigits(visibleResults.length)} اقامتگاه
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + 24)}
                      className="rounded-full bg-torob-ink px-6 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-torob-red active:scale-95 dark:bg-white dark:text-slate-950 dark:hover:bg-torob-red dark:hover:text-white"
                    >
                      نمایش {toPersianDigits(Math.min(24, remainingCount))} مورد بعدی
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibleCount(visibleResults.length)}
                      className="rounded-full border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-torob-ink transition-colors hover:border-torob-ink hover:bg-slate-50 active:scale-95 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-200 dark:hover:border-slate-500"
                    >
                      نمایش همه ({toPersianDigits(visibleResults.length)})
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        ) : (
          <div className="rounded-3xl border border-slate-200/80 bg-white px-6 py-16 text-center dark:border-slate-800 dark:bg-[#131924]">
            <h2 className="text-base font-extrabold text-torob-ink dark:text-white">
              {showFavoritesOnly ? "هنوز ویلایی نشان نکرده‌اید" : "اقامتگاهی با این فیلترها پیدا نشد"}
            </h2>
            <p className="mt-1.5 text-xs text-torob-muted dark:text-slate-400">
              {showFavoritesOnly
                ? "روی آیکون قلب بالای هر ویلا بزنید تا اینجا ذخیره شود."
                : "فیلترها را ساده‌تر کنید تا گزینه‌های بیشتری ببینید."}
            </p>
            <button
              type="button"
              onClick={() => (showFavoritesOnly ? setShowFavoritesOnly(false) : resetAllFilters())}
              className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-torob-ink px-5 py-2.5 text-xs font-bold text-white hover:bg-torob-red transition-colors dark:bg-white dark:text-slate-950 dark:hover:bg-torob-red dark:hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {showFavoritesOnly ? "بازگشت به همه ویلاها" : "پاک کردن فیلترها"}
            </button>
          </div>
        )}
      </main>

      <footer className="mt-16 border-t border-slate-200/80 bg-white py-6 text-xs text-torob-muted transition-colors dark:border-slate-800/80 dark:bg-[#0f1520] dark:text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
          <div>
            <strong className="text-torob-ink dark:text-white">تُرُبِ ویلا</strong> • مقایسه شفاف اقامتگاه‌های ایران
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500">
            داده‌های واقعی از جاباما، شب و جاجیگا
          </div>
        </div>
      </footer>

      {/* Clean Compact Filters Modal */}
      {filtersOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="فیلترها و مرتب‌سازی"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="absolute inset-0" onClick={() => setFiltersOpen(false)} />
          <div className="animate-modal-in relative z-10 w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xl space-y-5 dark:border-slate-800 dark:bg-[#131924]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h2 className="text-sm font-extrabold text-torob-ink dark:text-white">
                فیلترها و مرتب‌سازی
              </h2>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                aria-label="بستن"
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-torob-ink dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Sort Priority */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-torob-ink dark:text-slate-200">مرتب‌سازی بر اساس</div>
              <div className="grid grid-cols-2 gap-2">
                {RANK_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => triggerFilterUpdate({ rankMode: m.id })}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-xs font-bold transition-colors",
                      activeRankMode === m.id
                        ? "border-torob-ink bg-torob-ink text-white dark:border-white dark:bg-white dark:text-slate-950"
                        : "border-slate-200 bg-white text-torob-ink hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800"
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Platform */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-torob-ink dark:text-slate-200">سایت ارائه‌دهنده</div>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { id: "all", label: "همه" },
                    { id: "jabama", label: "جاباما" },
                    { id: "shab", label: "شب" },
                    { id: "jajiga", label: "جاجیگا" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => triggerFilterUpdate({ platform: p.id })}
                    className={cn(
                      "rounded-xl border px-2.5 py-2 text-xs font-bold transition-colors",
                      platformFilter === p.id
                        ? "border-torob-red bg-rose-50 text-torob-red dark:border-rose-500/70 dark:bg-rose-950/50 dark:text-rose-300"
                        : "border-slate-200 bg-white text-torob-ink hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800"
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Instant Only */}
            <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-slate-200 p-3.5 text-xs dark:border-slate-700 dark:bg-slate-800/40">
              <div className="flex items-center gap-2 font-bold text-torob-ink dark:text-slate-100">
                <Zap className="h-4 w-4 text-torob-emerald dark:text-emerald-400" />
                <span>فقط اقامتگاه‌های با رزرو آنی و قطعی</span>
              </div>
              <input
                id="instant-only-modal-toggle"
                name="instantOnly"
                type="checkbox"
                checked={instantOnly}
                onChange={(e) => triggerFilterUpdate({ instant: e.target.checked })}
                className="h-4 w-4 accent-torob-emerald"
              />
            </label>

            <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  triggerFilterUpdate({ platform: "all", instant: false, rankMode: "balanced" });
                }}
                className="text-xs font-bold text-torob-muted hover:text-torob-ink dark:text-slate-400 dark:hover:text-white"
              >
                بازنشانی
              </button>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="rounded-full bg-torob-ink px-5 py-2 text-xs font-bold text-white hover:bg-torob-red transition-colors dark:bg-white dark:text-slate-950 dark:hover:bg-torob-red dark:hover:text-white"
              >
                مشاهده نتایج ({toPersianDigits(visibleResults.length)})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drawers & Feature Modals */}
      <PropertyDetailDrawer
        item={selectedItem}
        guests={activeGuests}
        dayType={activeDayType}
        dateRange={activeDateRange}
        onSwitchToWeekday={shiftToWeekdayDates}
        onClose={() => setSelectedItem(null)}
      />

      <TopCompareModal
        open={compareOpen}
        items={data?.results || []}
        insightFa={data?.topComparisonInsightFa || ""}
        onClose={() => setCompareOpen(false)}
      />

      <GroupShareModal
        open={groupShareOpen}
        items={groupShareItems}
        initialGuests={activeGuests}
        dayType={activeDayType}
        dateRange={activeDateRange}
        onClose={() => setGroupShareOpen(false)}
      />

      <UrlAuditorModal
        open={auditorOpen}
        defaultGuests={activeGuests}
        defaultDayType={activeDayType}
        result={auditResult}
        onResultChange={setAuditResult}
        onClose={() => setAuditorOpen(false)}
      />
    </div>
  );
}
