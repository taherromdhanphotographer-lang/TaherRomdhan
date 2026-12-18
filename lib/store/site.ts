import "server-only";
import type { Collaboration } from "../content";
import type { StoredGalleryCategory, UploadRecord } from "../dashboard";
import { db, must } from "../supabase";
import { moveWithin } from "../gallery-model";
import { FILE_COLUMNS, fileSrc, posterSrc, uploadsAmong, type FileRow } from "./files";
import { isUuid, rows } from "./util";

/** What the public site shows, and the studio edits: the collaborations (and their categories) and the gallery. */

/* ------------------------------------------------------------ Collaborations */

type CollabRow = {
  id: string;
  slug: string;
  partner: string;
  title: string;
  year: string;
  location: string;
  role: string;
  summary: string;
  story: string[];
  deliverables: string[];
  credits: { role: string; name: string }[];
  quote_text: string | null;
  quote_by: string | null;
  category: { id: string; name: string } | null;
  images: { position: number; alt: string; file: FileRow | null }[];
  videos: { position: number; title: string; file: FileRow | null }[];
};

const COLLAB_COLUMNS = `id, slug, partner, title, year, location, role, summary, story, deliverables, credits, quote_text, quote_by,
  category:collab_categories(id, name),
  images:collaboration_images(position, alt, file:files(${FILE_COLUMNS})),
  videos:collaboration_videos(position, title, file:files(${FILE_COLUMNS}))`;

/** A collaboration as the pages use it, without its number (that comes from its place in the list: see withNumbers in lib/collaborations.ts). */
export type CollabEntry = Omit<Collaboration, "number">;

function toCollab(row: CollabRow): CollabEntry {
  const images = [...row.images]
    .filter((image) => image.file)
    .sort((a, b) => a.position - b.position)
    .map((image) => ({ src: fileSrc(image.file!), alt: image.alt }));
  const videos = [...row.videos]
    .filter((film) => film.file)
    .sort((a, b) => a.position - b.position)
    .map((film) => ({ src: fileSrc(film.file!), title: film.title, poster: posterSrc(film.file!) }));
  const cover = images[0] ?? { src: "", alt: "" };
  return {
    slug: row.slug,
    partner: row.partner,
    title: row.title,
    category: row.category?.name ?? "",
    year: row.year,
    location: row.location,
    role: row.role,
    summary: row.summary,
    story: row.story,
    deliverables: row.deliverables,
    credits: row.credits,
    ...(row.quote_text !== null && row.quote_by !== null ? { quote: { text: row.quote_text, by: row.quote_by } } : {}),
    src: cover.src,
    alt: cover.alt,
    images,
    ...(videos.length > 0 ? { videos } : {}),
  };
}

/** Every collaboration in the order of the public page, and the files the studio uploaded into them. */
export async function listCollaborations(): Promise<{ collaborations: CollabEntry[]; uploads: UploadRecord[] }> {
  const found = rows<CollabRow>("read the collaborations", await db().from("collaborations").select(COLLAB_COLUMNS).order("position"));
  return {
    collaborations: found.map(toCollab),
    uploads: uploadsAmong(found.flatMap((row) => [...row.images.map((image) => image.file), ...row.videos.map((film) => film.file)])),
  };
}

/** The categories of the collaborations (without "All"), in the order they are shown. */
export async function listCollabCategories(): Promise<string[]> {
  return rows<{ name: string }>("read the categories", await db().from("collab_categories").select("name").order("position")).map((row) => row.name);
}

const idOfSlug = async (slug: string): Promise<string | null> => {
  const found = rows<{ id: string }>("find a collaboration", await db().from("collaborations").select("id").eq("slug", slug).limit(1));
  return found[0]?.id ?? null;
};

export type SaveCollabResult = { ok: true; slug: string } | { ok: false; reason: "no_category" | "no_images" | "file_unavailable" | "no_collab" };

/**
 * Adds a collaboration (`slug` null: its address is made from `slugBase`, with a number after it when that is taken) or changes the one
 * with that slug. Its photographs and films are file ids in order, cover first. One step in the database (save_collaboration): a new one
 * goes first in the list, and the files it no longer holds are deleted.
 */
