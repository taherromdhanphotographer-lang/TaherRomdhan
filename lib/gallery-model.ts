import type { GalleryItem } from "./content";
import type { StoredGalleryCategory, StoredGalleryProject } from "./dashboard";

/**
 * The rules of the "Selected Photographs" gallery, with no server code in them: how the starting set
 * becomes the studio's own list, how the list is numbered and turned into what visitors see, and how
 * entries are moved. The dashboard's actions (app/admin/gallery-actions.ts) and the public read
 * (lib/gallery.ts) both build on this, and it can be tested on its own.
 */

/** The first tab of the gallery. It is added by the gallery itself, so no category may take its name. */
export const ALL_TAB = "All";

/** Limits. A category name is a tab label, so it is short; the others keep the page and the dialogs sane. */
export const CATEGORY_NAME_MAX = 24;
export const PROJECT_TITLE_MAX = 80;
export const MAX_CATEGORIES = 12;
export const MAX_PROJECTS = 40;
export const MAX_IMAGES = 24;

/** Collapses runs of spaces and trims, so "  Brand   campaign " is "Brand campaign". */
export const tidy = (value: string) => value.replace(/\s+/g, " ").trim();

/** Names are compared without regard to case: "portraits" is the same category as "Portraits". */
export const sameName = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

/** "Lumière du Matin" becomes "lumiere-du-matin". */
const slug = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/**
 * The starting set (lib/content.ts) as a studio list: one category per name, in the order given, each
 * with the projects of that name, in the order they come. The ids are made from the names, so they are
 * the same every time this runs: the dashboard can show the starting set and later act on it by id.
 * Everything is copied, so changing the result never touches the starting set.
 */
export function defaultGallery(items: readonly GalleryItem[], categoryNames: readonly string[]): StoredGalleryCategory[] {
  const used = new Set<string>();
  return categoryNames.map((name) => ({
    id: `category-${slug(name) || "untitled"}`,
    name,
    projects: items
      .filter((item) => item.category === name)
      .map((item) => {
        const base = `project-${slug(item.title) || "untitled"}`;
        let id = base;
        for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
        used.add(id);
        return { id, title: item.title, images: item.images.map(({ src, alt }) => ({ src, alt })) };
      }),
  }));
}

/** A project with the number it carries on its card (01, 02, … across the whole gallery). */
export type NumberedProject = StoredGalleryProject & { number: string };
export type NumberedCategory = Omit<StoredGalleryCategory, "projects"> & { projects: NumberedProject[] };

const pad = (n: number) => String(n).padStart(2, "0");

/** Numbers every project in the order of the dashboard: category by category, project by project. */
export function numberGallery(list: readonly StoredGalleryCategory[]): NumberedCategory[] {
  let n = 0;
  return list.map((category) => ({
    ...category,
    projects: category.projects.map((project) => ({ ...project, number: pad(++n) })),
  }));
}

/**
 * What the public gallery needs: the tabs (only categories that have something to show, in order)
 * and the projects as cards, numbered in that same order. A project without a photograph, or a
 * category without a project, is left out rather than shown empty.
 */
export function galleryView(list: readonly StoredGalleryCategory[]): { categories: string[]; items: GalleryItem[] } {
  const visible = list
    .map((category) => ({ ...category, projects: category.projects.filter((project) => project.images.length > 0) }))
    .filter((category) => category.projects.length > 0);

  return {
    categories: visible.map((category) => category.name),
    items: numberGallery(visible).flatMap((category) =>
      category.projects.map((project) => ({
        number: project.number,
        title: project.title,
        category: category.name,
        src: project.images[0].src,
        alt: project.images[0].alt,
        images: project.images,
      })),
    ),
  };
}

/** Swaps the entry at `index` with its neighbour (`-1` up, `1` down). False when it is already at that end. */
export function moveWithin<T>(list: T[], index: number, by: -1 | 1): boolean {
  const to = index + by;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return false;
  [list[index], list[to]] = [list[to], list[index]];
  return true;
}
