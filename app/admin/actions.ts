"use server";

import { revalidatePath, updateTag } from "next/cache";
import { parseISO } from "@/lib/availability";
import { requireAdmin } from "@/lib/auth";
import { COLLABORATIONS_TAG, storedCollaborations } from "@/lib/collaborations";
import { COLLAB_CATEGORIES, PHOTO_LIBRARY, VIDEO_LIBRARY, type CollabCategory } from "@/lib/content";
import {
  COLLAB_STATUSES,
  EVENT_KIND_IDS,
  RESERVATION_STATUSES,
  STAGE_IDS,
  WORK_CATEGORIES,
  mediaCount,
  type EventKind,
  type StageId,
  type WorkCategory,
  type WorkRecord,
} from "@/lib/dashboard";
import { mutateDb, newId, updateReservationStatus } from "@/lib/db";
import { isValidEmail } from "@/lib/booking";
import { generateAccessCode, hashSecret, normalizeCode } from "@/lib/secrets";

/**
 * Everything the studio can change. Each action starts by checking that the caller is signed in as
 * the studio (`requireAdmin`), because an action is a public endpoint: hiding a button does not
 * protect it. Input is validated here, not trusted from the form.
 */

export type FormResult =
  | { ok: true; message: string; /** A new access code, shown to the studio once. */ code?: string; clientName?: string; clientEmail?: string }
  | { ok: false; error: string }
  | null;

const PHOTO_SRC = new Set<string>(PHOTO_LIBRARY.map((photo) => photo.src));
const VIDEO_SRC = new Set<string>(VIDEO_LIBRARY.map((video) => video.src));
const MAX_PHOTOS = 40;
const MAX_VIDEOS = 20;

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();
const refresh = () => revalidatePath("/admin", "layout");

function oneOf<T extends string>(value: string, allowed: readonly T[]): T | null {
  return (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

/* ------------------------------------------------------------ Requests */

export async function setReservationStatus(formData: FormData) {
  await requireAdmin();
  const id = field(formData, "id");
  const status = oneOf(field(formData, "status"), RESERVATION_STATUSES);
  if (!status) return;
  // Confirming takes a place on each of the request's days, and is refused when a day is already full
  // (two confirmed reservations). The request then stays as it was, and the refreshed board says why.
  await updateReservationStatus(id, status);
  refresh();
}

export async function setCollabStatus(formData: FormData) {
  await requireAdmin();
  const id = field(formData, "id");
  const status = oneOf(field(formData, "status"), COLLAB_STATUSES);
  if (!status) return;
  await mutateDb((db) => {
    const item = db.collabs.find((candidate) => candidate.id === id);
    if (item) item.status = status;
  });
  refresh();
}

/* ------------------------------------------------------------- Clients */

export async function createClientAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  await requireAdmin();
  const name = field(formData, "name");
  const email = field(formData, "email").toLowerCase();
  const company = field(formData, "company");

  if (!name || name.length > 120) return { ok: false, error: "Enter the client's name." };
  if (!isValidEmail(email) || email.length > 200) return { ok: false, error: "Enter a valid email address." };
  if (company.length > 120) return { ok: false, error: "That company name is too long." };

  const code = generateAccessCode();
  const codeHash = hashSecret(normalizeCode(code));

  const created = await mutateDb((db) => {
    if (db.clients.some((client) => client.email.toLowerCase() === email)) return false;
    db.clients.push({ id: newId(), name, email, company, codeHash, createdAt: new Date().toISOString() });
    return true;
  });
  if (!created) return { ok: false, error: "A client with that email already exists." };

  refresh();
  return { ok: true, message: "Client created.", code, clientName: name, clientEmail: email };
}

export async function resetClientCodeAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  await requireAdmin();
  const id = field(formData, "id");
  const code = generateAccessCode();
  const codeHash = hashSecret(normalizeCode(code));

  const client = await mutateDb((db) => {
    const found = db.clients.find((candidate) => candidate.id === id);
    if (!found) return null;
    found.codeHash = codeHash;
    return { name: found.name, email: found.email };
  });
  if (!client) return { ok: false, error: "That client no longer exists." };

  // The old code stops working at once; signed-in sessions are unaffected until they expire.
  refresh();
  return { ok: true, message: "New access code created.", code, clientName: client.name, clientEmail: client.email };
}

/** Removes the client and every work that belongs to them. */
export async function deleteClientAction(formData: FormData) {
  await requireAdmin();
  const id = field(formData, "id");
  await mutateDb((db) => {
    db.clients = db.clients.filter((client) => client.id !== id);
    db.works = db.works.filter((work) => work.clientId !== id);
  });
  refresh();
}

/* --------------------------------------------------------------- Works */

/** Moves a work to a stage and keeps the delivery date in step with it. */
function applyStage(work: WorkRecord, stage: StageId) {
  work.stage = stage;
  if (stage === "delivered") work.deliveredOn ??= new Date().toISOString().slice(0, 10);
  else work.deliveredOn = null;
}

