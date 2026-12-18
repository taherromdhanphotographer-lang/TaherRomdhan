import "server-only";
import { cacheLife, cacheTag } from "next/cache";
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
export async function getCollabCategories(): Promise<string[]> {
  "use cache";
  cacheTag(COLLABORATIONS_TAG);
  cacheLife("max");
  return listCollabCategories();
}

/**
 * Every collaboration, in order, for the public pages. Cached (so those pages stay static and
 * instant) and tagged, so the studio's changes expire it.
 */
export async function getCollaborations(): Promise<Collaboration[]> {
  "use cache";
  cacheTag(COLLABORATIONS_TAG);
  cacheLife("max");
  return withNumbers((await listCollaborations()).collaborations);
}