export async function saveCollaboration(
  slug: string | null,
  slugBase: string,
  input: {
    title: string;
    partner: string;
    category: string;
    year: string;
    summary: string;
    images: { fileId: string; alt: string }[];
    videos: { fileId: string; title: string }[];
  },
): Promise<SaveCollabResult> {
  const categories = rows<{ id: string }>("find a category", await db().from("collab_categories").select("id").eq("name", input.category).limit(1));
  if (!categories[0]) return { ok: false, reason: "no_category" };

  const data = {
    title: input.title,
    partner: input.partner,
    category_id: categories[0].id,
    year: input.year,
    summary: input.summary,
    images: input.images.map((image) => ({ file_id: image.fileId, alt: image.alt })),
    videos: input.videos.map((film) => ({ file_id: film.fileId, title: film.title })),
  };

  if (slug !== null) {
    const id = await idOfSlug(slug);
    if (!id) return { ok: false, reason: "no_collab" };
    const result = must("save a collaboration", await db().rpc("save_collaboration", { p_id: id, p_data: data })) as { ok: true; slug: string } | { ok: false; reason: string };
    return result.ok ? { ok: true, slug: result.slug } : { ok: false, reason: result.reason as "no_category" | "no_images" | "file_unavailable" | "no_collab" };
  }

  // A new one: the first address that is free. Someone else may take it between the look and the save, so a refusal tries the next.
  const taken = new Set(rows<{ slug: string }>("read the addresses", await db().from("collaborations").select("slug")).map((row) => row.slug));
  let attempt = 0;
  for (;;) {
    let candidate = slugBase;
    for (let n = 2; taken.has(candidate); n++) candidate = `${slugBase}-${n}`;
    const result = must("save a collaboration", await db().rpc("save_collaboration", { p_id: null, p_data: { ...data, slug: candidate } })) as
      | { ok: true; slug: string }
      | { ok: false; reason: string };
    if (result.ok) return { ok: true, slug: result.slug };
    if (result.reason !== "slug_taken" || ++attempt >= 5) {
      return { ok: false, reason: (result.reason === "slug_taken" ? "no_collab" : result.reason) as "no_category" | "no_images" | "file_unavailable" | "no_collab" };
    }
    taken.add(candidate);
  }
}

export async function deleteCollaboration(slug: string): Promise<void> {
  const id = await idOfSlug(slug);
  if (id) must("delete a collaboration", await db().rpc("delete_collaboration", { p_id: id }));
}

/** Moves one collaboration a place up (-1) or down (1): the order is the order of the public page. */
export async function moveCollaboration(slug: string, by: -1 | 1): Promise<void> {
  const list = rows<{ id: string; slug: string }>("read the order", await db().from("collaborations").select("id, slug").order("position"));
  if (!moveWithin(list, list.findIndex((entry) => entry.slug === slug), by)) return;
  must("reorder the collaborations", await db().rpc("reorder_collaborations", { p_ids: list.map((entry) => entry.id) }));
}

/* -------------------------------------------------------------- Categories */

export type CategoryOutcome = "added" | "renamed" | "deleted" | "taken" | "full" | "missing" | "last" | "same" | { inside: number };

/** At most this many categories (the filters of the public page have to fit). */
export const MAX_COLLAB_CATEGORIES = 12;

/** Adds a category, last in the list. */
export async function addCollabCategory(name: string): Promise<CategoryOutcome> {
  const count = (await listCollabCategories()).length;
  if (count >= MAX_COLLAB_CATEGORIES) return "full";
  const answer = await db().from("collab_categories").insert({ name });
  if (answer.error?.code === "23505") return "taken";
  must("add a category", answer);
  return "added";
}

/** Renames a category: the collaborations in it follow, they point at the category and not at its name. */
export async function renameCollabCategory(from: string, to: string): Promise<CategoryOutcome> {
  if (to === from) return "same";
  const answer = await db().from("collab_categories").update({ name: to }).eq("name", from).select("id");
  if (answer.error?.code === "23505") return "taken";
  return rows<{ id: string }>("rename a category", answer).length > 0 ? "renamed" : "missing";
}

/** Deletes a category nothing is in. The last one stays: every collaboration needs one. */
export async function deleteCollabCategory(name: string): Promise<CategoryOutcome> {
  const found = rows<{ id: string }>("find a category", await db().from("collab_categories").select("id").eq("name", name).limit(1));
  if (!found[0]) return "missing";
  if ((await listCollabCategories()).length === 1) return "last";
  const inside = (await db().from("collaborations").select("id", { count: "exact", head: true }).eq("category_id", found[0].id)).count ?? 0;
  if (inside > 0) return { inside };
  const answer = await db().from("collab_categories").delete().eq("id", found[0].id);
  // A collaboration was added to it a moment ago.
  if (answer.error?.code === "23001" || answer.error?.code === "23503") return { inside: 1 };
  must("delete a category", answer);
  return "deleted";
}

/* ------------------------------------------------------------------ Gallery */

type GalleryRow = {
  id: string;
  name: string;
  projects: {
    id: string;
    title: string;
    position: number;
    images: { position: number; alt: string; file: FileRow | null }[];
  }[];
};

/** The gallery's categories, each with its projects, each with its photographs, all in order. */
export async function listGallery(): Promise<StoredGalleryCategory[]> {
  const found = rows<GalleryRow>(
    "read the gallery",
    await db()
      .from("gallery_categories")
      .select(`id, name, projects:gallery_projects(id, title, position, images:gallery_images(position, alt, file:files(${FILE_COLUMNS})))`)
      .order("position"),
  );
  return found.map((category) => ({
    id: category.id,
    name: category.name,
    projects: [...category.projects]
      .sort((a, b) => a.position - b.position)
      .map((project) => ({
        id: project.id,
        title: project.title,
        images: [...project.images]
          .filter((image) => image.file)
          .sort((a, b) => a.position - b.position)
          .map((image) => ({ src: fileSrc(image.file!), alt: image.alt })),
      })),
  }));
}

