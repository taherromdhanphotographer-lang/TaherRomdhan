import "server-only";
import { unstable_cache } from "next/cache";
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
 * instant) and tagged, so the studio's changes expire it. (`unstable_cache`, not `"use cache"`: the site
 * runs on Cloudflare Workers through OpenNext, which does not support Cache Components yet.)
 */
export const getGallery: () => Promise<{ categories: string[]; items: GalleryItem[] }> = unstable_cache(
  async () => galleryView(await listGallery()),
  ["gallery"],
  { tags: [GALLERY_TAG] },
);
