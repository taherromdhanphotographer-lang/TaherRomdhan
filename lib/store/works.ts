import "server-only";
import type { StageId, UploadRecord, WorkCategory, WorkRecord } from "../dashboard";
import { db, must } from "../supabase";
import { FILE_COLUMNS, fileSrc, uploadsAmong, type FileRow } from "./files";
import { isUuid, iso, rows } from "./util";

/** A client's works, with the photographs and films in them. Who may call these is decided by the callers (lib/dal.ts, the actions). */

type WorkRow = {
  id: string;
  client_id: string;
  title: string;
  category: string;
  shot_on: string;
  stage: StageId;
  note: string;
  delivered_on: string | null;
  created_at: string;
  work_files: Entry[];
};

type Entry = { work_id: string; position: number; file: FileRow | null };

const COLUMNS = `id, client_id, title, category, shot_on, stage, note, delivered_on, created_at`;

/**
 * Puts its files into each work. They are read on their own, a page at a time: the database answers with 1,000 rows at most,
 * and one work can hold more than that.
 */
async function withFiles(found: Omit<WorkRow, "work_files">[]): Promise<WorkRow[]> {
  const works = new Map<string, WorkRow>(found.map((work) => [work.id, { ...work, work_files: [] }]));
  const ids = [...works.keys()];
  for (let start = 0; start < ids.length; start += 100) {
    for (let from = 0; ; ) {
      const page = rows<Entry>(
        "read the files of works",
        await db()
          .from("work_files")
          .select(`work_id, position, file:files(${FILE_COLUMNS})`)
          .in("work_id", ids.slice(start, start + 100))
          .order("work_id")
          .order("position")
          .range(from, from + 999),
      );
      if (page.length === 0) break;
      for (const entry of page) works.get(entry.work_id)?.work_files.push(entry);
      from += page.length;
      if (page.length < 1000) break;
    }
  }
  return [...works.values()];
}

function toRecord(row: WorkRow): WorkRecord {
  // Photographs and films share one numbering (the photographs first), so the order of each is its position's.
  const ordered = [...row.work_files].filter((entry) => entry.file).sort((a, b) => a.position - b.position);
  return {
    id: row.id,
    clientId: row.client_id,
    title: row.title,
    category: row.category as WorkCategory,
    shotOn: row.shot_on,
    stage: row.stage,
    note: row.note,
    photos: ordered.filter((entry) => entry.file!.kind === "image").map((entry) => fileSrc(entry.file!)),
    videos: ordered.filter((entry) => entry.file!.kind === "video").map((entry) => fileSrc(entry.file!)),
    createdAt: iso(row.created_at),
    deliveredOn: row.delivered_on,
  };
}

/** The works of one client, the newest session first. */
export async function worksOfClient(clientId: string): Promise<WorkRecord[]> {
  if (!isUuid(clientId)) return [];
  const found = rows<WorkRow>("read a client's works", await db().from("works").select(COLUMNS).eq("client_id", clientId).order("shot_on", { ascending: false }).order("created_at", { ascending: false }));
  return (await withFiles(found)).map(toRecord);
}

/** One work of one client, or null: someone else's work is not found, as if it did not exist. */
export async function workOfClient(clientId: string, id: string): Promise<WorkRecord | null> {
  if (!isUuid(clientId) || !isUuid(id)) return null;
  const found = rows<WorkRow>("read a work", await db().from("works").select(COLUMNS).eq("id", id).eq("client_id", clientId).limit(1));
  return found[0] ? toRecord((await withFiles(found))[0]) : null;
}

/** Every work of every client, and the files the studio uploaded into them (their names, sizes and film covers). */
export async function allWorks(): Promise<{ works: WorkRecord[]; uploads: UploadRecord[] }> {
  const listed = rows<WorkRow>("read the works", await db().from("works").select(COLUMNS).order("shot_on", { ascending: false }).order("created_at", { ascending: false }));
  const found = await withFiles(listed);
  return { works: found.map(toRecord), uploads: uploadsAmong(found.flatMap((row) => row.work_files.map((entry) => entry.file))) };
}

export type SaveWorkResult =
  | { ok: true; id: string }
  | { ok: false; reason: "no_client" | "no_work" | "photo_unavailable" | "film_unavailable" | "empty" };

/** Creates a work (no id) or changes one, with its photographs and films (file ids, in order), in one step. See save_work in supabase/migrations. */
export async function saveWork(input: {
  id: string | null;
  clientId: string;
  title: string;
  category: string;
  shotOn: string;
  stage: StageId;
  note: string;
  photos: string[];
  films: string[];
}): Promise<SaveWorkResult> {
  if (!isUuid(input.clientId)) return { ok: false, reason: "no_client" };
  if (input.id !== null && !isUuid(input.id)) return { ok: false, reason: "no_work" };
  const answer = await db().rpc("save_work", {
    p_id: input.id,
    p_client_id: input.clientId,
    p_title: input.title,
    p_category: input.category,
    p_shot_on: input.shotOn,
    p_stage: input.stage,
    p_note: input.note,
    p_photos: input.photos,
    p_films: input.films,
  });
  return must("save a work", answer) as SaveWorkResult;
}

/** Deletes a work, and the files only it held. */
export async function deleteWork(id: string): Promise<void> {
  if (!isUuid(id)) return;
  must("delete a work", await db().rpc("delete_work", { p_id: id }));
}
