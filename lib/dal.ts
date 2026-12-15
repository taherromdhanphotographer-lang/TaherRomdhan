import "server-only";
import { notFound } from "next/navigation";
import { requireAdmin, requireClient } from "./auth";
import { formatHour, resolveTime, utcISO } from "./availability";
import { storedCollaborations, withNumbers } from "./collaborations";
import { PHOTO_LIBRARY, VIDEO_LIBRARY, type Collaboration } from "./content";
import { storedGallery } from "./gallery";
import { numberGallery, type NumberedCategory } from "./gallery-model";
import {
  EVENT_KINDS,
  countBookedDays,
  reservationDates,
  toClient,
  type Client,
  type CollabRecord,
  type Db,
  type MediaItem,
  type ReservationRecord,
  type ScheduleEvent,
  type WorkRecord,
} from "./dashboard";
import { readDb } from "./db";

/**
 * The data access layer: the only way the dashboards read data. Every function starts by checking
 * who is asking, so a page cannot show something its visitor is not allowed to see, however it
 * is reached. Clients only ever get their own works, and never any record of another client.
 */

/* ------------------------------------------------------------- Studio */

export type WorkWithClient = WorkRecord & { clientName: string; clientCompany: string };

export async function getAdminOverview() {
  await requireAdmin();
  const db = await readDb();

  const works = db.works.map((work) => withClient(work, db.clients));
  const inProgress = works.filter((work) => work.stage !== "delivered");

  return {
    now: Date.now(),
    counts: {
      newReservations: db.reservations.filter((item) => item.status === "new").length,
      newCollabs: db.collabs.filter((item) => item.status === "new").length,
      clients: db.clients.length,
      inProgress: inProgress.length,
      delivered: works.length - inProgress.length,
      photos: works.reduce((total, work) => total + work.photos.length, 0),
    },
    // Everything waiting for an answer, newest first.
    waiting: [
      ...db.reservations.filter((item) => item.status === "new").map((item) => ({ kind: "reservation" as const, item })),
      ...db.collabs.filter((item) => item.status === "new").map((item) => ({ kind: "collaboration" as const, item })),
    ].sort((a, b) => b.item.createdAt.localeCompare(a.item.createdAt)),
    inProgress,
    upcoming: upcomingItems(db).slice(0, 5),
  };
}

