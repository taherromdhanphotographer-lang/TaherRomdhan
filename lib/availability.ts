/**
 * Booking calendar rules, shared by the booking dialog (to draw the calendar) and the reservation
 * API (to re-check a request before accepting it).
 *
 * Dates are plain "YYYY-MM-DD" strings and all calendar maths is done in UTC, so a date never
 * shifts with the visitor's or the server's time zone.
 *
 * A visitor only chooses the day: the studio agrees the exact time with them afterwards, so a new
 * reservation has no time of its own (its `timeSlot` is ""). Reservations made while visitors still
 * chose hours hold a time written "09:00-12:00" (24-hour clock, the end hour not included), and a
 * few older ones the name of a quick pick ("morning"): `describeTime` and `resolveTime` still read
 * both.
 *
 * A visitor can ask for several days in one reservation, and every day takes up to `DAY_CAPACITY`
 * (two) reservations. A day that holds one reads "1/2" and can still be booked; at "2/2" it is full.
 * How many reservations hold each day comes from the studio's data (`countBookedDays` in
 * lib/dashboard.ts); the booking calendar gets those counts from /api/availability, and the
 * reservation API re-checks them, inside the same write that saves the reservation, before it
 * accepts a request.
 */

import { INTL_LOCALE, type Locale } from "./i18n/config";

/** How many confirmed reservations one day can take. A day that has this many is full. */
export const DAY_CAPACITY = 2;
/** The most days one reservation can ask for. */
export const MAX_BOOKING_DAYS = 14;

/** The hours of a day, which bound the times older reservations can hold (see `parseTimeValue`). */
const OPEN_HOUR = 0;
const CLOSE_HOUR = 24;

/**
 * The names older reservations were saved under (before visitors chose their own hours), so the
 * dashboard can still show them: see `describeTime`. The booking dialog no longer offers them.
 */
export const SLOTS = [
  { id: "morning", label: "Morning", from: 9, to: 12, time: "09:00 – 12:00" },
  { id: "afternoon", label: "Afternoon", from: 14, to: 17, time: "14:00 – 17:00" },
  { id: "golden", label: "Golden hour", from: 18, to: 20, time: "18:00 – 20:00" },
] as const;

export type SlotId = (typeof SLOTS)[number]["id"];

/** The earliest bookable day is this many days after today. */
export const LEAD_DAYS = 2;
/** The calendar stops this many days after today. */
export const BOOKING_WINDOW_DAYS = 365;
/** Studio days off, as weekday numbers (0 = Sunday … 6 = Saturday). None: every day of the week,
 *  weekends included, can be booked. */
const CLOSED_WEEKDAYS: readonly number[] = [];

/* ---------------------------------------------------------------- Dates */

const ISO_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const pad2 = (n: number) => String(n).padStart(2, "0");

/** Splits an ISO date, or returns null when it is not a real calendar date (e.g. 2026-02-31). */
export function parseISO(iso: string): { y: number; m: number; d: number } | null {
  const match = ISO_PATTERN.exec(iso);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const date = new Date(Date.UTC(y, m - 1, d));
  const real = date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  return real ? { y, m, d } : null;
}

const fromUTC = (date: Date) => `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
const toUTC = (iso: string) => {
  const p = parseISO(iso);
  if (!p) throw new Error(`Not a date: ${iso}`);
  return Date.UTC(p.y, p.m - 1, p.d);
};

export const addDays = (iso: string, days: number) => fromUTC(new Date(toUTC(iso) + days * 86_400_000));

/** The same day-of-month `months` later (clamped to the end of a shorter month). */
export function addMonths(iso: string, months: number): string {
  const p = parseISO(iso);
  if (!p) throw new Error(`Not a date: ${iso}`);
  const first = new Date(Date.UTC(p.y, p.m - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${first.getUTCFullYear()}-${pad2(first.getUTCMonth() + 1)}-${pad2(Math.min(p.d, last))}`;
}

