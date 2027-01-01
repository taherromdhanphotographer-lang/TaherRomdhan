import "server-only";
import type { Pack } from "../packs-model";
import { db, must } from "../supabase";
import { isUuid } from "./util";

/** The packages of the home page (the `packs` table). */

/** The table is not there yet: supabase/migrations/…_packs.sql has not been run on this database. */
const MISSING_TABLE = new Set(["PGRST205", "42P01"]);

type PackRow = {
  id: string;
  name: string;
  /** The French columns are missing until supabase/migrations/…_packs_french.sql has been run. */
  name_fr?: string;
  description_fr?: string;
  features_fr?: string[];
  price_fr?: string;
  name_ar: string;
  description: string;
  description_ar: string;
  features: string[];
  features_ar: string[];
  price: string;
  price_ar: string;
  featured: boolean;
};

/** Every pack, in order. Null when the database has no table for them yet. */
export async function listPacks(): Promise<Pack[] | null> {
  const answer = await db()
    .from("packs")
    .select("*")
    .order("position");
  if (answer.error && MISSING_TABLE.has(answer.error.code)) return null;
  return ((must("read the packs", answer) ?? []) as PackRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    features: row.features,
    price: row.price,
    featured: row.featured,
    fr:
      row.name_fr === undefined
        ? null
        : { name: row.name_fr, description: row.description_fr ?? "", features: row.features_fr ?? [], price: row.price_fr ?? "" },
    ar: { name: row.name_ar, description: row.description_ar, features: row.features_ar, price: row.price_ar },
  }));
}

export type SaveOutcome = "saved" | "missing" | "full";

/** Adds a pack (empty id) or changes one. */
export async function savePack(id: string, pack: Omit<Pack, "id">, max: number): Promise<SaveOutcome> {
  if (id && !isUuid(id)) return "missing";
  const { fr, ar, ...words } = pack;
  const answer = must(
    "save a pack",
    await db().rpc("save_pack", {
      p_id: id || null,
      p_pack: {
        ...words,
        ...(fr && { name_fr: fr.name, description_fr: fr.description, features_fr: fr.features, price_fr: fr.price }),
        name_ar: ar.name, description_ar: ar.description, features_ar: ar.features, price_ar: ar.price,
      },
      p_max: max,
    }),
  ) as { ok: boolean; reason?: "missing" | "full" };
  return answer.ok ? "saved" : (answer.reason ?? "missing");
}

export async function deletePack(id: string): Promise<void> {
  if (isUuid(id)) must("delete a pack", await db().from("packs").delete().eq("id", id));
}

/** One place earlier (-1) or later (1). */
export async function movePack(id: string, step: -1 | 1): Promise<void> {
  if (isUuid(id)) must("move a pack", await db().rpc("move_pack", { p_id: id, p_step: step }));
}
