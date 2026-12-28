/**
 * Types, labels and formatters shared by the two dashboards (studio and client). Nothing here is
 * secret, so client components may import it too. The database stores (lib/store) and the data
 * access layer (lib/dal.ts) are server-only.
 */

import { DAY_CAPACITY } from "./availability";
import type { Collaboration } from "./content";

/* ---------------------------------------------------------------- Works */

/** The four steps of a job, from the confirmed booking to the delivered gallery. */
export const STAGES = [
  { id: "booked", label: "Booked", hint: "The session is confirmed and in the diary." },
  { id: "shot", label: "Shot", hint: "The session has been photographed." },
  { id: "editing", label: "Editing", hint: "Selecting and retouching the final images." },
  { id: "delivered", label: "Delivered", hint: "The gallery is ready to view and download." },
] as const;

export type StageId = (typeof STAGES)[number]["id"];

export const STAGE_IDS: readonly string[] = STAGES.map((stage) => stage.id);

export const stageIndex = (id: StageId) => STAGES.findIndex((stage) => stage.id === id);

export const WORK_CATEGORIES = ["Portraits", "Weddings", "Editorial", "Brand campaign", "Architecture"] as const;
export type WorkCategory = (typeof WORK_CATEGORIES)[number];

/* -------------------------------------------------------------- Records */

export type ClientRecord = {
  id: string;
  name: string;
  /** What the client types, with their access code, to sign in: lowercase and unique. Clients added before usernames existed have none, and sign in with their email. */
  username?: string;
  /** Empty for a client added with a username. Only the older clients have one. */
  email: string;
  address?: string;
  phone?: string;
  /** The name of the collaboration, when the client is a collaborator. Empty when not. */
  collab?: string;
  /** No longer asked for when adding a client; the older clients keep theirs. */
  company: string;
  /** scrypt hash of the client's access code (see lib/secrets.ts). Never leaves the server. */
  codeHash: string;
  createdAt: string;
};

/** A client as the dashboards see it: everything except the access code's hash. Fields an older client lacks are empty. */
export type Client = Required<Omit<ClientRecord, "codeHash">>;

/** Builds the safe view of a client field by field, so a new secret field can never leak by accident. */
export const toClient = (record: ClientRecord): Client => ({
  id: record.id,
  name: record.name,
  username: record.username ?? "",
  email: record.email,
  address: record.address ?? "",
  phone: record.phone ?? "",
  collab: record.collab ?? "",
  company: record.company,
  createdAt: record.createdAt,
});

/** What a username can be: 3 to 32 characters, lowercase letters, digits, dots, dashes and underscores, starting with a letter or digit. */
export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/;

/** A username to start from, made of a name: "Leïla Ben Salah" gives "leila.ben.salah". The studio can change it. */
export function suggestUsername(name: string): string {
  const words = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return words.join(".").slice(0, 32).replace(/[._-]+$/, "");
}

export type WorkRecord = {
  id: string;
  clientId: string;
  title: string;
  category: WorkCategory;
  /** "YYYY-MM-DD" */
  shotOn: string;
  stage: StageId;
  /** A note from the photographer to the client. */
  note: string;
  /** Paths under /public; the first is the cover. */
  photos: string[];
  /** Paths under /public (see VIDEO_LIBRARY). Missing in data saved before videos existed. */
  videos?: string[];
  createdAt: string;
  deliveredOn: string | null;
};

/** One photograph or video in a client's gallery. */
export type MediaItem = {
  /** The file's path under /public. It is also what the download link points at. */
  src: string;
  kind: "photo" | "video";
  /** A photograph's description, or a video's title. */
  label: string;
  /** The project it belongs to. */
  project: string;
  /** The category of that project ("Weddings", "Portraits"...): the photographs are shown grouped by it. */
  category: string;
  /** What the file is called when it is downloaded: "Wedding Day, Hammamet - 03.jpg". */
  fileName: string;
  /** "YYYY-MM-DD" */
  shotOn: string;
  /** The photographer's note on the project, shown with a video. May be empty. */
  note: string;
};

/** A client's photographs of one category, in the order they are shown. */
export type PhotoGroup = { category: string; photos: MediaItem[] };

