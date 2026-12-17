import "server-only";
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { DAY_CAPACITY } from "./availability";
import {
  ACTIVE_STATUSES,
  clientKey,
  countBookedDays,
  overbookedDays,
  reservationDates,
  type CollabRecord,
  type Db,
  type ReservationRecord,
  type ReservationStatus,
} from "./dashboard";
import { seedDb } from "./seed";

/**
 * The data behind both dashboards (clients, works, reservation and collaboration requests), kept in
 * one JSON file: `.data/db.json`, or `$DATA_DIR/db.json`.
 *
 * THIS IS A STAND-IN FOR A REAL DATABASE. A file works on your own computer and on a server with a
 * disk that persists, but not on serverless hosting (Vercel, Netlify…), where the file system is
 * read-only or wiped between requests. Before deploying there, replace the three functions below
 * (`readDb`, `mutateDb`, and the two `add…` helpers) with calls to a real database; nothing else
 * in the app touches the file.
 */

/** The folder with everything the studio saved: the data file, and the files it uploaded (see lib/uploads.ts). */
export const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), ".data");
const DIR = DATA_DIR;
const FILE = path.join(DIR, "db.json");

const empty = (): Db => ({ clients: [], works: [], reservations: [], collabs: [], events: [] });

async function save(db: Db) {
  await fs.mkdir(DIR, { recursive: true });
  // Write beside the file and rename, so a crash mid-write cannot leave half a file behind. The name
  // is unique per write, so two writes can never share (and scramble) one temporary file.
  const temporary = `${FILE}.${randomUUID()}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(db, null, 2), "utf8");
  await fs.rename(temporary, FILE);
}

/** Everyone who finds no file at the same moment waits for one and the same seeding. */
let seeding: Promise<Db> | null = null;

export async function readDb(): Promise<Db> {
  try {
    const db = JSON.parse(await fs.readFile(FILE, "utf8")) as Db;
    // Data saved before the schedule existed has no list of events.
    db.events ??= [];
    return db;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  // No file yet: demo data while developing, an empty studio in production.
  if (process.env.NODE_ENV === "production") return empty();
  seeding ??= (async () => {
    const seeded = seedDb();
    await save(seeded);
    return seeded;
  })().finally(() => {
    seeding = null;
  });
  return seeding;
}

/** Changes are applied one at a time, so two requests can never overwrite each other's edits. */
let queue: Promise<unknown> = Promise.resolve();

/** Loads the data, lets `change` edit it in place, saves it, and returns what `change` returned. */
export function mutateDb<T>(change: (db: Db) => T): Promise<T> {
  const run = queue.then(async () => {
    const db = await readDb();
    const result = change(db);
    await save(db);
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

export const newId = () => randomUUID();

/* ----------------------------------------------- Requests from the public site */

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
 * Saves a request for one or more days, as "new": it waits for the studio's answer and takes no place
 * until the studio confirms it (see `updateReservationStatus`), so it does not change the "1/2" of any
 * day. It is refused when a day already has its two confirmed reservations, and when the same person
 * already has a request for that day, so a double click on "Confirm" saves one request, not two.
 *
 * The studio can also add a booking itself, with the same details, already "confirmed": it is on the
 * agenda at once and takes a place on each of its days, under the same two-a-day limit.
 */
export function addReservation(input: NewReservation, status: "new" | "confirmed" = "new"): Promise<AddReservationResult> {
  return mutateDb((db): AddReservationResult => {
    const me = clientKey(input);
    const active = db.reservations.filter((item) => ACTIVE_STATUSES.includes(item.status));

    const mine = new Set(active.filter((item) => clientKey(item) === me).flatMap(reservationDates));
    const repeated = input.dates.filter((day) => mine.has(day));
    if (repeated.length > 0) return { ok: false, reason: "duplicate", dates: repeated };

    const booked = countBookedDays(db.reservations);
    const full = input.dates.filter((day) => (booked[day] ?? 0) >= DAY_CAPACITY);
    if (full.length > 0) return { ok: false, reason: "full", dates: full };

    const dates = [...new Set(input.dates)].sort();
    const now = new Date().toISOString();
    db.reservations.unshift({
      ...input,
      dates,
      preferredDate: dates[0],
      id: newId(),
      status,
      createdAt: now,
      ...(status === "confirmed" ? { acceptedAt: now } : {}),
    });
    return { ok: true };
  });
}

/**
 * Changes what the studio has decided about a request. Confirming it is what takes a place on each of
 * its days, so it is refused when one of them already has two confirmed reservations: the days are
 * listed and the request stays as it was. The check and the change happen in one step of the queue
 * (`mutateDb`), so two requests cannot both be confirmed into the last place of a day.
 */
export function updateReservationStatus(
  id: string,
  status: ReservationStatus,
): Promise<{ ok: true } | { ok: false; reason: "missing" | "full"; dates: string[] }> {
  return mutateDb((db) => {
    const item = db.reservations.find((candidate) => candidate.id === id);
    if (!item) return { ok: false as const, reason: "missing" as const, dates: [] };
    if (status === "confirmed" && item.status !== "confirmed") {
      const full = overbookedDays(db.reservations, item);
      if (full.length > 0) return { ok: false as const, reason: "full" as const, dates: full };
    }
    const now = new Date().toISOString();
    // The agenda needs to know what came first: a canceled booking gives its date up to one accepted after it.
    if (status === "confirmed" && item.status !== "confirmed") {
      item.acceptedAt = now;
      delete item.canceledAt;
    }
    if (status === "canceled") item.canceledAt = now;
    item.status = status;
    // A session that is no longer on the agenda is not "done" either (it starts again if it is accepted again).
    if (status !== "confirmed") item.done = false;
    return { ok: true as const };
  });
}

/** How many confirmed reservations take each upcoming day, for the booking calendar (see `countBookedDays`). */
export async function getBookedDays(): Promise<Record<string, number>> {
  return countBookedDays((await readDb()).reservations);
}

export async function addCollabRequest(input: Omit<CollabRecord, "id" | "status" | "createdAt">) {
  await mutateDb((db) => {
    db.collabs.unshift({ ...input, id: newId(), status: "new", createdAt: new Date().toISOString() });
  });
}