/** The next things on the schedule, from today on: the studio's own entries that are not done, and confirmed bookings. */
function upcomingItems(db: Db) {
  const today = utcISO(new Date());
  const kindLabel = (id: string) => EVENT_KINDS.find((kind) => kind.id === id)?.label ?? id;

  return [
    ...db.events
      .filter((event) => !event.done && event.date >= today)
      .map((event) => ({
        key: `event-${event.id}`,
        date: event.date,
        start: event.start,
        time: event.start || "All day",
        title: event.title,
        meta: [kindLabel(event.kind), db.clients.find((client) => client.id === event.clientId)?.name, event.place].filter(Boolean).join(" · "),
      })),
    // A reservation can be for several days: it is on the schedule once for each of them.
    ...db.reservations
      .filter((item) => item.status === "confirmed")
      .flatMap((item) => {
        const hours = resolveTime(item.timeSlot);
        return reservationDates(item)
          .filter((date) => date >= today)
          .map((date) => ({
            key: `booking-${item.id}-${date}`,
            date,
            start: hours ? formatHour(hours.from) : "",
            // Visitors choose only the days: the time is agreed with them afterwards.
            time: hours ? formatHour(hours.from) : "Time to agree",
            title: item.name,
            meta: "Booking · Confirmed reservation",
          }));
      }),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}

/** Both kinds of request, plus the time they were read, so "3 hours ago" labels agree on server and client. */
export async function getRequests(): Promise<{
  reservations: ReservationRecord[];
  /** How many confirmed reservations take each day (each day takes two), to judge a request against. */
  taken: Record<string, number>;
  collabs: CollabRecord[];
  collaborations: { slug: string; title: string }[];
  now: number;
}> {
  await requireAdmin();
  const db = await readDb();
  return {
    reservations: db.reservations,
    taken: countBookedDays(db.reservations),
    collabs: db.collabs,
    // To name the collaboration a request was inspired by.
    collaborations: storedCollaborations(db).map(({ slug, title }) => ({ slug, title })),
    now: Date.now(),
  };
}

/** The collaborations on the public site, in order, for the studio to edit. */
export async function listAdminCollaborations(): Promise<Collaboration[]> {
  await requireAdmin();
  return withNumbers(storedCollaborations(await readDb()));
}

/** The gallery's categories, with their projects and each project's photographs, in order, for the studio to edit. */
export async function listAdminGallery(): Promise<NumberedCategory[]> {
  await requireAdmin();
  return numberGallery(storedGallery(await readDb()));
}

/** Everything the schedule shows: the studio's own entries, plus the bookings and sessions that already exist elsewhere. */
export type ScheduleData = {
  /** Today's date (UTC), so the calendar can open on it. */
  today: string;
  events: ScheduleEvent[];
  /** Reservations the studio has confirmed. */
  bookings: { id: string; name: string; date: string; start: string; end: string }[];
  /** Client works that are not delivered yet, on the day of their session. */
  sessions: { id: string; title: string; client: string; date: string; stage: string }[];
  clients: Client[];
};

export async function getSchedule(): Promise<ScheduleData> {
  await requireAdmin();
  const db = await readDb();

  return {
    today: utcISO(new Date()),
    events: db.events,
    // One entry per day of a confirmed reservation (it can be for several days).
    bookings: db.reservations
      .filter((item) => item.status === "confirmed")
      .flatMap((item) => {
        const hours = resolveTime(item.timeSlot);
        return reservationDates(item).map((date) => ({
          id: item.id,
          name: item.name,
          date,
          start: hours ? formatHour(hours.from) : "",
          end: hours ? formatHour(hours.to) : "",
        }));
      }),
    sessions: db.works
      .filter((work) => work.stage !== "delivered")
      .map((work) => ({
        id: work.id,
        title: work.title,
        client: db.clients.find((client) => client.id === work.clientId)?.name ?? "",
        date: work.shotOn,
        stage: work.stage,
      })),
    clients: db.clients.map(toClient),
  };
}

export async function listClients(): Promise<(Client & { works: number })[]> {
  await requireAdmin();
  const db = await readDb();
  return db.clients.map((record) => ({
    ...toClient(record),
    works: db.works.filter((work) => work.clientId === record.id).length,
  }));
}

export async function listAllWorks(): Promise<{ works: WorkWithClient[]; clients: Client[] }> {
  await requireAdmin();
  const db = await readDb();
  return {
    works: db.works
      .map((work) => withClient(work, db.clients))
      .sort((a, b) => b.shotOn.localeCompare(a.shotOn)),
    clients: db.clients.map(toClient),
  };
}

function withClient(work: WorkRecord, clients: { id: string; name: string; company: string }[]): WorkWithClient {
  const client = clients.find((candidate) => candidate.id === work.clientId);
  return { ...work, clientName: client?.name ?? "Removed client", clientCompany: client?.company ?? "" };
}

/* ------------------------------------------------------------- Client */

/** The signed-in client and their own works, newest session first. */
export async function getClientHome() {
  const client = await requireClient();
  const works = (await readDb()).works
    .filter((work) => work.clientId === client.id)
    .sort((a, b) => b.shotOn.localeCompare(a.shotOn));
  return { client, works };
}

/**
 * Every photograph and video of the signed-in client's works in one list: the newest session first,
 * and within a session the videos before the photographs. A file given twice appears once.
 */
export async function getClientMedia(): Promise<{ client: Client; items: MediaItem[] }> {
  const { client, works } = await getClientHome();
  const seen = new Set<string>();
  const items: MediaItem[] = [];

  const add = (item: MediaItem) => {
    if (seen.has(item.src)) return;
    seen.add(item.src);
    items.push(item);
  };

  for (const work of works) {
    const base = { project: work.title, shotOn: work.shotOn, note: work.note };
    for (const src of work.videos ?? []) {
      add({ ...base, src, kind: "video", label: VIDEO_LIBRARY.find((video) => video.src === src)?.title ?? work.title });
    }
    work.photos.forEach((src, index) => {
      const alt = PHOTO_LIBRARY.find((photo) => photo.src === src)?.alt;
      add({ ...base, src, kind: "photo", label: alt ?? `${work.title}, photo ${index + 1}` });
    });
  }
  return { client, items };
}

/** One of the signed-in client's own works. Someone else's work is a 404, as if it did not exist. */
export async function getClientWork(id: string): Promise<{ client: Client; work: WorkRecord }> {
  const client = await requireClient();
  const work = (await readDb()).works.find((candidate) => candidate.id === id && candidate.clientId === client.id);
  if (!work) notFound();
  return { client, work };
}