export async function setWorkStage(formData: FormData) {
  await requireAdmin();
  const id = field(formData, "id");
  const stage = oneOf(field(formData, "stage"), STAGE_IDS as readonly StageId[]);
  if (!stage) return;
  await mutateDb((db) => {
    const work = db.works.find((candidate) => candidate.id === id);
    // A gallery cannot be "delivered" with nothing in it.
    if (work && (stage !== "delivered" || mediaCount(work) > 0)) applyStage(work, stage);
  });
  refresh();
}

export async function saveWorkAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  await requireAdmin();
  const id = field(formData, "id");
  const clientId = field(formData, "clientId");
  const title = field(formData, "title");
  const category = oneOf(field(formData, "category"), WORK_CATEGORIES as readonly WorkCategory[]);
  const shotOn = field(formData, "shotOn");
  const stage = oneOf(field(formData, "stage"), STAGE_IDS as readonly StageId[]);
  const note = field(formData, "note");
  const photos = [...new Set(formData.getAll("photos").map(String))];
  const videos = [...new Set(formData.getAll("videos").map(String))];

  if (!title || title.length > 120) return { ok: false, error: "Give the work a title (120 characters at most)." };
  if (!category) return { ok: false, error: "Choose a category." };
  if (!stage) return { ok: false, error: "Choose a stage." };
  if (!parseISO(shotOn)) return { ok: false, error: "Enter the date of the session." };
  if (note.length > 1500) return { ok: false, error: "The note is too long (1,500 characters at most)." };
  if (photos.length > MAX_PHOTOS || photos.some((src) => !PHOTO_SRC.has(src))) {
    return { ok: false, error: "One of the selected photos is not available." };
  }
  if (videos.length > MAX_VIDEOS || videos.some((src) => !VIDEO_SRC.has(src))) {
    return { ok: false, error: "One of the selected videos is not available." };
  }
  if (stage === "delivered" && photos.length + videos.length === 0) {
    return { ok: false, error: "Add at least one photo or video before marking the work as delivered." };
  }

  const outcome = await mutateDb((db) => {
    if (!db.clients.some((client) => client.id === clientId)) return "no-client" as const;
    if (id) {
      const work = db.works.find((candidate) => candidate.id === id);
      if (!work) return "no-work" as const;
      Object.assign(work, { clientId, title, category, shotOn, note, photos, videos });
      applyStage(work, stage);
    } else {
      const work: WorkRecord = {
        id: newId(),
        clientId,
        title,
        category,
        shotOn,
        stage,
        note,
        photos,
        videos,
        createdAt: new Date().toISOString(),
        deliveredOn: null,
      };
      applyStage(work, stage);
      db.works.unshift(work);
    }
    return "ok" as const;
  });

  if (outcome === "no-client") return { ok: false, error: "Choose which client this work is for." };
  if (outcome === "no-work") return { ok: false, error: "That work no longer exists." };

  refresh();
  return { ok: true, message: id ? "Work updated." : "Work created." };
}

export async function deleteWorkAction(formData: FormData) {
  await requireAdmin();
  const id = field(formData, "id");
  await mutateDb((db) => {
    db.works = db.works.filter((work) => work.id !== id);
  });
  refresh();
}

/* ------------------------------------------------------- Collaborations */

const COLLAB_CATEGORY_LIST = COLLAB_CATEGORIES.filter((name) => name !== "All") as Exclude<CollabCategory, "All">[];
const PHOTO_BY_SRC = new Map(PHOTO_LIBRARY.map((photo) => [photo.src, photo]));
const MAX_COLLAB_PHOTOS = 12;

/** "Jardin de Soie" becomes "jardin-de-soie". */
const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "collaboration";

/** The public pages read the list through a cache tagged with this name: expire it, so they show the change at once. */
function collaborationsChanged() {
  updateTag(COLLABORATIONS_TAG);
  refresh();
}

