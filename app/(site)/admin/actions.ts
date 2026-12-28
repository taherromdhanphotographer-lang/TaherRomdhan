"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { MAX_BOOKING_DAYS, formatShortDates, parseISO, rangeDays } from "@/lib/availability";
import { requireAdmin } from "@/lib/auth";
import { COLLABORATIONS_TAG } from "@/lib/collaborations";
import { PHOTO_LIBRARY, VIDEO_LIBRARY } from "@/lib/content";
import { RESERVATION_STATUSES, STAGE_IDS, USERNAME_PATTERN, WORK_CATEGORIES, type StageId, type WorkCategory } from "@/lib/dashboard";
import { poseById } from "@/lib/poses";
import { isValidAddress, isValidPhone, tunisianPhone } from "@/lib/booking";
import { generateAccessCode, hashSecret, normalizeCode } from "@/lib/secrets";
import { createClientRecord, deleteClientRecord, setClientCode } from "@/lib/store/clients";
import { sourceIds, totalBytes } from "@/lib/store/files";
import { addReservation, setReservationDone as markReservationDone, updateReservationStatus } from "@/lib/store/reservations";
import {
  MAX_COLLAB_CATEGORIES,
  addCollabCategory,
  deleteCollabCategory,
  deleteCollaboration,
  listCollabCategories,
  moveCollaboration,
  renameCollabCategory,
  saveCollaboration,
  type CategoryOutcome,
} from "@/lib/store/site";
import { deleteWork, saveWork } from "@/lib/store/works";
import { purgeStorage } from "@/lib/uploads";
import { COLLAB_LIMITS, WORK_LIMITS, formatBytes } from "@/lib/upload-types";

/**
 * Everything the studio can change. Each action starts by checking that the caller is signed in as
 * the studio (`requireAdmin`), because an action is a public endpoint: hiding a button does not
 * protect it. Input is validated here, not trusted from the form.
 */

export type FormResult =
  | { ok: true; message: string; /** A new access code, shown to the studio once. */ code?: string; clientName?: string; clientUsername?: string; clientEmail?: string }
  | { ok: false; error: string }
  | null;

const PHOTO_SRC = new Set<string>(PHOTO_LIBRARY.map((photo) => photo.src));
const VIDEO_SRC = new Set<string>(VIDEO_LIBRARY.map((video) => video.src));
const NO_LIBRARY: ReadonlySet<string> = new Set();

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

/**
 * Adds a client: who they are (name, address, phone), the username they sign in with, and the name of their collaboration when
 * they are a collaborator. The access code that goes with the username is made here and returned once: only its hash is kept.
 */
export async function createClientAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  await requireAdmin();
  const name = field(formData, "name");
  const username = field(formData, "username").toLowerCase();
  const address = field(formData, "address");
  const phone = field(formData, "phone");
  // The name of the collaboration only counts when the client is marked as a collaborator.
  const isCollab = formData.get("isCollab") === "on";
  const collab = isCollab ? field(formData, "collab") : "";

  if (!name || name.length > 120) return { ok: false, error: "Enter the client's name." };
  if (!USERNAME_PATTERN.test(username)) {
    return { ok: false, error: "Choose a username of 3 to 32 characters: letters, numbers, dots, dashes or underscores." };
  }
  if (!isValidAddress(address)) return { ok: false, error: "Enter the client's address." };
  if (!isValidPhone(phone)) return { ok: false, error: "Enter a phone number, with the country code if it is abroad." };
  if (isCollab && (!collab || collab.length > 120)) return { ok: false, error: "Enter the name of the collaboration (120 characters at most)." };

  const code = generateAccessCode();
  const codeHash = hashSecret(normalizeCode(code));

  // A username is one person's: the same name in another case is the same name. (An older client's email can be typed in the same field.)
  const created = await createClientRecord({ name, username, address, phone, collab, codeHash });
  if (created === "taken") return { ok: false, error: "That username is already taken. Try another." };

  refresh();
  return { ok: true, message: "Client created.", code, clientName: name, clientUsername: username };
}

export async function resetClientCodeAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  await requireAdmin();
  const id = field(formData, "id");
  const code = generateAccessCode();
  const codeHash = hashSecret(normalizeCode(code));

  const client = await setClientCode(id, codeHash);
  if (!client) return { ok: false, error: "That client no longer exists." };

  // The old code stops working at once; signed-in sessions are unaffected until they expire.
  refresh();
  return { ok: true, message: "New access code created.", code, clientName: client.name, clientUsername: client.username ?? "", clientEmail: client.email };
}

