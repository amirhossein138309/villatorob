import { NextResponse } from "next/server";
import { getIndexedDataset } from "@/lib/dataStore";
import { buildIntentExplanationFa, parsePersianIntentLocal } from "@/lib/intent";
import { analyzeDateRange } from "@/lib/jalali";
import { HUBS, PLATFORM_META } from "@/lib/persian";
import { rankProperties } from "@/lib/ranker";
import type { DayType, PlatformId, RankMode, SearchResponsePayload, TripNights } from "@/lib/types";

interface SearchRequestBody {
  query?: string;
  guests?: number;
  dayType?: DayType;
  nights?: TripNights;
  checkIn?: string;
  checkOut?: string;
  isPeakHoliday?: boolean;
  hubSlug?: string;
  maxBudgetToman?: number | null;
  rankMode?: RankMode;
  platform?: PlatformId | "all";
  instantOnly?: boolean;
}

export async function POST(request: Request) {
  const t0 = performance.now();
  try {
    const body = (await request.json().catch(() => ({}))) as SearchRequestBody;
    const rawQuery = (body.query || "").trim();

    const dataset = getIndexedDataset();
    const intent = parsePersianIntentLocal(rawQuery);

    // Apply explicit UI filter overrides if provided by user controls
    if (typeof body.guests === "number" && body.guests >= 1 && body.guests <= 25) {
      intent.guests = Math.round(body.guests);
      intent.guestsExplicit = true;
    }
    if (body.checkIn && body.checkOut && /^\d{4}-\d{2}-\d{2}$/.test(body.checkIn) && /^\d{4}-\d{2}-\d{2}$/.test(body.checkOut)) {
      const mix = analyzeDateRange(body.checkIn, body.checkOut, Boolean(body.isPeakHoliday));
      intent.dateRange = mix;
      intent.nights = mix.nights;
      intent.dayType = mix.dominantDayType;
    } else {
      if (body.dayType === "weekday" || body.dayType === "weekend" || body.dayType === "holiday") {
        intent.dayType = body.dayType;
      }
      if (typeof body.nights === "number" && body.nights >= 1 && body.nights <= 14) {
        intent.nights = Math.round(body.nights);
      }
    }
    if (body.hubSlug === "all") {
      intent.hubSlugs = [];
      intent.hubLabelsFa = [];
      intent.subAreaKeywords = [];
    } else if (body.hubSlug) {
      const hub = HUBS.find((h) => h.slug === body.hubSlug);
      if (hub) {
        intent.hubSlugs = [hub.slug];
        intent.hubLabelsFa = [hub.labelFa];
        intent.subAreaKeywords = [];
      }
    }
    if (body.maxBudgetToman !== undefined) {
      intent.maxBudgetToman = body.maxBudgetToman;
    }
    intent.explanationFa = buildIntentExplanationFa(intent);

    const rankMode: RankMode = body.rankMode || intent.suggestedRankMode || "balanced";

    const ranked = rankProperties({
      clusters: dataset.clusters,
      intent,
      rankMode,
      platformFilter: body.platform || "all",
      instantOnly: Boolean(body.instantOnly),
    });

    // Compute facets + cover thumbnail for visual destination cards (with regional fallback)
    const hubCounts = new Map<string, number>();
    const hubCover = new Map<string, string>();
    const regionCover = new Map<string, string>();
    const platformCounts = new Map<PlatformId, number>();
    for (const cl of dataset.clusters) {
      hubCounts.set(cl.hubSlug, (hubCounts.get(cl.hubSlug) || 0) + 1);
      if (cl.images[0]) {
        if (!hubCover.has(cl.hubSlug)) {
          hubCover.set(cl.hubSlug, cl.images[0]);
        }
        const hubDef = HUBS.find((h) => h.slug === cl.hubSlug);
        if (hubDef && !regionCover.has(hubDef.region)) {
          regionCover.set(hubDef.region, cl.images[0]);
        }
      }
      for (const o of cl.offers) {
        platformCounts.set(o.platform, (platformCounts.get(o.platform) || 0) + 1);
      }
    }

    const payload: SearchResponsePayload = {
      intent,
      rankMode,
      totalCandidates: ranked.totalCandidates,
      matchedCount: ranked.results.length,
      latencyMs: Math.max(1, Math.round(performance.now() - t0)),
      aiSummaryFa: ranked.aiSummaryFa,
      topComparisonInsightFa: ranked.topComparisonInsightFa,
      avgWeekdaySavingsPercent: ranked.avgWeekdaySavingsPercent,
      spatialSavingTip: ranked.spatialSavingTip,
      counterfactuals: ranked.counterfactuals,
      strictInBudgetCount: ranked.strictInBudgetCount,
      strictMatchCount: ranked.strictMatchCount,
      relaxedConstraintsFa: ranked.relaxedConstraintsFa,
      results: ranked.results.slice(0, 24),
      facets: {
        hubs: HUBS.map((h) => ({
          slug: h.slug,
          label: h.labelFa,
          count: hubCounts.get(h.slug) || 0,
          coverImage: hubCover.get(h.slug) || regionCover.get(h.region) || "",
        })).filter((h) => h.count > 0),
        platforms: (["jabama", "shab", "jajiga"] as PlatformId[]).map((id) => ({
          id,
          label: PLATFORM_META[id].nameFa,
          count: platformCounts.get(id) || 0,
        })),
      },
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error("Search API error:", err);
    return NextResponse.json(
      { error: "خطا در پردازش جست‌وجو" },
      { status: 500 }
    );
  }
}