export type GalleryOutcome = "ok" | "duplicate" | "missing" | "full" | "no-category" | "photo";

/** Adds a category (no id), last in the list, or renames one. */
export async function saveGalleryCategory(id: string, name: string, limit: number): Promise<GalleryOutcome> {
  if (id) {
    if (!isUuid(id)) return "missing";
    const answer = await db().from("gallery_categories").update({ name }).eq("id", id).select("id");
    if (answer.error?.code === "23505") return "duplicate";
    return rows<{ id: string }>("rename a category", answer).length > 0 ? "ok" : "missing";
  }
  const count = (await db().from("gallery_categories").select("id", { count: "exact", head: true })).count ?? 0;
  if (count >= limit) return "full";
  const answer = await db().from("gallery_categories").insert({ name });
  if (answer.error?.code === "23505") return "duplicate";
  must("add a category", answer);
  return "ok";
}

export async function deleteGalleryCategory(id: string): Promise<void> {
  if (isUuid(id)) must("delete a category", await db().rpc("delete_gallery_category", { p_id: id }));
}

export async function moveGalleryCategory(id: string, by: -1 | 1): Promise<void> {
  const list = rows<{ id: string }>("read the order", await db().from("gallery_categories").select("id").order("position"));
  if (!moveWithin(list, list.findIndex((entry) => entry.id === id), by)) return;
  must("reorder the categories", await db().rpc("reorder_gallery_categories", { p_ids: list.map((entry) => entry.id) }));
}

/**
 * Adds a project (no id) at the end of a category, or changes one: its title, its photographs (file ids with their descriptions,
 * cover first) and the category it is in (a project moved to another category goes to the end of that one).
 */
export async function saveGalleryProject(input: {
  id: string;
  categoryId: string;
  title: string;
  images: { fileId: string; alt: string }[];
  projectLimit: number;
}): Promise<GalleryOutcome> {
  if (!isUuid(input.categoryId)) return "no-category";
  const target = rows<{ id: string }>("find a category", await db().from("gallery_categories").select("id").eq("id", input.categoryId).limit(1));
  if (!target[0]) return "no-category";

  const items = input.images.map((image) => ({ file_id: image.fileId, alt: image.alt }));
  const inTarget = async () => (await db().from("gallery_projects").select("id", { count: "exact", head: true }).eq("category_id", input.categoryId)).count ?? 0;

  if (input.id) {
    if (!isUuid(input.id)) return "missing";
    const current = rows<{ id: string; category_id: string }>("find a project", await db().from("gallery_projects").select("id, category_id").eq("id", input.id).limit(1));
    if (!current[0]) return "missing";
    const moving = current[0].category_id !== input.categoryId;
    if (moving && (await inTarget()) >= input.projectLimit) return "full";
    // Photographs first: if one is refused, the project is left exactly as it was.
    const replaced = must("save a project", await db().rpc("replace_gallery_images", { p_project: input.id, p_items: items })) as { ok: boolean };
    if (!replaced.ok) return "photo";
    must(
      "save a project",
      await db()
        .from("gallery_projects")
        .update({ title: input.title, ...(moving ? { category_id: input.categoryId, position: Date.now() * 1000 } : {}) })
        .eq("id", input.id),
    );
    return "ok";
  }

  if ((await inTarget()) >= input.projectLimit) return "full";
  const created = rows<{ id: string }>("add a project", await db().from("gallery_projects").insert({ category_id: input.categoryId, title: input.title }).select("id"));
  const replaced = must("add a project", await db().rpc("replace_gallery_images", { p_project: created[0].id, p_items: items })) as { ok: boolean };
  if (!replaced.ok) {
    // A photograph was refused: do not leave an empty project behind.
    must("undo a project", await db().from("gallery_projects").delete().eq("id", created[0].id));
    return "photo";
  }
  return "ok";
}

export async function deleteGalleryProject(id: string): Promise<void> {
  if (isUuid(id)) must("delete a project", await db().rpc("delete_gallery_project", { p_id: id }));
}

/** Moves a project a place up or down inside its category. */
export async function moveGalleryProject(id: string, by: -1 | 1): Promise<void> {
  if (!isUuid(id)) return;
  const current = rows<{ category_id: string }>("find a project", await db().from("gallery_projects").select("category_id").eq("id", id).limit(1));
  if (!current[0]) return;
  const list = rows<{ id: string }>("read the order", await db().from("gallery_projects").select("id").eq("category_id", current[0].category_id).order("position"));
  if (!moveWithin(list, list.findIndex((entry) => entry.id === id), by)) return;
  must("reorder the projects", await db().rpc("reorder_gallery_projects", { p_category: current[0].category_id, p_ids: list.map((entry) => entry.id) }));
}