/** Removes the client and every work and file that belongs to them. */
export async function deleteClientAction(formData: FormData) {
  await requireAdmin();
  await deleteClientRecord(field(formData, "id"));
  await purgeStorage();
  refresh();
}

/* --------------------------------------------------------------- Works */

/**
 * Creates a client's work (no `id`) or changes one (with its `id`): its title, the photographs and films in it (this work's own:
 * ones from the library, or ones the studio uploaded), the note, and where the job stands. `intent` is which button was pressed:
 * "done" delivers the work (it needs something in it), "reopen" takes a delivered work back to editing, and anything else just saves.
 */
export async function saveWorkAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  await requireAdmin();
  const id = field(formData, "id");
  const clientId = field(formData, "clientId");
  const title = field(formData, "title");
  const category = oneOf(field(formData, "category"), WORK_CATEGORIES as readonly WorkCategory[]);
  const shotOn = field(formData, "shotOn");
  const intent = field(formData, "intent");
  let stage = oneOf(field(formData, "stage"), STAGE_IDS as readonly StageId[]);
  if (intent === "done") stage = "delivered";
  else if (intent === "reopen" && stage === "delivered") stage = "editing";
  const note = field(formData, "note");
  const photos = [...new Set(formData.getAll("photos").map(String))];
  const videos = [...new Set(formData.getAll("videos").map(String))];

  if (!title || title.length > 120) return { ok: false, error: "Give the work a title (120 characters at most)." };
  if (!category) return { ok: false, error: "Choose a category." };
  if (!stage) return { ok: false, error: "Choose a stage." };
  if (!parseISO(shotOn)) return { ok: false, error: "Enter the date of the session." };
  if (note.length > 1500) return { ok: false, error: "The note is too long (1,500 characters at most)." };
  if (photos.length > WORK_LIMITS.photos) return { ok: false, error: `A work can hold ${WORK_LIMITS.photos} photographs at most.` };
  if (videos.length > WORK_LIMITS.films) return { ok: false, error: `A work can hold ${WORK_LIMITS.films} films at most.` };
  if (stage === "delivered" && photos.length + videos.length === 0) {
    return { ok: false, error: "Add at least one photograph or film: a work that is done cannot be empty." };
  }

  // A file is one from the library, or one the studio uploaded for this client. The database refuses another client's file,
  // one that is not finished, and one of the wrong kind, however the form was filled.
  const photoIds = await sourceIds(photos, "image", PHOTO_SRC);
  if (!photoIds) return { ok: false, error: "One of the photographs is not available. Upload it again." };
  const filmIds = await sourceIds(videos, "video", VIDEO_SRC);
  if (!filmIds) return { ok: false, error: "One of the films is not available. Upload it again." };

  if ((await totalBytes(filmIds)) > WORK_LIMITS.filmBytes) return { ok: false, error: `The films of a work can take ${formatBytes(WORK_LIMITS.filmBytes)} in all. Take one out.` };

  const outcome = await saveWork({ id: id || null, clientId, title, category, shotOn, stage, note, photos: photoIds, films: filmIds });
  if (!outcome.ok) {
    switch (outcome.reason) {
      case "no_client":
        return { ok: false, error: "That client no longer exists." };
      case "no_work":
        return { ok: false, error: "That work no longer exists." };
      case "photo_unavailable":
        return { ok: false, error: "One of the photographs is not available. Upload it again." };
      case "film_unavailable":
        return { ok: false, error: "One of the films is not available. Upload it again." };
      case "empty":
        return { ok: false, error: "Add at least one photograph or film: a work that is done cannot be empty." };
    }
  }

  // Files the work no longer holds are gone from the database: delete them from the disk too.
  await purgeStorage();
  refresh();
  return { ok: true, message: stage === "delivered" ? "Work marked as done." : id ? "Work saved." : "Work created." };
}

export async function deleteWorkAction(formData: FormData) {
  await requireAdmin();
  await deleteWork(field(formData, "id"));
  await purgeStorage();
  refresh();
}

/* ------------------------------------------------------- Collaborations */

