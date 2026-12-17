"use server";

import { revalidatePath, updateTag } from "next/cache";
import { MAX_BOOKING_DAYS, formatShortDates, parseISO, rangeDays } from "@/lib/availability";
import { requireAdmin } from "@/lib/auth";
import { COLLABORATIONS_TAG, storedCollabCategories, storedCollaborations } from "@/lib/collaborations";
import { PHOTO_LIBRARY, VIDEO_LIBRARY } from "@/lib/content";
import {
  RESERVATION_STATUSES,
  STAGE_IDS,
  WORK_CATEGORIES,
  mediaCount,
  type StageId,
  type WorkCategory,
  type WorkRecord,
} from "@/lib/dashboard";
import { addReservation, mutateDb, newId, readDb, updateReservationStatus } from "@/lib/db";
import { poseById } from "@/lib/poses";
import { isValidAddress, isValidEmail, isValidPhone } from "@/lib/booking";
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

const PHOTO_BY_SRC = new Map(PHOTO_LIBRARY.map((photo) => [photo.src, photo]));
const MAX_COLLAB_PHOTOS = 12;
const MAX_COLLAB_VIDEOS = 4;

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
  const category = field(formData, "category");
  const year = field(formData, "year");
  const summary = field(formData, "summary");
  const sources = [...new Set(formData.getAll("photos").map(String))];
  const filmSources = [...new Set(formData.getAll("videos").map(String))];

  if (!title || title.length > 80) return { ok: false, error: "Give the collaboration a title (80 characters at most)." };
  if (!partner || partner.length > 80) return { ok: false, error: "Who was it made with? (80 characters at most)" };
  const stored = await readDb();
  if (!category || !storedCollabCategories(stored).includes(category)) return { ok: false, error: "Choose a category from the list." };
  if (!/^\d{4}$/.test(year)) return { ok: false, error: "Enter the year as four digits, for example 2026." };
  if (!summary || summary.length > 220) return { ok: false, error: "Add a short description (220 characters at most)." };
  if (sources.length === 0) return { ok: false, error: "Choose at least one photograph. The first one is the cover." };
  // A photograph is one from the library, or one the studio uploaded; a film is one it uploaded.
  const uploaded = stored.uploads ?? [];
  const uploadedImages = new Set(uploaded.filter((upload) => upload.kind === "image").map((upload) => upload.src));
  const uploadedFilms = new Set(uploaded.filter((upload) => upload.kind === "video").map((upload) => upload.src));
  if (sources.length > MAX_COLLAB_PHOTOS || sources.some((src) => !PHOTO_BY_SRC.has(src) && !uploadedImages.has(src))) {
    return { ok: false, error: "One of the selected photographs is not available." };
  }
  if (filmSources.length > MAX_COLLAB_VIDEOS || filmSources.some((src) => !uploadedFilms.has(src))) {
    return { ok: false, error: `Choose up to ${MAX_COLLAB_VIDEOS} films, from the files you uploaded.` };
  }

  // A photograph from the library has its own description. One that was uploaded has none, so the collaboration describes it.
  const images = sources.map((src, index) => ({ src, alt: PHOTO_BY_SRC.get(src)?.alt ?? `${title} with ${partner}, photograph ${index + 1}` }));
  const videos = filmSources.map((src, index) => ({ src, title: `${title} with ${partner}, film${filmSources.length > 1 ? ` ${index + 1}` : ""}` }));

  const outcome = await mutateDb((db) => {
    // The first change turns the starting list into the studio's own.
    const list = (db.collaborations ??= storedCollaborations(db));
    if (id) {
      const entry = list.find((candidate) => candidate.slug === id);
      if (!entry) return "missing" as const;
      Object.assign(entry, { title, partner, category, year, summary, src: images[0].src, alt: images[0].alt, images, videos });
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
        videos,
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

/* ------------------------------------------------------ Collab categories */

const MAX_COLLAB_CATEGORIES = 12;
const MAX_CATEGORY_NAME = 24;

/**
 * The studio's list of collaboration categories: add one, rename one (the collaborations in it follow), or delete one
 * that no collaboration is in. One action for the three buttons of the dialog; `intent` says which was pressed. The
 * "All" filter is not a category and cannot be added.
 */
export async function manageCollabCategoryAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  await requireAdmin();
  const intent = field(formData, "intent");
  const from = field(formData, "from");
  // Spaces inside the name are kept as one.
  const to = field(formData, "to").replace(/\s+/g, " ");

  if (intent !== "delete") {
    if (!to) return { ok: false, error: "Type a name for the category." };
    if (to.length > MAX_CATEGORY_NAME) return { ok: false, error: `A category name can have ${MAX_CATEGORY_NAME} characters at most.` };
    if (to.toLowerCase() === "all") return { ok: false, error: "“All” is the filter that shows everything. Choose another name." };
  }

  const outcome = await mutateDb((db) => {
    const list = (db.collabCategories ??= storedCollabCategories(db));
    const taken = (name: string) => list.some((entry) => entry.toLowerCase() === name.toLowerCase());
    // The first change turns the starting list into the studio's own.
    const collaborations = (db.collaborations ??= storedCollaborations(db));

    if (intent === "add") {
      if (taken(to)) return "taken" as const;
      if (list.length >= MAX_COLLAB_CATEGORIES) return "full" as const;
      list.push(to);
      return "added" as const;
    }

    const index = list.indexOf(from);
    if (index === -1) return "missing" as const;

    if (intent === "rename") {
      if (to === from) return "same" as const;
      // Only its capitals may change ("brands" to "Brands"): that is not a second category.
      if (to.toLowerCase() !== from.toLowerCase() && taken(to)) return "taken" as const;
      list[index] = to;
      for (const entry of collaborations) if (entry.category === from) entry.category = to;
      return "renamed" as const;
    }

    if (intent === "delete") {
      if (list.length === 1) return "last" as const;
      const inside = collaborations.filter((entry) => entry.category === from).length;
      if (inside > 0) return { inside };
      list.splice(index, 1);
      return "deleted" as const;
    }
    return "missing" as const;
  });

  if (typeof outcome === "object") {
    const n = outcome.inside;
    return { ok: false, error: `${n} ${n === 1 ? "collaboration is" : "collaborations are"} in “${from}”. Move ${n === 1 ? "it" : "them"} to another category first, then delete it.` };
  }
  switch (outcome) {
    case "taken":
      return { ok: false, error: `There is already a category called “${to}”.` };
    case "full":
      return { ok: false, error: `You can have ${MAX_COLLAB_CATEGORIES} categories at most.` };
    case "missing":
      return { ok: false, error: "That category no longer exists." };
    case "last":
      return { ok: false, error: "Keep at least one category: every collaboration needs one." };
    case "same":
      return { ok: true, message: "Nothing to change." };
    case "added":
      collaborationsChanged();
      return { ok: true, message: `“${to}” added.` };
    case "renamed":
      collaborationsChanged();
      return { ok: true, message: `Renamed to “${to}”.` };
    case "deleted":
      collaborationsChanged();
      return { ok: true, message: `“${from}” deleted.` };
  }
}

/* ------------------------------------------------------------- Schedule */

/**
 * The studio adds a work date to the agenda itself: only what a client's request form asks for (the days, name,
 * phone, address, notes and poses; see app/api/reservation/route.ts), saved already accepted. Unlike a visitor it
 * may pick any day, but a day that already has two accepted bookings is refused, as it is when a request is accepted.
 */
export async function addBookingAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  await requireAdmin();
  const name = field(formData, "name");
  const phone = field(formData, "phone");
  const address = field(formData, "address");
  const from = field(formData, "from");
  const to = field(formData, "to") || from;
  const notes = field(formData, "notes");
  const poses = [...new Set(formData.getAll("poses").map(String))];

  if (!name || name.length > 120) return { ok: false, error: "Enter the client's name (120 characters at most)." };
  if (!isValidPhone(phone)) return { ok: false, error: "Enter a valid phone number." };
  if (!isValidAddress(address)) return { ok: false, error: "Enter the address." };
  if (!parseISO(from) || !parseISO(to)) return { ok: false, error: "Choose the date." };
  if (to < from) return { ok: false, error: "The last day cannot come before the first." };
  const dates = rangeDays({ from, to });
  if (dates.length > MAX_BOOKING_DAYS) return { ok: false, error: `A booking covers ${MAX_BOOKING_DAYS} days at most.` };
  if (notes.length > 2000) return { ok: false, error: "The notes are too long (2,000 characters at most)." };
  if (poses.some((id) => !poseById(id))) return { ok: false, error: "One of the poses is not available any more." };

  // Like a visitor's request, it has no session type and no time: the studio agrees those with the client.
  const saved = await addReservation({ name, address, phone, sessionType: "", dates, timeSlot: "", poses, notes }, "confirmed");
  if (!saved.ok) {
    const list = formatShortDates(saved.dates);
    return {
      ok: false,
      error:
        saved.reason === "duplicate"
          ? `This phone number already has a booking or request for ${list}.`
          : `${list} already ${saved.dates.length === 1 ? "has" : "have"} two accepted bookings. Choose another date.`,
    };
  }
  refresh();
  return { ok: true, message: "Added to the agenda." };
}

/** Marks an accepted booking as done (or takes it back). Canceling one is `setReservationStatus` with "canceled". */
export async function setReservationDone(formData: FormData) {
  await requireAdmin();
  const id = field(formData, "id");
  const done = field(formData, "done") === "1";
  await mutateDb((db) => {
    const item = db.reservations.find((candidate) => candidate.id === id);
    if (item && item.status === "confirmed") item.done = done;
  });
  refresh();
}
