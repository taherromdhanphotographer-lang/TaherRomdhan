import "server-only";
import type { CollabRecord, CollabStatus, ReservationRecord, ReservationStatus } from "../dashboard";
import { db, must } from "../supabase";
import { isUuid, iso, rows } from "./util";

/** Reservations (what visitors ask for and the studio decides), and the collaboration requests. Who may call these is decided by the callers. */

type ReservationRow = {
  id: string;
  name: string;
  address: string;
  phone: string;
  email: string;
  session_type: string;
  time_slot: string;
  poses: string[];
  notes: string;
  status: ReservationStatus;
  done: boolean;
  accepted_at: string | null;
  canceled_at: string | null;
  created_at: string;
  reservation_days: { day: string }[];
};

const COLUMNS = "id, name, address, phone, email, session_type, time_slot, poses, notes, status, done, accepted_at, canceled_at, created_at, reservation_days(day)";

function toRecord(row: ReservationRow): ReservationRecord {
  const dates = row.reservation_days.map((entry) => entry.day).sort();
  return {
    id: row.id,
    name: row.name,
    address: row.address,
    phone: row.phone,
    ...(row.email ? { email: row.email } : {}),
    sessionType: row.session_type,
    preferredDate: dates[0] ?? "",
    dates,
    timeSlot: row.time_slot,
    poses: row.poses,
    notes: row.notes,
    status: row.status,
    done: row.done,
    ...(row.accepted_at ? { acceptedAt: iso(row.accepted_at) } : {}),
    ...(row.canceled_at ? { canceledAt: iso(row.canceled_at) } : {}),
    createdAt: iso(row.created_at),
  };
}

/** The reservations, the newest first; `statuses` keeps only those that stand in one of them. */
export async function listReservations(statuses?: readonly ReservationStatus[]): Promise<ReservationRecord[]> {
  let query = db().from("reservations").select(COLUMNS);
  if (statuses) query = query.in("status", [...statuses]);
  return rows<ReservationRow>("read the reservations", await query.order("created_at", { ascending: false })).map(toRecord);
}

/** What a visitor sends: who they are, the days they want (at least one) and the poses they liked (maybe none). The rest is filled in here. */
export type NewReservation = Omit<ReservationRecord, "id" | "status" | "createdAt" | "preferredDate" | "dates" | "email" | "poses"> & {
  dates: string[];
  poses: string[];
};

/**
 * `full`       some of the days already have two confirmed reservations (the days are listed)
 * `duplicate`  the same person (same phone number) already has a request for some of the days (the days are listed)
 */
export type AddReservationResult = { ok: true } | { ok: false; reason: "full" | "duplicate"; dates: string[] };

/**
 * Saves a request for one or more days, as "new": it waits for the studio's answer and takes no place until the studio confirms it,
 * so it does not change the "1/2" of any day. It is refused when a day already has its two confirmed reservations, and when the same
 * person already has a request for that day, so a double click on "Confirm" saves one request, not two. The studio can also add a
 * booking itself, already "confirmed": it is on the agenda at once and takes a place on each of its days.
 *
 * The checks and the saving are one step in the database (add_reservation), under a lock: two requests for the last place of a day
 * cannot both get it.
 */
export async function addReservation(input: NewReservation, status: "new" | "confirmed" = "new"): Promise<AddReservationResult> {
  const answer = await db().rpc("add_reservation", {
    p_name: input.name,
    p_address: input.address,
    p_phone: input.phone,
    p_session_type: input.sessionType,
    p_time_slot: input.timeSlot,
    p_poses: input.poses,
    p_notes: input.notes,
    p_dates: input.dates,
    p_status: status,
  });
  const result = must("add a reservation", answer) as { ok: true } | { ok: false; reason: "full" | "duplicate"; dates: string[] };
  return result.ok ? { ok: true } : result;
}

/** Is exactly this request (same person, days and words) already waiting, saved within the last day? */
export async function alreadySaved(input: NewReservation): Promise<boolean> {
  const found = rows<ReservationRow>(
    "look for the same request",
    await db()
      .from("reservations")
      .select(COLUMNS)
      .eq("person_key", `tel:${input.phone}`)
      .eq("status", "new")
      .gte("created_at", new Date(Date.now() - 86_400_000).toISOString()),
  );
  const words = (item: Pick<NewReservation, "name" | "address" | "notes" | "dates" | "poses">) =>
    JSON.stringify([item.name, item.address, item.notes, [...item.dates].sort(), item.poses]);
  return found.map(toRecord).some((item) => words({ ...item, address: item.address ?? "", dates: item.dates ?? [], poses: item.poses ?? [] }) === words(input));
}

/**
 * Changes what the studio has decided about a request. Confirming it is what takes a place on each of its days, so it is refused when
 * one of them already has two confirmed reservations: the days are listed and the request stays as it was.
 */
export async function updateReservationStatus(
  id: string,
  status: ReservationStatus,
): Promise<{ ok: true } | { ok: false; reason: "missing" | "full"; dates: string[] }> {
  if (!isUuid(id)) return { ok: false, reason: "missing", dates: [] };
  return must("change a reservation", await db().rpc("set_reservation_status", { p_id: id, p_status: status })) as
    | { ok: true }
    | { ok: false; reason: "missing" | "full"; dates: string[] };
}

/** Marks a confirmed reservation as done (or takes it back). Any other is left as it is: only an accepted session can be done. */
export async function setReservationDone(id: string, done: boolean): Promise<void> {
  if (!isUuid(id)) return;
  must("mark a reservation done", await db().from("reservations").update({ done }).eq("id", id).eq("status", "confirmed"));
}

/**
 * How many confirmed reservations take each day, from `from` on (an ISO date), as `{ "2026-12-12": 1 }`. Days nobody has are left
 * out. Only counts, no names, so it is safe to send to the booking calendar.
 */
export async function getBookedDays(from: string): Promise<Record<string, number>> {
  const found = rows<{ day: string }>(
    "read the booked days",
    await db().from("reservation_days").select("day, reservations!inner(status)").eq("reservations.status", "confirmed").gte("day", from),
  );
  const counts: Record<string, number> = {};
  for (const { day } of found) counts[day] = (counts[day] ?? 0) + 1;
  return counts;
}

/* ------------------------------------------------ Collaboration requests */

type CollabRequestRow = Omit<CollabRecord, "createdAt" | "status"> & { status: CollabStatus; created_at: string };

export async function addCollabRequest(input: Omit<CollabRecord, "id" | "status" | "createdAt">): Promise<void> {
  must("save a collaboration request", await db().from("collab_requests").insert(input));
}

export async function listCollabRequests(): Promise<CollabRecord[]> {
  const found = rows<CollabRequestRow>("read the collaboration requests", await db().from("collab_requests").select("*").order("created_at", { ascending: false }));
  return found.map(({ created_at, ...rest }) => ({ ...rest, createdAt: iso(created_at) }));
}
