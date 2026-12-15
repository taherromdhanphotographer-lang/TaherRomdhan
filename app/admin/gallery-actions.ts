"use server";

import { revalidatePath, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { PHOTO_LIBRARY } from "@/lib/content";
import type { Db, StoredGalleryCategory } from "@/lib/dashboard";
import { mutateDb, newId } from "@/lib/db";
import { GALLERY_TAG, storedGallery } from "@/lib/gallery";
import {
  ALL_TAB,
  CATEGORY_NAME_MAX,
  MAX_CATEGORIES,
  MAX_IMAGES,
  MAX_PROJECTS,
  PROJECT_TITLE_MAX,
  moveWithin,
  sameName,
  tidy,
} from "@/lib/gallery-model";
import type { FormResult } from "./actions";

/**
 * Everything the studio can change in the "Selected Photographs" gallery: its categories, the projects in
 * each, and the photographs in each project. Like every action, each one starts by checking that the
 * caller is signed in as the studio, and validates its input instead of trusting the form.
 *
 * Until the studio first changes the gallery, the starting set (lib/content.ts) is shown. A change works
 * on a copy of it and keeps that copy only if the change goes through, so a refused change leaves nothing behind.
 */

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();
const PHOTO_BY_SRC = new Map(PHOTO_LIBRARY.map((photo) => [photo.src, photo]));

/** The list to change: the studio's own, or a copy of the starting set. Save it with `db.gallery = list` once the change is good. */
const working = (db: Db): StoredGalleryCategory[] => db.gallery ?? storedGallery(db);

/** The home page reads the gallery through a cache tagged with this name: expire it, so it shows the change at once. */
function galleryChanged() {
  updateTag(GALLERY_TAG);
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

  const outcome = await mutateDb((db) => {
    const list = working(db);
    if (list.some((category) => category.id !== id && sameName(category.name, name))) return "duplicate" as const;
    if (id) {
      const category = list.find((candidate) => candidate.id === id);
      if (!category) return "missing" as const;
      category.name = name;
    } else {
      if (list.length >= MAX_CATEGORIES) return "full" as const;
      list.push({ id: newId(), name, projects: [] });
    }
    db.gallery = list;
    return "ok" as const;
  });

  if (outcome === "duplicate") return { ok: false, error: "There is already a category with that name." };
  if (outcome === "missing") return { ok: false, error: "That category no longer exists." };
  if (outcome === "full") return { ok: false, error: `The gallery has room for ${MAX_CATEGORIES} categories. Delete one first.` };

  galleryChanged();
  return { ok: true, message: id ? "Category renamed." : "Category added." };
}

/** Deletes a category together with its projects. The photo files themselves are not touched. */
export async function deleteGalleryCategoryAction(formData: FormData) {
  await requireAdmin();
  const id = field(formData, "id");
  await mutateDb((db) => {
    db.gallery = working(db).filter((category) => category.id !== id);
  });
  galleryChanged();
}

/** Moves a category a place left or right: the order here is the order of the gallery's tabs. */
export async function moveGalleryCategoryAction(formData: FormData) {
  await requireAdmin();
  const id = field(formData, "id");
  const by = field(formData, "direction") === "up" ? -1 : 1;
  await mutateDb((db) => {
    const list = working(db);
    if (moveWithin(list, list.findIndex((category) => category.id === id), by)) db.gallery = list;
  });
  galleryChanged();
}

/* -------------------------------------------------------------- Projects */

/**
 * Adds a project (no `id`) to a category, or changes one (with its `id`): its title, its photographs,
 * and the category it is in. A new project goes at the end of its category, so the numbers of the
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
  if (sources.length === 0) return { ok: false, error: "Choose at least one photograph. The first one is the cover." };
  if (sources.length > MAX_IMAGES || sources.some((src) => !PHOTO_BY_SRC.has(src))) {
    return { ok: false, error: "One of the selected photographs is not available." };
  }

  const images = sources.map((src) => {
    const photo = PHOTO_BY_SRC.get(src)!;
    return { src: photo.src, alt: photo.alt };
  });

  const outcome = await mutateDb((db) => {
    const list = working(db);
    const target = list.find((category) => category.id === categoryId);
    if (!target) return "no-category" as const;

    if (id) {
      const from = list.find((category) => category.projects.some((project) => project.id === id));
      const project = from?.projects.find((candidate) => candidate.id === id);
      if (!from || !project) return "missing" as const;
      if (from !== target) {
        if (target.projects.length >= MAX_PROJECTS) return "full" as const;
        from.projects = from.projects.filter((candidate) => candidate !== project);
        target.projects.push(project);
      }
      project.title = title;
      project.images = images;
    } else {
      if (target.projects.length >= MAX_PROJECTS) return "full" as const;
      target.projects.push({ id: newId(), title, images });
    }

    db.gallery = list;
    return "ok" as const;
  });

  if (outcome === "no-category") return { ok: false, error: "That category no longer exists." };
  if (outcome === "missing") return { ok: false, error: "That project no longer exists." };
  if (outcome === "full") return { ok: false, error: `A category has room for ${MAX_PROJECTS} projects.` };

  galleryChanged();
  return { ok: true, message: id ? "Project updated." : "Project added." };
}

/** Deletes a project. The photo files themselves are not touched. */
export async function deleteGalleryProjectAction(formData: FormData) {
  await requireAdmin();
  const id = field(formData, "id");
  await mutateDb((db) => {
    const list = working(db);
    for (const category of list) {
      category.projects = category.projects.filter((project) => project.id !== id);
    }
    db.gallery = list;
  });
  galleryChanged();
}

/** Moves a project a place up or down inside its category: the order here is the order on the site. */
export async function moveGalleryProjectAction(formData: FormData) {
  await requireAdmin();
  const id = field(formData, "id");
  const by = field(formData, "direction") === "up" ? -1 : 1;
  await mutateDb((db) => {
    const list = working(db);
    const category = list.find((candidate) => candidate.projects.some((project) => project.id === id));
    if (category && moveWithin(category.projects, category.projects.findIndex((project) => project.id === id), by)) {
      db.gallery = list;
    }
  });
  galleryChanged();
}
