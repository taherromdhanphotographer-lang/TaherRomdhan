import "server-only";
import { unstable_cache } from "next/cache";
import type { Collaboration } from "./content";
import type { StoredCollaboration } from "./dashboard";
import { listCollabCategories, listCollaborations } from "./store/site";

/**
 * The collaborations shown on the public site. The studio edits them in the dashboard (add, change, delete, reorder), and they are
 * kept in the database (lib/store/site.ts). A new database starts with the site's own set: see lib/seed.ts.
 */

/** The cache tag the studio's actions expire after every change, so the public pages show it at once. */
export const COLLABORATIONS_TAG = "collaborations";

/** Their number on the page comes from their place in the list. */
export function withNumbers(list: StoredCollaboration[]): Collaboration[] {
  return list.map((entry, index) => ({ ...entry, number: String(index + 1).padStart(2, "0") }));
}

/** The categories for the public page's filters, in order. Cached and tagged like the collaborations. */
export const getCollabCategories: () => Promise<string[]> = unstable_cache(async () => listCollabCategories(), ["collab-categories"], {
  tags: [COLLABORATIONS_TAG],
});

/**
 * Every collaboration, in order, for the public pages. Cached (so those pages stay static and
 * instant) and tagged, so the studio's changes expire it. (`unstable_cache`, not `"use cache"`: the site
 * runs on Cloudflare Workers through OpenNext, which does not support Cache Components yet.)
 */
export const getCollaborations: () => Promise<Collaboration[]> = unstable_cache(
  async () => withNumbers((await listCollaborations()).collaborations),
  ["collaborations"],
  { tags: [COLLABORATIONS_TAG] },
);