/**
 * The photographs grouped by the category of the work they are in. The categories come in the studio's own order
 * (WORK_CATEGORIES), any other after them; inside a category the photographs keep the order they came in.
 */
export function groupPhotos(photos: MediaItem[]): PhotoGroup[] {
  const groups = new Map<string, MediaItem[]>();
  for (const photo of photos) groups.set(photo.category, [...(groups.get(photo.category) ?? []), photo]);
  const known: string[] = WORK_CATEGORIES.filter((category) => groups.has(category));
  const others = [...groups.keys()].filter((category) => !known.includes(category));
  return [...known, ...others].map((category) => ({ category, photos: groups.get(category) ?? [] }));
}

/** Everything the studio has put in a work's gallery: photographs and videos. */
export const mediaCount = (work: Pick<WorkRecord, "photos" | "videos">) => work.photos.length + (work.videos?.length ?? 0);

/**
 * new        waiting for the studio's answer
 * confirmed  accepted: it is on the agenda
 * declined   rejected, never accepted
 * canceled   accepted, then called off: it stays on the agenda, marked as canceled, and its days are free again
 */
export type ReservationStatus = "new" | "confirmed" | "declined" | "canceled" | "archived";
export const RESERVATION_STATUSES: readonly ReservationStatus[] = ["new", "confirmed", "declined", "canceled", "archived"];

export type ReservationRecord = {
  id: string;
  name: string;
  /** Where the client is (the form asks for an address, not an email). */
  address: string;
  /** How to reach the client: the form requires it. */
  phone: string;
  /** Only on reservations made before the form asked for an address instead. */
  email?: string;
  sessionType: string;
  /** The first (earliest) day of the reservation. */
  preferredDate: string;
  /**
   * Every day the reservation is for, earliest first. A visitor can ask for several days at once.
   * Missing in reservations made before that: read the days with `reservationDates`.
   */
  dates?: string[];
  timeSlot: string;
  /**
   * The ids of the poses the client picked in the last step of the booking (see lib/poses.ts), in the
   * order they were picked. Missing in reservations made before that step existed.
   */
  poses?: string[];
  notes: string;
  status: ReservationStatus;
  /** The studio marked the session as done. Only a confirmed reservation can be done. */
  done?: boolean;
  /** When the studio last accepted it (ISO time). Missing on bookings accepted before this was recorded. */
  acceptedAt?: string;
  /** When the studio canceled it (ISO time). A canceled booking's date can go to another booking: see the agenda. */
  canceledAt?: string;
  createdAt: string;
};

/** The days a reservation is for, earliest first: its `dates`, or its one `preferredDate` for older ones. */
export const reservationDates = (item: Pick<ReservationRecord, "preferredDate" | "dates">): string[] =>
  item.dates?.length ? item.dates : [item.preferredDate];

/**
 * Who a reservation is from, to tell when one person asks for the same day twice: their phone number
 * (digits only, so "+216 22 345 678" and "+21622345678" match), or the email of an older reservation.
 */
export function clientKey(item: Pick<ReservationRecord, "phone" | "email">): string {
  const digits = (item.phone ?? "").replace(/\D/g, "");
  return digits ? `tel:${digits}` : `mail:${(item.email ?? "").trim().toLowerCase()}`;
}

/**
 * Only a reservation the studio has approved (confirmed) takes one of a day's two places. A new
 * request that has not been approved yet does not count, so it never makes a day read "1/2", and a
 * declined, canceled or archived one does not either.
 */
export const COUNTED_STATUSES: readonly ReservationStatus[] = ["confirmed"];

/** A person with a request waiting or confirmed for a day cannot ask for that day again. */
export const ACTIVE_STATUSES: readonly ReservationStatus[] = ["new", "confirmed"];

/**
 * How many confirmed reservations take each day, as `{ "2026-12-12": 1 }`. Days nobody has are left
 * out. Only counts, no names, so it is safe to send to the booking calendar.
 */
export function countBookedDays(reservations: readonly ReservationRecord[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of reservations) {
    if (!COUNTED_STATUSES.includes(item.status)) continue;
    for (const day of new Set(reservationDates(item))) counts[day] = (counts[day] ?? 0) + 1;
  }
  return counts;
}

