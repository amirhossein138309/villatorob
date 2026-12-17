import { NextResponse } from "next/server";
import { auditListingUrl } from "@/lib/urlAuditor";
import type { DayType } from "@/lib/types";

interface AuditRequestBody {
  url?: string;
  guests?: number;
  dayType?: DayType;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as AuditRequestBody;
    const url = (body.url || "").trim();
    if (!url) {
      return NextResponse.json({ error: "لطفاً لینک اقامتگاه را وارد کنید." }, { status: 400 });
    }
    const guests = typeof body.guests === "number" && body.guests >= 1 && body.guests <= 25 ? Math.round(body.guests) : 6;
    const dayType: DayType =
      body.dayType === "weekday" || body.dayType === "weekend" || body.dayType === "holiday"
        ? body.dayType
        : "weekend";

    const result = await auditListingUrl(url, guests, dayType);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "خطا در راستی‌آزمایی لینک";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
