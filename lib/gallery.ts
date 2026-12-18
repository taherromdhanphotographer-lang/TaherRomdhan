import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { GalleryItem } from "./content";
import { galleryView } from "./gallery-model";
import { listGallery } from "./store/site";

/**
 * The "Selected Photographs" gallery on the home page. The studio edits it in the dashboard (categories, the projects in each, the
 * photographs in each project, and the order of all three), and it is kept in the database (lib/store/site.ts). A new database
 * starts with the site's own set: see lib/seed.ts.
 */

/** The cache tag the studio's actions expire after every change, so the home page shows it at once. */
export const GALLERY_TAG = "gallery";

/**
 * The tabs and the project cards for the public gallery. Cached (so the home page stays static and
 * instant) and tagged, so the studio's changes expire it.
 */
export async function getGallery(): Promise<{ categories: string[]; items: GalleryItem[] }> {
  "use cache";
  cacheTag(GALLERY_TAG);
  cacheLife("max");
  return galleryView(await listGallery());
}
