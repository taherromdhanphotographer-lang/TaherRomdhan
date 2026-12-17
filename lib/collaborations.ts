import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { COLLABORATIONS, COLLAB_CATEGORIES, type Collaboration } from "./content";
import type { Db, StoredCollaboration } from "./dashboard";
import { readDb } from "./db";

/**
 * The collaborations shown on the public site. The studio edits them in the dashboard (add, change,
 * delete, reorder), and they are kept with the rest of its data (lib/db.ts). Until the studio first
 * changes them, the starting list in lib/content.ts is shown, so a new site is never empty.
 */

/** The cache tag the studio's actions expire after every change, so the public pages show it at once. */
export const COLLABORATIONS_TAG = "collaborations";

/** Their number on the page comes from their place in the list. */
export function withNumbers(list: StoredCollaboration[]): Collaboration[] {
  return list.map((entry, index) => ({ ...entry, number: String(index + 1).padStart(2, "0") }));
}

/** The list as stored, or a copy of the starting list while the studio has not edited it yet. */
export function storedCollaborations(db: Db): StoredCollaboration[] {
  return (
    db.collaborations ??
    COLLABORATIONS.map((entry) => {
      const stored: Partial<Collaboration> = { ...entry };
      delete stored.number;
      return stored as StoredCollaboration;
    })
  );
}

/** The categories as stored (without "All"), or the starting ones while the studio has not edited them yet. */
export function storedCollabCategories(db: Db): string[] {
  return db.collabCategories ?? COLLAB_CATEGORIES.filter((name) => name !== "All");
}

/** The categories for the public page's filters, in order. Cached and tagged like the collaborations. */
export async function getCollabCategories(): Promise<string[]> {
  "use cache";
  cacheTag(COLLABORATIONS_TAG);
  cacheLife("max");
  return storedCollabCategories(await readDb());
}

/**
 * Every collaboration, in order, for the public pages. Cached (so those pages stay static and
 * instant) and tagged, so the studio's changes expire it.
 */
export async function getCollaborations(): Promise<Collaboration[]> {
  "use cache";
  cacheTag(COLLABORATIONS_TAG);
  cacheLife("max");
  return withNumbers(storedCollaborations(await readDb()));
}
