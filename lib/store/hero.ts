import "server-only";
import { db, must } from "../supabase";
import { FILE_COLUMNS, fileSrc, type FileRow } from "./files";

/** The photographs the studio chose for the home page's hero wall (the `hero_images` table). */

/** The table is not there yet: supabase/migrations/…_hero_images.sql has not been run on this database. */
const MISSING_TABLE = new Set(["PGRST205", "42P01"]);

/** Their addresses, in order. Empty when none was chosen; null when the database has no table for them yet. */
export async function listHeroImages(): Promise<string[] | null> {
  const answer = await db().from("hero_images").select(`file:files(${FILE_COLUMNS})`).order("position");
  if (answer.error && MISSING_TABLE.has(answer.error.code)) return null;
  const found = (must("read the hero photographs", answer) ?? []) as unknown as { file: FileRow | null }[];
  return found.flatMap((row) => (row.file ? [fileSrc(row.file)] : []));
}

/** Replaces the chosen photographs (file ids, in order). False when one of them cannot be used. */
export async function saveHeroImages(fileIds: string[]): Promise<boolean> {
  return (must("save the hero photographs", await db().rpc("replace_hero_images", { p_ids: fileIds })) as { ok: boolean }).ok;
}
