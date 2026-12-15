import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { GALLERY_CATEGORIES, GALLERY_ITEMS, type GalleryItem } from "./content";
import type { Db, StoredGalleryCategory } from "./dashboard";
import { readDb } from "./db";
import { defaultGallery, galleryView } from "./gallery-model";

/**
 * The "Selected Photographs" gallery on the home page. The studio edits it in the dashboard (categories,
 * the projects in each, the photographs in each project, and the order of all three), and it is kept with
 * the rest of its data (lib/db.ts). Until the studio first changes it, the starting set in lib/content.ts
 * is shown, so a new site is never empty.
 */

/** The cache tag the studio's actions expire after every change, so the home page shows it at once. */
export const GALLERY_TAG = "gallery";

/** The list as stored, or a copy of the starting set while the studio has not edited it yet. */
export function storedGallery(db: Db): StoredGalleryCategory[] {
  return db.gallery ?? defaultGallery(GALLERY_ITEMS, GALLERY_CATEGORIES);
}

/**
 * The tabs and the project cards for the public gallery. Cached (so the home page stays static and
 * instant) and tagged, so the studio's changes expire it.
 */
export async function getGallery(): Promise<{ categories: string[]; items: GalleryItem[] }> {
  "use cache";
  cacheTag(GALLERY_TAG);
  cacheLife("max");
  return galleryView(storedGallery(await readDb()));
}