/** The days of this reservation that other confirmed reservations have already filled: approving it would overbook them. */
export function overbookedDays(reservations: readonly ReservationRecord[], item: ReservationRecord): string[] {
  const taken = countBookedDays(reservations.filter((other) => other.id !== item.id));
  return reservationDates(item).filter((day) => (taken[day] ?? 0) >= DAY_CAPACITY);
}

/** For each day of this request: the places accepted bookings already hold, and who else is waiting for it. */
export function contestedDays(reservations: readonly ReservationRecord[], item: ReservationRecord): { day: string; accepted: number; waiting: string[] }[] {
  const others = reservations.filter((other) => other.id !== item.id);
  const taken = countBookedDays(others);
  return reservationDates(item)
    .map((day) => ({ day, accepted: taken[day] ?? 0, waiting: others.filter((other) => other.status === "new" && reservationDates(other).includes(day)).map((other) => other.name) }))
    .filter((entry) => entry.accepted > 0 || entry.waiting.length > 0);
}

export type CollabStatus = "new" | "replied" | "archived";
export const COLLAB_STATUSES: readonly CollabStatus[] = ["new", "replied", "archived"];

export type CollabRecord = {
  id: string;
  name: string;
  email: string;
  brand: string;
  link: string;
  type: string;
  timeframe: string;
  message: string;
  /** Slug of the collaboration that inspired the request, or "". */
  reference: string;
  status: CollabStatus;
  createdAt: string;
};

/** A collaboration as the studio stores it: the number on the page comes from its position in the list. */
export type StoredCollaboration = Omit<Collaboration, "number">;

/** A photograph or film the studio uploaded from its own computer. Its row is in the `files` table, its bytes in the uploads folder (lib/uploads.ts). */
export type UploadRecord = {
  id: string;
  /** Where it is served from, e.g. "/media/<id>.jpg". */
  src: string;
  kind: "image" | "video";
  /** The file's own name, as it was on the studio's computer. */
  name: string;
  /** Its size in bytes. */
  size: number;
  createdAt: string;
  /** A film's cover: a still taken from it when it was uploaded, kept in the uploads folder. Missing on a photograph, and on a film uploaded before covers existed. */
  poster?: string;
};

/* -------------------------------------------------------------- Gallery */

/** One photograph of a gallery project: a file under /public from the photo library, with its description. */
export type GalleryImage = { src: string; alt: string };

/** A gallery project as the studio stores it. Its photographs are in order: the first is the cover. */
export type StoredGalleryProject = { id: string; title: string; images: GalleryImage[] };

/** A gallery category (a tab of the "Selected Photographs" strip) and the projects in it, in order. */
export type StoredGalleryCategory = { id: string; name: string; projects: StoredGalleryProject[] };

/* ------------------------------------------------------------- Schedule */

export const EVENT_KINDS = [
  { id: "shoot", label: "Shoot" },
  { id: "editing", label: "Editing" },
  { id: "meeting", label: "Meeting" },
  { id: "delivery", label: "Delivery" },
  { id: "other", label: "Other" },
] as const;

export type EventKind = (typeof EVENT_KINDS)[number]["id"];
export const EVENT_KIND_IDS: readonly string[] = EVENT_KINDS.map((kind) => kind.id);

/** One entry the studio put in its own schedule. */
export type ScheduleEvent = {
  id: string;
  title: string;
  kind: EventKind;
  /** "YYYY-MM-DD" */
  date: string;
  /** "HH:MM", or "" for an all-day entry. */
  start: string;
  /** "HH:MM", or "" when there is no set end. */
  end: string;
  /** The client it is for, or "". */
  clientId: string;
  place: string;
  notes: string;
  done: boolean;
  createdAt: string;
};

/* ------------------------------------------------------------ Formatting */

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const LONG_DATE = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "14 Mar 2026" from an ISO date or timestamp. */
export const formatDate = (iso: string) => DATE.format(new Date(iso));
export const formatLongDate = (iso: string) => LONG_DATE.format(new Date(iso));

/** "3 hours ago", "2 days ago", or the date once it is older than a month. `now` is passed in. */
export function timeAgo(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.round(hours / 24);
  if (days < 31) return `${days} ${days === 1 ? "day" : "days"} ago`;
  return formatDate(iso);
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
