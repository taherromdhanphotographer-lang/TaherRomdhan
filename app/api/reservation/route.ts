import { NextResponse } from "next/server";
import { MAX_BOOKING_DAYS, addDays, checkDate, formatShortDates, resolveTime, utcISO } from "@/lib/availability";
import { isValidAddress, tunisianPhone } from "@/lib/booking";
import { SESSION_TYPES } from "@/lib/content";
import { addReservation, alreadySaved } from "@/lib/store/reservations";
import { POSES, poseById } from "@/lib/poses";

const SESSION_VALUES: readonly string[] = SESSION_TYPES.map((type) => type.value);

function text(value: unknown, max: number): string | null {
  return typeof value === "string" && value.length <= max ? value.trim() : null;
}

/**
 * The days asked for: `preferredDates` (a list), or `preferredDate` (one day) from older pages. Returns
 * them without repeats and earliest first, or null when it is not a list of one to `MAX_BOOKING_DAYS` short strings.
 * The days can be apart: one day, several separate days, a stretch of days, or any mix.
 */
function readDates(body: Record<string, unknown>): string[] | null {
  const asked = Array.isArray(body.preferredDates) ? body.preferredDates : typeof body.preferredDate === "string" ? [body.preferredDate] : null;
  if (!asked || asked.length === 0 || asked.length > MAX_BOOKING_DAYS) return null;
  const days: string[] = [];
  for (const entry of asked) {
    const day = text(entry, 10);
    if (!day) return null;
    if (!days.includes(day)) days.push(day);
  }
  // Earliest first: the days can be apart, and the studio reads them in order. (ISO dates sort as text.)
  return days.sort();
}

/**
 * The poses the visitor picked in the last step: a list of ids from the catalog (lib/poses.ts). Having
 * picked none is fine (the step is optional). Returns them without repeats, or null when it is not a
 * list of known ids.
 */
function readPoses(body: Record<string, unknown>): string[] | null {
  if (body.poses === undefined) return [];
  if (!Array.isArray(body.poses) || body.poses.length > POSES.length) return null;
  const ids: string[] = [];
  for (const entry of body.poses) {
    if (typeof entry !== "string" || !poseById(entry)) return null;
    if (!ids.includes(entry)) ids.push(entry);
  }
  return ids;
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body.", code: "invalid-json" }, { status: 400 });
  }

  const name = text(body.name, 120);
  // No email: the studio reaches the client by phone, and needs to know where they are.
  const address = text(body.address, 200);
  const phone = tunisianPhone(text(body.phone, 30) ?? "");
  // Optional: the booking form no longer asks for one, but older clients may still send it.
  const sessionType = text(body.sessionType ?? "", 40);
  const dates = readDates(body);
  // Visitors only choose the days now; the studio agrees the time with them. Older pages may still send
  // the hours they chose ("09:00-12:00"), which are kept.
  const timeSlot = text(body.timeSlot ?? "", 20);
  const notes = text(body.notes ?? "", 2000);
  const poses = readPoses(body);

  if (!name) {
    return NextResponse.json({ error: "Please enter your name.", code: "name" }, { status: 422 });
  }
  if (!phone) {
    return NextResponse.json({ error: "Enter your 8-digit phone number.", code: "phone" }, { status: 422 });
  }
  if (!address || !isValidAddress(address)) {
    return NextResponse.json({ error: "An address is required.", code: "address" }, { status: 422 });
  }
  if (sessionType === null || (sessionType && !SESSION_VALUES.includes(sessionType))) {
    return NextResponse.json({ error: "Unknown session type.", code: "session-type" }, { status: 422 });
  }
  if (!dates || notes === null || timeSlot === null || (timeSlot && !resolveTime(timeSlot))) {
    return NextResponse.json({ error: `Choose between 1 and ${MAX_BOOKING_DAYS} days.`, code: "days" }, { status: 422 });
  }
  if (!poses) {
    return NextResponse.json({ error: "One of the poses you chose is not available. Please choose again.", code: "poses" }, { status: 422 });
  }

  // The visitor's calendar runs on their own clock, which can be a day ahead of or behind UTC.
  // Judging "today" a day early keeps a legitimate request from being rejected near midnight.
  const today = addDays(utcISO(new Date()), -1);
  for (const day of dates) {
    const check = checkDate(day, today);
    if (!check.ok) {
      return NextResponse.json(
        {
          error: check.reason === "invalid" ? "Invalid date or time." : "One of those dates is not available.",
          code: check.reason === "invalid" ? "date-invalid" : "date-unavailable",
        },
        { status: 422 },
      );
    }
  }

  // Saved for the studio dashboard (/admin). If it cannot be saved, say so: the visitor must not be
  // told it worked when the request has been lost.
  try {
    const request = { name, address, phone, sessionType, dates, timeSlot, poses, notes };
    const saved = await addReservation(request);
    // A retry after a lost connection sends what was already saved: that is a success, not a duplicate.
    if (!saved.ok && !(saved.reason === "duplicate" && (await alreadySaved(request)))) {
      const list = formatShortDates(saved.dates);
      const many = saved.dates.length > 1;
      const error =
        saved.reason === "duplicate"
          ? `There is already a request from this phone number for ${list}. Please choose other days.`
          : many
            ? `These days have just been taken: ${list}. Please choose other days.`
            : `${list} has just been taken. Please choose another day.`;
      // `dates` tells the page which of the chosen days to take out of the selection.
      return NextResponse.json({ error, reason: saved.reason, dates: saved.dates }, { status: 409 });
    }
  } catch (error) {
    console.error("[reservation] could not save the request", error);
    return NextResponse.json({ error: "We could not save your request. Please try again shortly.", code: "save-failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
