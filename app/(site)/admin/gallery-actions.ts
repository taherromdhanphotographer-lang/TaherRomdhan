"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { PHOTO_LIBRARY } from "@/lib/content";
import { GALLERY_TAG } from "@/lib/gallery";
import {
  ALL_TAB,
  CATEGORY_NAME_MAX,
  MAX_CATEGORIES,
  MAX_IMAGES,
  MAX_PROJECTS,
  PROJECT_TITLE_MAX,
  sameName,
  tidy,
} from "@/lib/gallery-model";
import { sourceIds } from "@/lib/store/files";
import { deleteGalleryCategory, deleteGalleryProject, moveGalleryCategory, moveGalleryProject, saveGalleryCategory, saveGalleryProject } from "@/lib/store/site";
import { purgeStorage } from "@/lib/uploads";
import type { FormResult } from "./actions";

/**
 * Everything the studio can change in the "Selected Photographs" gallery: its categories, the projects in
 * each, and the photographs in each project. Like every action, each one starts by checking that the
 * caller is signed in as the studio, and validates its input instead of trusting the form.
 */

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();
const PHOTO_BY_SRC = new Map(PHOTO_LIBRARY.map((photo) => [photo.src, photo]));
const PHOTO_SRC = new Set(PHOTO_BY_SRC.keys());

/** The home page reads the gallery through a cache tagged with this name: expire it, so it shows the change at once. */
function galleryChanged() {
  // `expire: 0`: the cached gallery is dropped now, not served stale while it refreshes.
  revalidateTag(GALLERY_TAG, { expire: 0 });
  revalidatePath("/admin", "layout");
}

/* ------------------------------------------------------------ Categories */

/** Adds a category (no `id`) or renames one (with its `id`). */
export async function saveGalleryCategoryAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  await requireAdmin();
  const id = field(formData, "id");
  const name = tidy(field(formData, "name"));

  if (!name || name.length > CATEGORY_NAME_MAX) {
    return { ok: false, error: `Give the category a name (${CATEGORY_NAME_MAX} characters at most).` };
  }
  if (sameName(name, ALL_TAB)) {
    return { ok: false, error: "“All” is added to the gallery automatically. Choose another name." };
  }

  const outcome = await saveGalleryCategory(id, name, MAX_CATEGORIES);

  if (outcome === "duplicate") return { ok: false, error: "There is already a category with that name." };
  if (outcome === "missing") return { ok: false, error: "That category no longer exists." };
  if (outcome === "full") return { ok: false, error: `The gallery has room for ${MAX_CATEGORIES} categories. Delete one first.` };

  galleryChanged();
  return { ok: true, message: id ? "Category renamed." : "Category added." };
}

/** Deletes a category together with its projects, and the photographs only they held. */
export async function deleteGalleryCategoryAction(formData: FormData) {
  await requireAdmin();
  await deleteGalleryCategory(field(formData, "id"));
  await purgeStorage();
  galleryChanged();
}

/** Moves a category a place left or right: the order here is the order of the gallery's tabs. */
export async function moveGalleryCategoryAction(formData: FormData) {
  await requireAdmin();
  await moveGalleryCategory(field(formData, "id"), field(formData, "direction") === "up" ? -1 : 1);
  galleryChanged();
}

/* -------------------------------------------------------------- Projects */

/**
 * Adds a project (no `id`) to a category, or changes one (with its `id`): its title, its photographs
 * (each project has its own: from the library, or uploaded), and the category it is in. A new project goes at the end of its category, so the numbers of the
 * others on the site stay as they are; a project moved to another category goes to the end of that one.
 */
export async function saveGalleryProjectAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  await requireAdmin();
  const id = field(formData, "id");
  const categoryId = field(formData, "categoryId");
  const title = tidy(field(formData, "title"));
  const sources = [...new Set(formData.getAll("photos").map(String))];

  if (!title || title.length > PROJECT_TITLE_MAX) {
    return { ok: false, error: `Give the project a title (${PROJECT_TITLE_MAX} characters at most).` };
  }
  if (!categoryId) return { ok: false, error: "Choose a category." };
  if (sources.length === 0) return { ok: false, error: "Add at least one photograph. The first one is the cover." };
  if (sources.length > MAX_IMAGES) return { ok: false, error: `A project can show ${MAX_IMAGES} photographs at most.` };

  // A photograph is one from the library, or one the studio uploaded for the site.
  const fileIds = await sourceIds(sources, "image", PHOTO_SRC);
  if (!fileIds) return { ok: false, error: "One of the selected photographs is not available." };
  // A photograph from the library has its own description. One that was uploaded has none, so the project describes it.
  const images = sources.map((src, index) => ({ fileId: fileIds[index], alt: PHOTO_BY_SRC.get(src)?.alt ?? `${title}, photograph ${index + 1}` }));

  const outcome = await saveGalleryProject({ id, categoryId, title, images, projectLimit: MAX_PROJECTS });

  if (outcome === "photo") return { ok: false, error: "One of the selected photographs is not available." };
  if (outcome === "no-category") return { ok: false, error: "That category no longer exists." };
  if (outcome === "missing") return { ok: false, error: "That project no longer exists." };
  if (outcome === "full") return { ok: false, error: `A category has room for ${MAX_PROJECTS} projects.` };

  await purgeStorage();
  galleryChanged();
  return { ok: true, message: id ? "Project updated." : "Project added." };
}

/** Deletes a project, and the photographs only it held. */
export async function deleteGalleryProjectAction(formData: FormData) {
  await requireAdmin();
  await deleteGalleryProject(field(formData, "id"));
  await purgeStorage();
  galleryChanged();
}

/** Moves a project a place up or down inside its category: the order here is the order on the site. */
export async function moveGalleryProjectAction(formData: FormData) {
  await requireAdmin();
  await moveGalleryProject(field(formData, "id"), field(formData, "direction") === "up" ? -1 : 1);
  galleryChanged();
}
