import "server-only";
import { notFound } from "next/navigation";
import { requireAdmin, requireClient } from "./auth";
import { isOnAgenda, toScheduleBooking } from "./agenda";
import { utcISO } from "./availability";
import { storedCollabCategories, storedCollaborations, withNumbers } from "./collaborations";
import { PHOTO_LIBRARY, VIDEO_LIBRARY, type Collaboration } from "./content";
import { storedGallery } from "./gallery";
import { numberGallery, type NumberedCategory } from "./gallery-model";
import {
  countBookedDays,
  toClient,
  type Client,
  type MediaItem,
  type ReservationRecord,
  type UploadRecord,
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

/** The booking requests, plus the time they were read, so "3 hours ago" labels agree on server and client. */
export async function getRequests(): Promise<{
  reservations: ReservationRecord[];
  /** How many confirmed reservations take each day (each day takes two), to judge a request against. */
  taken: Record<string, number>;
  now: number;
}> {
  await requireAdmin();
  const db = await readDb();
  return {
    reservations: db.reservations,
    taken: countBookedDays(db.reservations),
    now: Date.now(),
  };
}

/** What the studio's Collaborations page works with: the collaborations in order, their categories, and the files uploaded so far. */
export type CollabAdminData = { collaborations: Collaboration[]; categories: string[]; uploads: UploadRecord[] };

export async function getCollabAdminData(): Promise<CollabAdminData> {
  await requireAdmin();
  const db = await readDb();
  return { collaborations: withNumbers(storedCollaborations(db)), categories: storedCollabCategories(db), uploads: db.uploads ?? [] };
}

/** The gallery's categories, with their projects and each project's photographs, in order, for the studio to edit. */
export async function listAdminGallery(): Promise<NumberedCategory[]> {
  await requireAdmin();
  return numberGallery(storedGallery(await readDb()));
}

/** An accepted booking, with everything the agenda shows about it. */
export type ScheduleBooking = {
  id: string;
  name: string;
  phone: string;
  /** Only on reservations made before the form asked for a phone number and an address. */
  email: string;
  address: string;
  sessionType: string;
  /** Every day of the booking, earliest first (a visitor can ask for several days at once). */
  dates: string[];
  timeSlot: string;
  notes: string;
  /** The ids of the poses the client picked (see lib/poses.ts). */
  poses: string[];
  /** Where it stands: still to do, done, or canceled. */
  state: "booked" | "done" | "canceled";
  /** When it was accepted, and when it was canceled (ISO times, or "" when not known): which of two came later. */
  acceptedAt: string;
  canceledAt: string;
};

/** What the agenda shows: the bookings the studio has accepted, including the ones it later canceled. */
export type ScheduleData = {
  /** Today's date (UTC), so the calendar can open on it. */
  today: string;
  bookings: ScheduleBooking[];
};

export async function getSchedule(): Promise<ScheduleData> {
  await requireAdmin();
  const db = await readDb();

  return {
    today: utcISO(new Date()),
    bookings: db.reservations.filter(isOnAgenda).map(toScheduleBooking),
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
