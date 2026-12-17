import { toPersianDigits } from "./persian";
import type { CustomNightMix, DayType } from "./types";

const PERSIAN_WEEKDAYS_SHORT = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
const PERSIAN_WEEKDAYS_FULL = [
  "یک‌شنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنج‌شنبه",
  "جمعه",
  "شنبه",
];

// JS getDay(): 0=Sun..6=Sat -> Iranian week index: Sat=0, Sun=1, ..., Fri=6
export function getIranWeekdayIndex(date: Date): number {
  return (date.getDay() + 1) % 7;
}

export function getPersianWeekdayLabels(): string[] {
  return PERSIAN_WEEKDAYS_SHORT;
}

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function addDaysIso(iso: string, days: number): string {
  const dt = parseIsoDate(iso);
  dt.setDate(dt.getDate() + days);
  return toIsoDate(dt);
}

export function diffDaysIso(startIso: string, endIso: string): number {
  const a = parseIsoDate(startIso).getTime();
  const b = parseIsoDate(endIso).getTime();
  return Math.round((b - a) / 86_400_000);
}

export interface JalaliParts {
  year: number;
  month: number;
  day: number;
  monthNameFa: string;
  weekdayFa: string;
  dayFa: string;
  shortLabelFa: string; // e.g. "۲۷ آذر"
  fullLabelFa: string; // e.g. "پنج‌شنبه ۲۷ آذر"
}

const jalaliPartsFmt = new Intl.DateTimeFormat("en-US-u-ca-persian", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

const jalaliMonthNameFmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  month: "long",
});

export function getJalaliParts(date: Date): JalaliParts {
  const parts = jalaliPartsFmt.formatToParts(date);
  const year = Number(parts.find((p) => p.type === "year")?.value || 1405);
  const month = Number(parts.find((p) => p.type === "month")?.value || 1);
  const day = Number(parts.find((p) => p.type === "day")?.value || 1);
  const monthNameFa = jalaliMonthNameFmt.format(date);
  const weekdayFa = PERSIAN_WEEKDAYS_FULL[date.getDay()];
  const dayFa = toPersianDigits(day);

  return {
    year,
    month,
    day,
    monthNameFa,
    weekdayFa,
    dayFa,
    shortLabelFa: `${dayFa} ${monthNameFa}`,
    fullLabelFa: `${weekdayFa} ${dayFa} ${monthNameFa}`,
  };
}

/**
 * In Iranian villa rentals, Thursday night (staying Thu->Fri) and Friday night (Fri->Sat)
 * carry weekend rates; Saturday through Wednesday nights are weekday rates.
 */
export function isIranWeekendNight(date: Date): boolean {
  const dow = date.getDay();
  return dow === 4 || dow === 5; // Thursday or Friday night
}

export function analyzeDateRange(
  checkInIso: string,
  checkOutIso: string,
  isPeakHoliday = false
): CustomNightMix {
  let start = checkInIso;
  let end = checkOutIso;
  let nights = diffDaysIso(start, end);
  if (nights < 1) {
    end = addDaysIso(start, 1);
    nights = 1;
  }
  if (nights > 14) {
    end = addDaysIso(start, 14);
    nights = 14;
  }

  let weekdayNights = 0;
  let weekendNights = 0;
  let holidayNights = 0;

  for (let i = 0; i < nights; i++) {
    const nightDate = parseIsoDate(addDaysIso(start, i));
    if (isPeakHoliday) {
      holidayNights++;
    } else if (isIranWeekendNight(nightDate)) {
      weekendNights++;
    } else {
      weekdayNights++;
    }
  }

  const startParts = getJalaliParts(parseIsoDate(start));
  const endParts = getJalaliParts(parseIsoDate(end));

  const shortRangeFa =
    startParts.month === endParts.month
      ? `${startParts.dayFa} تا ${endParts.dayFa} ${endParts.monthNameFa}`
      : `${startParts.shortLabelFa} تا ${endParts.shortLabelFa}`;

  const rangeLabelFa = `${startParts.weekdayFa} ${startParts.dayFa} تا ${endParts.weekdayFa} ${endParts.shortLabelFa}`;

  const breakdownParts: string[] = [];
  if (weekdayNights > 0) breakdownParts.push(`${toPersianDigits(weekdayNights)} شب وسط هفته`);
  if (weekendNights > 0) breakdownParts.push(`${toPersianDigits(weekendNights)} شب آخر هفته`);
  if (holidayNights > 0) breakdownParts.push(`${toPersianDigits(holidayNights)} شب تعطیلات پیک`);

  const dominantDayType: DayType =
    holidayNights > 0 ? "holiday" : weekendNights > 0 ? "weekend" : "weekday";

  return {
    checkIn: start,
    checkOut: end,
    nights,
    weekdayNights,
    weekendNights,
    holidayNights,
    isPeakHoliday,
    rangeLabelFa,
    shortRangeFa,
    breakdownFa: breakdownParts.join(" + "),
    dominantDayType,
  };
}