const PHOTO_BY_SRC = new Map(PHOTO_LIBRARY.map((photo) => [photo.src, photo]));
const { photos: MAX_COLLAB_PHOTOS, films: MAX_COLLAB_VIDEOS } = COLLAB_LIMITS;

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
  // `expire: 0`: the cached list is dropped now, not served stale while it refreshes.
  revalidateTag(COLLABORATIONS_TAG, { expire: 0 });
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
  if (!category || !(await listCollabCategories()).includes(category)) return { ok: false, error: "Choose a category from the list." };
  if (!/^\d{4}$/.test(year)) return { ok: false, error: "Enter the year as four digits, for example 2026." };
  if (!summary || summary.length > 220) return { ok: false, error: "Add a short description (220 characters at most)." };
  if (sources.length === 0) return { ok: false, error: "Choose at least one photograph. The first one is the cover." };
  if (sources.length > MAX_COLLAB_PHOTOS) return { ok: false, error: "One of the selected photographs is not available." };
  if (filmSources.length > MAX_COLLAB_VIDEOS) return { ok: false, error: `Choose up to ${MAX_COLLAB_VIDEOS} films, from the files you uploaded.` };

  // A photograph is one from the library, or one the studio uploaded; a film is one it uploaded.
  const photoIds = await sourceIds(sources, "image", PHOTO_SRC);
  if (!photoIds) return { ok: false, error: "One of the selected photographs is not available." };
  const filmIds = await sourceIds(filmSources, "video", NO_LIBRARY);
  if (!filmIds) return { ok: false, error: `Choose up to ${MAX_COLLAB_VIDEOS} films, from the files you uploaded.` };

  // A photograph from the library has its own description. One that was uploaded has none, so the collaboration describes it.
  const images = sources.map((src, index) => ({ fileId: photoIds[index], alt: PHOTO_BY_SRC.get(src)?.alt ?? `${title} with ${partner}, photograph ${index + 1}` }));
  const videos = filmSources.map((_src, index) => ({ fileId: filmIds[index], title: `${title} with ${partner}, film${filmSources.length > 1 ? ` ${index + 1}` : ""}` }));

  // On the page a collaboration is known by its address (its slug), which the studio's lists use as its id.
  const outcome = await saveCollaboration(id || null, slugify(title), { title, partner, category, year, summary, images, videos });
  if (!outcome.ok) {
    switch (outcome.reason) {
      case "no_collab":
        return { ok: false, error: "That collaboration no longer exists." };
      case "no_category":
        return { ok: false, error: "Choose a category from the list." };
      case "no_images":
        return { ok: false, error: "Choose at least one photograph. The first one is the cover." };
      case "file_unavailable":
        return { ok: false, error: "One of the selected files is not available. Upload it again." };
    }
  }

  await purgeStorage();
  collaborationsChanged();
  return { ok: true, message: id ? "Collaboration updated." : "Collaboration added." };
}

export async function deleteCollaborationAction(formData: FormData) {
  await requireAdmin();
  await deleteCollaboration(field(formData, "id"));
  await purgeStorage();
  collaborationsChanged();
}

/** Moves one collaboration a place up or down: the order here is the order on the public page. */
export async function moveCollaborationAction(formData: FormData) {
  await requireAdmin();
  await moveCollaboration(field(formData, "id"), field(formData, "direction") === "up" ? -1 : 1);
  collaborationsChanged();
}

/* ------------------------------------------------------ Collab categories */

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

  let outcome: CategoryOutcome;
  if (intent === "add") outcome = await addCollabCategory(to);
  else if (intent === "rename") outcome = await renameCollabCategory(from, to);
  else if (intent === "delete") outcome = await deleteCollabCategory(from);
  else outcome = "missing";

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
  const phone = tunisianPhone(field(formData, "phone"));
  const address = field(formData, "address");
  const from = field(formData, "from");
  const to = field(formData, "to") || from;
  const notes = field(formData, "notes");
  const poses = [...new Set(formData.getAll("poses").map(String))];

  if (!name || name.length > 120) return { ok: false, error: "Enter the client's name (120 characters at most)." };
  if (!phone) return { ok: false, error: "Enter the 8-digit phone number." };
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
  await markReservationDone(field(formData, "id"), field(formData, "done") === "1");
  refresh();
}