/** 0 = Sunday … 6 = Saturday. */
export const weekdayOf = (iso: string) => new Date(toUTC(iso)).getUTCDay();
export const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Today according to the visitor's clock. */
export const localISO = (date: Date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
/** Today according to UTC (what the server uses). */
export const utcISO = (date: Date) => fromUTC(date);

export const earliestBookable = (today: string) => addDays(today, LEAD_DAYS);
export const latestBookable = (today: string) => addDays(today, BOOKING_WINDOW_DAYS);

const longDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const shortDate = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** "Saturday 12 December 2026" */
export const formatLongDate = (iso: string) => longDate.format(new Date(toUTC(iso)));
/** "Sat 12 Dec" */
export const formatShortDate = (iso: string) => shortDate.format(new Date(toUTC(iso)));

/**
 * The same three formats in another language of the site (the public pages): Arabic gives
 * "السبت، 12 ديسمبر 2026" and the Tunisian month names ("جانفي", "فيفري", "أوت"…). The English functions
 * above stay as they are, because the dashboards pass them around as plain callbacks (`.map(formatShortDate)`).
 */
export function dateFormats(locale: Locale) {
  const tag = INTL_LOCALE[locale];
  const long = new Intl.DateTimeFormat(tag, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const short = new Intl.DateTimeFormat(tag, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const month = new Intl.DateTimeFormat(tag, { month: "long", year: "numeric", timeZone: "UTC" });
  return {
    long: (iso: string) => long.format(new Date(toUTC(iso))),
    short: (iso: string) => short.format(new Date(toUTC(iso))),
    month: (iso: string) => month.format(new Date(toUTC(iso.length === 7 ? `${iso}-01` : iso))),
  };
}
/** "Sat 12 Dec · Sun 13 Dec" */
export const formatShortDates = (list: readonly string[]) => list.map(formatShortDate).join(" · ");
/** "December 2026" (from a "YYYY-MM" or a full ISO date) */
export const formatMonth = (iso: string) => monthName.format(new Date(toUTC(iso.length === 7 ? `${iso}-01` : iso)));

/* ---------------------------------------------------------------- Times */

/** "09:00" */
export const formatHour = (hour: number) => `${pad2(hour)}:00`;
/** "09:00 – 12:00" (the end hour is not part of the booking: 9 to 12 is three hours) */
export const formatRange = (from: number, to: number) => `${formatHour(from)} – ${formatHour(to)}`;
/** "1 hour", "3 hours" */
export const formatDuration = (from: number, to: number) => (to - from === 1 ? "1 hour" : `${to - from} hours`);

const TIME_PATTERN = /^(\d{2}):00-(\d{2}):00$/;

/** Reads "09:00-12:00" back into hours, or returns null when it is not a whole-hour stretch of the day. */
export function parseTimeValue(value: string): { from: number; to: number } | null {
  const match = TIME_PATTERN.exec(value);
  if (!match) return null;
  const from = Number(match[1]);
  const to = Number(match[2]);
  if (from < OPEN_HOUR || to > CLOSE_HOUR || to <= from) return null;
  return { from, to };
}

/** The hours a stored time stands for. Older reservations hold a quick pick's name ("morning"). */
export function resolveTime(value: string): { from: number; to: number } | null {
  const slot = SLOTS.find((candidate) => candidate.id === value);
  return slot ? { from: slot.from, to: slot.to } : parseTimeValue(value);
}

/**
 * A stored time as it should be shown: "09:00 – 12:00 · 3 hours" (or "Morning · 09:00 – 12:00").
 * Reservations without a time (the studio agrees it with the visitor) read "To be agreed".
 */
export function describeTime(value: string): string {
  if (!value) return "To be agreed";
  const slot = SLOTS.find((candidate) => candidate.id === value);
  if (slot) return `${slot.label} · ${slot.time}`;
  const range = parseTimeValue(value);
  return range ? `${formatRange(range.from, range.to)} · ${formatDuration(range.from, range.to)}` : value;
}

/* --------------------------------------------------------- Availability */

/**
 * open         the day can be requested (it may already have one confirmed reservation: "1/2")
 * full         the day has `DAY_CAPACITY` confirmed reservations
 * closed       the studio is closed that weekday
 * unavailable  outside the booking window (too soon, or too far ahead)
 */
export type DayStatus = "open" | "full" | "closed" | "unavailable";

/** `booked` is how many confirmed reservations the day already has (none, when it is not given). */
export function getDayStatus(iso: string, today: string, booked = 0): DayStatus {
  if (iso < earliestBookable(today) || iso > latestBookable(today)) return "unavailable";
  if (CLOSED_WEEKDAYS.includes(weekdayOf(iso))) return "closed";
  return booked >= DAY_CAPACITY ? "full" : "open";
}

export type BookingCheck = { ok: true } | { ok: false; reason: "invalid" | "unavailable" | "closed" | "taken" };

/** Can this day still be requested? Used by the API before it accepts a request. */
export function checkDate(iso: string, today: string, booked = 0): BookingCheck {
  if (!parseISO(iso)) return { ok: false, reason: "invalid" };
  switch (getDayStatus(iso, today, booked)) {
    case "unavailable":
      return { ok: false, reason: "unavailable" };
    case "closed":
      return { ok: false, reason: "closed" };
    case "full":
      return { ok: false, reason: "taken" };
    default:
      return { ok: true };
  }
}

/* ---------------------------------------------------------------- Intervals */

/** The first and last day of an interval, both included. A single day has the same one twice. */
export type DayRange = { from: string; to: string };

/** Every day of the interval, earliest first. */
export function rangeDays({ from, to }: DayRange): string[] {
  const days: string[] = [];
  for (let day = from; day <= to && days.length < 400; day = addDays(day, 1)) days.push(day);
  return days;
}

/** The days that follow each other, grouped: 3, 4, 5, 9, 10 gives 3 to 5 and 9 to 10. A day on its own is a run of one. */
export function runsOf(days: readonly string[]): DayRange[] {
  const runs: DayRange[] = [];
  for (const day of [...new Set(days)].sort()) {
    const last = runs[runs.length - 1];
    if (last && addDays(last.to, 1) === day) last.to = day;
    else runs.push({ from: day, to: day });
  }
  return runs;
}

/**
 * "Sat 12 Dec", or "Sat 12 Dec – Mon 14 Dec · 3 days" when the days are in a row, or each stretch when they are
 * not: "Sat 12 Dec – Mon 14 Dec · Thu 17 Dec".
 * `countLabel` words the number of days ("3 days"); the public pages give it in their own language.
 */
export function describeDays(
  days: readonly string[],
  format: (iso: string) => string = formatShortDate,
  countLabel: (count: number) => string = (count) => `${count} days`,
): string {
  const runs = runsOf(days);
  if (runs.length === 0) return "";
  const one = (run: DayRange) => (run.from === run.to ? format(run.from) : `${format(run.from)} – ${format(run.to)}`);
  if (runs.length > 1) return runs.map(one).join(" · ");
  const [run] = runs;
  return run.from === run.to ? format(run.from) : `${one(run)} · ${countLabel(rangeDays(run).length)}`;
}

/**
 * How a click on the calendar is read.
 *   days      each click takes a day in, or out: one day, or several that are apart
 *   interval  a click on a first day, then a click on a last day: every day between them is taken in
 * Either way the visitor can mix the two, and the days chosen so far are kept when the way changes.
 */
export type PickMode = "days" | "interval";

/**
 * What the visitor has picked on the calendar.
 *   days    every day chosen so far, earliest first (they can be apart: 3, 4, 5 and 9)
 *   anchor  in the interval mode, the first day of an interval whose last day is awaited (else null)
 */
export type Picked = { days: readonly string[]; anchor: string | null };

export const NOTHING_PICKED: Picked = { days: [], anchor: null };

/** Why a click on the calendar was refused. The caller words it (in the visitor's language). */
export type PickProblem =
  /** The day that was clicked cannot be booked. */
  | { kind: "day"; day: string; status: "full" | "closed" | "unavailable" }
  /** A request holds up to `max` days in all. `reach` is the furthest day an interval can go to, if it can go further at all. */
  | { kind: "tooMany"; max: number; reach: string | null }
  /** A day inside the interval cannot be booked, so the interval cannot run through it. */
  | { kind: "blocked"; day: string; status: "full" | "closed" | "unavailable" };

/** `problem` is set, and the picked days left as they were, when the click cannot be taken. */
export type PickResult = Picked & { problem?: PickProblem };

/**
 * The click on a day, as a step of the picking above. A day that is already chosen is taken out again
 * (unless it is the last day of the interval being made). An interval has to be free all the way: a day
 * that is fully booked (or closed) inside it is refused. A day with one confirmed reservation ("1/2") is
 * free, so an interval can run through it. A request holds `MAX_BOOKING_DAYS` days in all.
 * `booked` is how many confirmed reservations each day has.
 */
export function pickDay(state: Picked, iso: string, mode: PickMode, today: string, booked: Readonly<Record<string, number>>): PickResult {
  const status = (day: string) => getDayStatus(day, today, booked[day] ?? 0);
  const refusal = (day: string): "full" | "closed" | "unavailable" => {
    const kind = status(day);
    return kind === "full" || kind === "closed" ? kind : "unavailable";
  };
  const union = (more: readonly string[]) => [...new Set([...state.days, ...more])].sort();

  // Only the interval mode waits for a last day.
  const first = mode === "interval" ? state.anchor : null;

  if (first === null && state.days.includes(iso)) return { days: state.days.filter((day) => day !== iso), anchor: null };
  if (status(iso) !== "open") return { ...state, problem: { kind: "day", day: iso, status: refusal(iso) } };

  if (first === null) {
    const days = union([iso]);
    if (days.length > MAX_BOOKING_DAYS) return { ...state, problem: { kind: "tooMany", max: MAX_BOOKING_DAYS, reach: null } };
    // In the interval mode this day is the first of an interval: its last day is awaited.
    return { days, anchor: mode === "interval" ? iso : null };
  }

  // The first day again: it stays on its own, nothing more is awaited.
  if (iso === first) return { days: state.days, anchor: null };

  const forward = iso > first;
  const span = rangeDays(forward ? { from: first, to: iso } : { from: iso, to: first });
  const blocked = span.find((day) => status(day) !== "open");
  if (blocked) return { ...state, problem: { kind: "blocked", day: blocked, status: refusal(blocked) } };

  const days = union(span);
  if (days.length > MAX_BOOKING_DAYS) {
    // How far the interval can reach from the first day before the request holds too many days.
    const outward = forward ? span : [...span].reverse();
    const held = new Set(state.days);
    let reach: string | null = null;
    for (const day of outward.slice(1)) {
      held.add(day);
      if (held.size > MAX_BOOKING_DAYS) break;
      reach = day;
    }
    return { ...state, problem: { kind: "tooMany", max: MAX_BOOKING_DAYS, reach } };
  }
  return { days, anchor: null };
}