export async function saveCollaborationAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  await requireAdmin();
  const id = field(formData, "id");
  const title = field(formData, "title");
  const partner = field(formData, "partner");
  const category = oneOf(field(formData, "category"), COLLAB_CATEGORY_LIST);
  const year = field(formData, "year");
  const summary = field(formData, "summary");
  const sources = [...new Set(formData.getAll("photos").map(String))];

  if (!title || title.length > 80) return { ok: false, error: "Give the collaboration a title (80 characters at most)." };
  if (!partner || partner.length > 80) return { ok: false, error: "Who was it made with? (80 characters at most)" };
  if (!category) return { ok: false, error: "Choose a category." };
  if (!/^\d{4}$/.test(year)) return { ok: false, error: "Enter the year as four digits, for example 2026." };
  if (!summary || summary.length > 220) return { ok: false, error: "Add a short description (220 characters at most)." };
  if (sources.length === 0) return { ok: false, error: "Choose at least one photograph. The first one is the cover." };
  if (sources.length > MAX_COLLAB_PHOTOS || sources.some((src) => !PHOTO_BY_SRC.has(src))) {
    return { ok: false, error: "One of the selected photographs is not available." };
  }

  const images = sources.map((src) => {
    const photo = PHOTO_BY_SRC.get(src)!;
    return { src: photo.src, alt: photo.alt };
  });

  const outcome = await mutateDb((db) => {
    // The first change turns the starting list into the studio's own.
    const list = (db.collaborations ??= storedCollaborations(db));
    if (id) {
      const entry = list.find((candidate) => candidate.slug === id);
      if (!entry) return "missing" as const;
      Object.assign(entry, { title, partner, category, year, summary, src: images[0].src, alt: images[0].alt, images });
    } else {
      const base = slugify(title);
      let slug = base;
      for (let n = 2; list.some((candidate) => candidate.slug === slug); n++) slug = `${base}-${n}`;
      // The newest goes first, like the page has always shown them. The studio can move it afterwards.
      list.unshift({
        slug,
        partner,
        title,
        category,
        year,
        location: "",
        role: "",
        summary,
        story: [],
        deliverables: [],
        credits: [],
        src: images[0].src,
        alt: images[0].alt,
        images,
      });
    }
    return "ok" as const;
  });

  if (outcome === "missing") return { ok: false, error: "That collaboration no longer exists." };
  collaborationsChanged();
  return { ok: true, message: id ? "Collaboration updated." : "Collaboration added." };
}

export async function deleteCollaborationAction(formData: FormData) {
  await requireAdmin();
  const id = field(formData, "id");
  await mutateDb((db) => {
    db.collaborations = storedCollaborations(db).filter((entry) => entry.slug !== id);
  });
  collaborationsChanged();
}

/** Moves one collaboration a place up or down: the order here is the order on the public page. */
export async function moveCollaborationAction(formData: FormData) {
  await requireAdmin();
  const id = field(formData, "id");
  const by = field(formData, "direction") === "up" ? -1 : 1;
  await mutateDb((db) => {
    const list = (db.collaborations ??= storedCollaborations(db));
    const from = list.findIndex((entry) => entry.slug === id);
    const to = from + by;
    if (from === -1 || to < 0 || to >= list.length) return;
    [list[from], list[to]] = [list[to], list[from]];
  });
  collaborationsChanged();
}

/* ------------------------------------------------------------- Schedule */

const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function saveEventAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  await requireAdmin();
  const id = field(formData, "id");
  const title = field(formData, "title");
  const kind = oneOf(field(formData, "kind"), EVENT_KIND_IDS as readonly EventKind[]);
  const date = field(formData, "date");
  const allDay = field(formData, "allDay") === "on";
  const start = allDay ? "" : field(formData, "start");
  const end = allDay ? "" : field(formData, "end");
  const clientId = field(formData, "clientId");
  const place = field(formData, "place");
  const notes = field(formData, "notes");
  const done = field(formData, "done") === "on";

  if (!title || title.length > 120) return { ok: false, error: "Give it a title (120 characters at most)." };
  if (!kind) return { ok: false, error: "Choose a type." };
  if (!parseISO(date)) return { ok: false, error: "Choose a date." };
  if (!allDay && !TIME_OF_DAY.test(start)) return { ok: false, error: "Choose a start time, or tick all day." };
  if (end && (!TIME_OF_DAY.test(end) || end <= start)) return { ok: false, error: "The end time must come after the start time." };
  if (place.length > 120) return { ok: false, error: "The place is too long (120 characters at most)." };
  if (notes.length > 1000) return { ok: false, error: "The notes are too long (1,000 characters at most)." };

  const outcome = await mutateDb((db) => {
    if (clientId && !db.clients.some((client) => client.id === clientId)) return "no-client" as const;
    if (id) {
      const event = db.events.find((candidate) => candidate.id === id);
      if (!event) return "missing" as const;
      Object.assign(event, { title, kind, date, start, end, clientId, place, notes, done });
    } else {
      db.events.push({ id: newId(), title, kind, date, start, end, clientId, place, notes, done: false, createdAt: new Date().toISOString() });
    }
    return "ok" as const;
  });

  if (outcome === "no-client") return { ok: false, error: "That client no longer exists." };
  if (outcome === "missing") return { ok: false, error: "That entry no longer exists." };
  refresh();
  return { ok: true, message: id ? "Entry updated." : "Added to the schedule." };
}

export async function deleteEventAction(formData: FormData) {
  await requireAdmin();
  const id = field(formData, "id");
  await mutateDb((db) => {
    db.events = db.events.filter((event) => event.id !== id);
  });
  refresh();
}

export async function toggleEventDoneAction(formData: FormData) {
  await requireAdmin();
  const id = field(formData, "id");
  await mutateDb((db) => {
    const event = db.events.find((candidate) => candidate.id === id);
    if (event) event.done = !event.done;
  });
  refresh();
}
