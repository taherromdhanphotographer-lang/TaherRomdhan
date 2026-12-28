import "server-only";
import { notFound } from "next/navigation";
import { requireAdmin, requireClient } from "./auth";
import { toScheduleBooking } from "./agenda";
import { utcISO } from "./availability";
import { withNumbers } from "./collaborations";
import { PHOTO_LIBRARY, type Collaboration } from "./content";
import { numberGallery, type NumberedCategory } from "./gallery-model";
import type { Pack } from "./packs-model";
import { listHeroImages } from "./store/hero";
import { listPacks } from "./store/packs";
import {
  countBookedDays,
  toClient,
  type Client,
  type MediaItem,
  type ReservationRecord,
  type UploadRecord,
  type WorkRecord,
} from "./dashboard";
import { listClientRecords } from "./store/clients";
import { listReservations } from "./store/reservations";
import { listCollabCategories, listCollaborations, listGallery } from "./store/site";
import { allWorks, workOfClient, worksOfClient } from "./store/works";
import { workMedia } from "./work-media";

/**
 * The data access layer: the only way the dashboards read data. Every function starts by checking
 * who is asking, so a page cannot show something its visitor is not allowed to see, however it
 * is reached. Clients only ever get their own works, and never any record of another client.
 */

/* ------------------------------------------------------------- Studio */

/** A client with their own works, newest session first: what the studio's Works page is made of. */
export type ClientWithWorks = Client & { works: WorkRecord[] };

/** The booking requests, plus the time they were read, so "3 hours ago" labels agree on server and client. */
export async function getRequests(): Promise<{
  reservations: ReservationRecord[];
  /** How many confirmed reservations take each day (each day takes two), to judge a request against. */
  taken: Record<string, number>;
  now: number;
}> {
  await requireAdmin();
  const reservations = await listReservations();
  return {
    reservations,
    taken: countBookedDays(reservations),
    now: Date.now(),
  };
}

/** What the studio's Collaborations page works with: the collaborations in order, their categories, and the files uploaded so far. */
export type CollabAdminData = { collaborations: Collaboration[]; categories: string[]; uploads: UploadRecord[] };

export async function getCollabAdminData(): Promise<CollabAdminData> {
  await requireAdmin();
  const [{ collaborations, uploads }, categories] = await Promise.all([listCollaborations(), listCollabCategories()]);
  return { collaborations: withNumbers(collaborations), categories, uploads };
}

/** The gallery's categories, with their projects and each project's photographs, in order, for the studio to edit. */
export async function listAdminGallery(): Promise<NumberedCategory[]> {
  await requireAdmin();
  return numberGallery(await listGallery());
}

/** The hero's chosen photographs, and all it can choose from: the gallery's uploads and the site's own library. */
export async function getHeroAdminData(): Promise<{ selected: string[]; available: { src: string; alt: string }[]; ready: boolean }> {
  await requireAdmin();
  const [hero, gallery] = await Promise.all([listHeroImages(), listGallery()]);
  const inGallery = gallery.flatMap((category) => category.projects.flatMap((project) => project.images));
  // Each address once. An upload that is only in the hero is in neither list, so it is added.
  const available = new Map<string, { src: string; alt: string }>();
  for (const src of hero ?? []) available.set(src, { src, alt: "Photograph in the hero" });
  for (const { src, alt } of [...inGallery, ...PHOTO_LIBRARY]) available.set(src, { src, alt });
  return { selected: hero ?? [], available: [...available.values()], ready: hero !== null };
}

/** The home page's packs, for the studio to edit. Null until the database has their table. */
export async function getPacksAdminData(): Promise<Pack[] | null> {
  await requireAdmin();
  return listPacks();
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
  // Only the bookings the studio accepted (and later maybe canceled) are on the agenda; a request still waiting, or rejected, never was.
  const reservations = await listReservations(["confirmed", "canceled"]);

  return {
    today: utcISO(new Date()),
    bookings: reservations.map(toScheduleBooking),
  };
}

export async function listClients(): Promise<(Client & { works: number })[]> {
  await requireAdmin();
  return (await listClientRecords()).map(({ works, ...record }) => ({ ...toClient(record), works }));
}

/** What the studio's Works page works with: every client with their own works, and the files uploaded so far (their names, sizes and film covers). */
export async function getWorksByClient(): Promise<{ clients: ClientWithWorks[]; uploads: UploadRecord[] }> {
  await requireAdmin();
  const [records, { works, uploads }] = await Promise.all([listClientRecords(), allWorks()]);
  return {
    // The newest client first, as in the Clients tab; each client's works are the newest session first.
    clients: records.map(({ works: _count, ...record }) => ({ ...toClient(record), works: works.filter((work) => work.clientId === record.id) })),
    uploads,
  };
}

/* ------------------------------------------------------------- Client */

/** The signed-in client and their own works, newest session first. */
export async function getClientHome() {
  const client = await requireClient();
  return { client, works: await worksOfClient(client.id) };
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
    for (const item of workMedia(work)) add(item);
  }
  return { client, items };
}

/** One of the signed-in client's own works. Someone else's work is a 404, as if it did not exist. */
export async function getClientWork(id: string): Promise<{ client: Client; work: WorkRecord }> {
  const client = await requireClient();
  const work = await workOfClient(client.id, id);
  if (!work) notFound();
  return { client, work };
}
