import { NextResponse } from "next/server";
import { getEvalReport, getIndexedDataset } from "@/lib/dataStore";
import { evaluateCrossPlatformPair } from "@/lib/dedup";

export async function GET() {
  try {
    const dataset = getIndexedDataset();
    const evalReport = getEvalReport();

    // Compute top closest real cross-platform pairs so reviewers can inspect entity resolution live
    const offers = dataset.clusters.flatMap((c) => c.offers);
    const inspectedPairs: {
      aTitle: string;
      aPlatform: string;
      bTitle: string;
      bPlatform: string;
      hub: string;
      confidence: number;
      isMatch: boolean;
      geoDistanceMeters: number | null;
      titleSimilarity: number;
      reasons: string[];
      priceA: number;
      priceB: number;
    }[] = [];

    for (let i = 0; i < offers.length; i++) {
      for (let j = i + 1; j < offers.length; j++) {
        const a = offers[i];
        const b = offers[j];
        if (a.platform === b.platform || a.hubSlug !== b.hubSlug) continue;
        const ev = evaluateCrossPlatformPair(a, b);
        if (ev.audit.confidence >= 0.56) {
          inspectedPairs.push({
            aTitle: a.title,
            aPlatform: a.platformNameFa,
            bTitle: b.title,
            bPlatform: b.platformNameFa,
            hub: a.hubFa,
            confidence: ev.audit.confidence,
            isMatch: ev.isMatch,
            geoDistanceMeters: ev.audit.geoDistanceMeters,
            titleSimilarity: ev.audit.titleSimilarity,
            reasons: ev.audit.reasons,
            priceA: a.pricing.weekdayToman,
            priceB: b.pricing.weekdayToman,
          });
        }
      }
    }

    inspectedPairs.sort((x, y) => y.confidence - x.confidence);

    return NextResponse.json({
      telemetry: dataset.telemetry,
      evalReport,
      engineInfo: {
        nameFa: "موتور هوشمند فارسی کم‌تاخیر",
        mode: "پردازش مستقل بدون وابستگی خارجی • قابل تکرار و ضد توهم",
      },
      dedupAuditSamples: inspectedPairs.slice(0, 8),
    });
  } catch (err) {
    console.error("Telemetry API error:", err);
    return NextResponse.json({ error: "Failed to load telemetry" }, { status: 500 });
  }
}
