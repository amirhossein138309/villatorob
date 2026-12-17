"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingDown,
  Users,
  X,
} from "lucide-react";
import {
  DAY_TYPE_LABELS,
  formatShortToman,
  formatToman,
  PLATFORM_META,
  toPersianDigits,
} from "@/lib/persian";
import type { DayType } from "@/lib/types";
import type { LiveAuditResult } from "@/lib/urlAuditor";

const SAMPLE_LINKS = [
  {
    label: "نمونه جاباما (کردان)",
    url: "https://www.jabama.com/stay/villa-692250",
  },
  {
    label: "نمونه جاجیگا (کردان)",
    url: "https://www.jajiga.com/room/3310873",
  },
  {
    label: "نمونه جاباما (رامسر)",
    url: "https://www.jabama.com/stay/villa-830823",
  },
];

interface UrlAuditorPanelProps {
  defaultGuests: number;
  defaultDayType: DayType;
  result: LiveAuditResult | null;
  onResultChange: (res: LiveAuditResult | null) => void;
}

export function UrlAuditorPanel({
  defaultGuests,
  defaultDayType,
  result,
  onResultChange,
}: UrlAuditorPanelProps) {
  const [url, setUrl] = useState("");
  const [guests, setGuests] = useState(defaultGuests);
  const [dayType, setDayType] = useState<DayType>(defaultDayType);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runAudit = async (targetUrl: string, g = guests, dt = dayType) => {
    const clean = targetUrl.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/audit-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: clean, guests: g, dayType: dt }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "خطا در بررسی لینک");
        onResultChange(null);
      } else {
        onResultChange(json as LiveAuditResult);
      }
    } catch {
      setError("خطا در ارتباط با سرور. لطفاً دوباره امتحان کنید.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runAudit(url);
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex flex-col gap-2 rounded-[24px] border border-emerald-200/90 bg-white p-2 shadow-sm focus-within:border-emerald-500 sm:flex-row sm:items-center dark:border-emerald-800/60 dark:bg-[#131924]">
          <div className="flex flex-1 items-center gap-3 px-3">
            <Link2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <input
              id="audit-url-input"
              name="auditUrl"
              type="url"
              dir="ltr"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.jabama.com/stay/villa-...  or  https://www.jajiga.com/room/..."
              className="w-full bg-transparent py-2.5 text-left font-mono text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !url.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-[20px] bg-gradient-to-l from-emerald-600 to-teal-600 px-6 py-3 text-sm font-extrabold text-white shadow-md shadow-emerald-600/20 transition-all hover:brightness-105 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            <span>راستی‌آزمایی زنده</span>
          </button>
        </div>

        {/* Inline Guests + DayType + One-click sample links */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
          <div className="inline-flex items-center gap-1 rounded-full bg-white/90 p-1 ring-1 ring-slate-200/80 dark:bg-[#131924] dark:ring-slate-800">
            <Calendar className="ms-1.5 me-0.5 h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            {(["weekday", "weekend", "holiday"] as DayType[]).map((dt) => (
              <button
                key={dt}
                type="button"
                onClick={() => {
                  setDayType(dt);
                  if (url.trim() && result) runAudit(url, guests, dt);
                }}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-all ${
                  dayType === dt
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                {dt === "weekday" ? "وسط هفته" : dt === "weekend" ? "آخر هفته" : "تعطیلات"}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 ring-1 ring-slate-200/80 dark:bg-[#131924] dark:ring-slate-800">
            <Users className="h-3.5 w-3.5 text-slate-400" />
            <button
              type="button"
              onClick={() => {
                const next = Math.max(1, guests - 1);
                setGuests(next);
                if (url.trim() && result) runAudit(url, next, dayType);
              }}
              className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 font-bold hover:bg-emerald-50 dark:bg-slate-800 dark:text-slate-100"
            >
              −
            </button>
            <span className="font-extrabold text-slate-900 dark:text-white">{toPersianDigits(guests)} نفر</span>
            <button
              type="button"
              onClick={() => {
                const next = Math.min(20, guests + 1);
                setGuests(next);
                if (url.trim() && result) runAudit(url, next, dayType);
              }}
              className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 font-bold hover:bg-emerald-50 dark:bg-slate-800 dark:text-slate-100"
            >
              +
            </button>
          </div>

          <span className="text-[11px] text-slate-400 ms-1">یا تست سریع با لینک واقعی:</span>
          {SAMPLE_LINKS.map((s) => (
            <button
              key={s.url}
              type="button"
              onClick={() => {
                setUrl(s.url);
                runAudit(s.url);
              }}
              className="rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200/80 hover:ring-emerald-300 hover:text-emerald-700 transition-colors dark:bg-[#131924] dark:text-slate-200 dark:ring-slate-700 dark:hover:ring-emerald-500/60 dark:hover:text-emerald-400"
            >
              {s.label}
            </button>
          ))}
        </div>
      </form>

      {error && (
        <div className="mx-auto max-w-2xl rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
          {error}
        </div>
      )}

      {/* Live Audit Report Card */}
      {result && <AuditReportView result={result} onClear={() => onResultChange(null)} />}
    </div>
  );
}

function AuditReportView({
  result,
  onClear,
}: {
  result: LiveAuditResult;
  onClear: () => void;
}) {
  const { offer, truePrice } = result;
  const plat = PLATFORM_META[offer.platform];

  const stampStyles =
    result.verdictLevel === "great"
      ? {
          bg: "bg-emerald-50 border-emerald-200",
          badge: "bg-emerald-600 text-white",
          icon: <ShieldCheck className="h-5 w-5 text-emerald-600" />,
        }
      : result.verdictLevel === "overpriced"
        ? {
            bg: "bg-rose-50 border-rose-200",
            badge: "bg-torob-red text-white",
            icon: <ShieldAlert className="h-5 w-5 text-torob-red" />,
          }
        : {
            bg: "bg-amber-50 border-amber-200",
            badge: "bg-amber-600 text-white",
            icon: <AlertTriangle className="h-5 w-5 text-amber-600" />,
          };

  return (
    <div className="animate-fade-up mx-auto mt-4 max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white text-start shadow-lg dark:border-slate-800 dark:bg-[#131924] dark:text-slate-100">
      {/* Top Verdict Banner */}
      <div className={`flex flex-wrap items-start justify-between gap-3 border-b p-4 sm:p-5 ${stampStyles.bg}`}>
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-2xl bg-white p-2.5 shadow-xs">{stampStyles.icon}</div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${stampStyles.badge}`}>
                {result.liveFetched ? "دریافت زنده از سایت مبدا ✓" : "بازیابی از ایندکس"}
              </span>
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                style={{ backgroundColor: plat.bg, color: plat.color }}
              >
                {plat.nameFa}
              </span>
              <span className="font-mono text-[11px] text-slate-500" dir="ltr">
                {result.fetchLatencyMs}ms
              </span>
            </div>
            <h3 className="mt-1.5 text-base font-extrabold text-slate-900">{result.verdictTitleFa}</h3>
            <p className="mt-0.5 text-xs leading-6 text-slate-700">{result.verdictSummaryFa}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClear}
          aria-label="بستن گزارش راستی‌آزمایی"
          className="rounded-full bg-white/80 p-1.5 text-slate-500 hover:bg-white hover:text-slate-900"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Main Audited Property Overview */}
      <div className="grid gap-5 p-5 lg:grid-cols-12">
        {/* Left: Photo + Title + Watchouts */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex gap-3">
            {offer.images[0] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={offer.images[0]}
                alt={offer.title}
                className="h-24 w-28 shrink-0 rounded-2xl object-cover border border-slate-200"
              />
            )}
            <div className="min-w-0">
              <h4 className="text-sm font-extrabold text-slate-900 line-clamp-2">{offer.title}</h4>
              <p className="mt-1 text-xs text-slate-500">
                {offer.cityFa} • {toPersianDigits(offer.bedrooms)} خواب • ظرفیت پایه{" "}
                {toPersianDigits(offer.baseGuests)} تا {toPersianDigits(offer.maxGuests)} نفر
              </p>
              <div className="mt-1.5 flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {toPersianDigits(offer.rating)} ({toPersianDigits(offer.reviewCount)} نظر)
                </span>
                <a
                  href={result.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 font-bold text-torob-red hover:underline"
                >
                  لینک اصلی <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>

          {/* Watch-outs & Pros */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-2 text-xs">
            <div className="font-extrabold text-slate-800">کشفیات خودکار از متن و تعرفه‌ها:</div>
            {offer.watchOuts.length > 0 ? (
              offer.watchOuts.slice(0, 3).map((w) => (
                <div key={w.code} className="flex items-start gap-1.5 text-amber-900">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 text-amber-600 shrink-0" />
                  <span>
                    <strong>{w.label}:</strong> {w.detail}
                  </span>
                </div>
              ))
            ) : (
              <div className="flex items-center gap-1.5 text-emerald-700 font-semibold">
                <CheckCircle2 className="h-4 w-4" />
                هشدار جدی در متن این آگهی پیدا نشد.
              </div>
            )}
          </div>
        </div>

        {/* Right: Price Anatomy + Date-Shift + Per-Person Split */}
        <div className="lg:col-span-7 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-2 text-xs">
            <div className="text-slate-500 font-semibold">
              قیمت واقعی ({toPersianDigits(result.guests)} نفر • {DAY_TYPE_LABELS[result.dayType]})
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-extrabold text-torob-red">
                {formatToman(truePrice.trueTotalToman)}
              </span>
              <span className="text-slate-400 line-through">
                {formatShortToman(truePrice.advertisedMinPriceToman)}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2 ring-1 ring-slate-200/70">
              <span className="text-slate-600 font-semibold">دُنگ هر نفر:</span>
              <span className="font-extrabold text-slate-900">
                {formatToman(result.perPersonToman)}
              </span>
            </div>
            <div className="flex justify-between text-[11px] text-slate-500 pt-1">
              <span>میانه بازار {offer.hubFa}:</span>
              <strong className="text-slate-800">{formatShortToman(result.cityMedianToman)}</strong>
            </div>
            <div className="flex justify-between text-[11px] text-slate-500">
              <span>اختلاف با قیمت کارت:</span>
              <strong className={truePrice.baitGapPercent >= 40 ? "text-rose-600" : "text-slate-800"}>
                +{toPersianDigits(truePrice.baitGapPercent)}٪
              </strong>
            </div>
          </div>

          {/* Date-Shift Savings Box */}
          <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 flex flex-col justify-between text-xs">
            <div>
              <div className="flex items-center gap-1.5 font-extrabold text-emerald-900">
                <TrendingDown className="h-4 w-4 text-emerald-600" />
                هوش صرفه‌جویی جابه‌جایی روز
              </div>
              {result.weekdayShiftSavingsToman > 100_000 ? (
                <p className="mt-2 leading-6 text-emerald-950">
                  اگر همین ویلا را <strong>وسط هفته</strong> رزرو کنید،{" "}
                  <strong className="text-emerald-700">
                    {formatToman(result.weekdayShiftSavingsToman)} ({toPersianDigits(result.weekdayShiftSavingsPercent)}٪)
                  </strong>{" "}
                  ذخیره می‌کنید!
                </p>
              ) : (
                <p className="mt-2 leading-6 text-emerald-900">
                  در حال حاضر بهترین بازه قیمتی (وسط هفته) این اقامتگاه را بررسی می‌کنید.
                </p>
              )}
            </div>
            <div className="mt-3 rounded-xl bg-white/90 px-3 py-2 text-[11px] text-slate-700 ring-1 ring-emerald-200/60">
              دُنگ هر نفر در وسط هفته:{" "}
              <strong className="text-emerald-700">{formatToman(result.weekdayPerPersonToman)}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Smarter Alternatives Strip */}
      {result.alternatives.length > 0 && (
        <div className="border-t border-slate-200 bg-slate-50/70 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
              <ArrowLeftRight className="h-4 w-4 text-torob-red" />
              ۳ جایگزین هوشمندانه‌تر در {offer.hubFa} (مقایسه با پلتفرم‌های رقیب)
            </h4>
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-bold">
              <Sparkles className="h-3.5 w-3.5" />
              پیشنهاد تربِ ویلا
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {result.alternatives.map((alt) => {
              const pMeta = PLATFORM_META[alt.platform];
              return (
                <a
                  key={alt.clusterId}
                  href={alt.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3.5 transition-all hover:border-torob-red/40 hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-extrabold"
                        style={{ backgroundColor: pMeta.bg, color: pMeta.color }}
                      >
                        {pMeta.nameFa}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-700">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {toPersianDigits(alt.rating)}
                      </span>
                    </div>
                    <p className="mt-2 text-xs font-extrabold text-slate-900 line-clamp-1 group-hover:text-torob-red">
                      {alt.title}
                    </p>
                    <p className="mt-1 text-[11px] text-emerald-700 font-semibold">{alt.reasonFa}</p>
                  </div>

                  <div className="mt-3 flex items-baseline justify-between border-t border-slate-100 pt-2">
                    <div>
                      <div className="text-xs font-extrabold text-slate-900">
                        {formatToman(alt.trueTotalToman)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        دُنگ نفری: {formatShortToman(alt.perPersonToman)}
                      </div>
                    </div>
                    {alt.savingsToman > 100_000 && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                        {formatShortToman(alt.savingsToman)} کمتر
                      </span>
                    )}
                  </div>
                </a>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