export function getPresetDateRange(
  preset: "upcoming_weekend" | "budget_weekday" | "three_night_mix" | "holiday_trip",
  baseDate = new Date()
): CustomNightMix {
  const today = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 12, 0, 0);
  const dow = today.getDay(); // 0=Sun..4=Thu, 5=Fri, 6=Sat

  if (preset === "upcoming_weekend") {
    // Next Thursday -> Friday (1 night) or Thu -> Sat (2 nights); let's default to Thu -> Fri (1 night) or Thu -> Sat (2 nights)
    const daysToThu = (4 - dow + 7) % 7;
    const thu = new Date(today);
    thu.setDate(today.getDate() + daysToThu);
    const checkIn = toIsoDate(thu);
    const checkOut = addDaysIso(checkIn, 2); // Thu + Fri (2 weekend nights)
    return analyzeDateRange(checkIn, checkOut, false);
  }

  if (preset === "budget_weekday") {
    // Next Monday -> Wednesday (2 economical weekday nights)
    const daysToMon = (1 - dow + 7) % 7 || 7;
    const mon = new Date(today);
    mon.setDate(today.getDate() + daysToMon);
    const checkIn = toIsoDate(mon);
    const checkOut = addDaysIso(checkIn, 2);
    return analyzeDateRange(checkIn, checkOut, false);
  }

  if (preset === "three_night_mix") {
    // Next Wednesday -> Saturday (1 weekday + 2 weekend = 3 nights!)
    const daysToWed = (3 - dow + 7) % 7;
    const wed = new Date(today);
    wed.setDate(today.getDate() + daysToWed);
    const checkIn = toIsoDate(wed);
    const checkOut = addDaysIso(checkIn, 3);
    return analyzeDateRange(checkIn, checkOut, false);
  }

  // holiday_trip: upcoming Thu -> Sat marked as peak holiday
  const daysToThu = (4 - dow + 7) % 7;
  const thu = new Date(today);
  thu.setDate(today.getDate() + daysToThu);
  const checkIn = toIsoDate(thu);
  const checkOut = addDaysIso(checkIn, 2);
  return analyzeDateRange(checkIn, checkOut, true);
}

export interface JalaliCalendarCell {
  iso: string;
  jalaliDay: number;
  dayFa: string;
  isWeekend: boolean;
  isPast: boolean;
  isToday: boolean;
}

export interface JalaliMonthGrid {
  titleFa: string; // e.g. "آذر ۱۴۰۵"
  leadingEmptySlots: number;
  days: JalaliCalendarCell[];
}

/**
 * Generates an accurate Jalali month grid offset by `monthOffset` months from today
 * without any external Jalali calendar library.
 */
export function buildJalaliMonthGrid(monthOffset: number, baseDate = new Date()): JalaliMonthGrid {
  const today = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 12, 0, 0);
  const todayIso = toIsoDate(today);

  // Find day 1 of current Jalali month
  const cur = new Date(today);
  const curParts = getJalaliParts(cur);
  cur.setDate(cur.getDate() - (curParts.day - 1));

  // Step forward or backward by whole Jalali months cleanly
  let targetMonthStart = new Date(cur);
  if (monthOffset > 0) {
    for (let step = 0; step < monthOffset; step++) {
      const m = getJalaliParts(targetMonthStart).month;
      while (getJalaliParts(targetMonthStart).month === m) {
        targetMonthStart.setDate(targetMonthStart.getDate() + 1);
      }
    }
  } else if (monthOffset < 0) {
    for (let step = 0; step < Math.abs(monthOffset); step++) {
      targetMonthStart.setDate(targetMonthStart.getDate() - 1);
      const p = getJalaliParts(targetMonthStart);
      targetMonthStart.setDate(targetMonthStart.getDate() - (p.day - 1));
    }
  }

  const startParts = getJalaliParts(targetMonthStart);
  const leadingEmptySlots = getIranWeekdayIndex(targetMonthStart);
  const days: JalaliCalendarCell[] = [];

  const cursor = new Date(targetMonthStart);
  while (getJalaliParts(cursor).month === startParts.month) {
    const p = getJalaliParts(cursor);
    const iso = toIsoDate(cursor);
    days.push({
      iso,
      jalaliDay: p.day,
      dayFa: p.dayFa,
      isWeekend: isIranWeekendNight(cursor),
      isPast: iso < todayIso,
      isToday: iso === todayIso,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return {
    titleFa: `${startParts.monthNameFa} ${toPersianDigits(startParts.year)}`,
    leadingEmptySlots,
    days,
  };
}
