import "server-only";
import type { UploadRecord } from "../dashboard";
import { UPLOAD_SRC } from "../media-keys";
import { DatabaseError, db } from "../supabase";
import { rows } from "./util";

/**
 * The files (photographs and films) as the database knows them, and how the app addresses them. A file's row says where its
 * bytes are (`storage` and `key`); the address the pages use for it is made here, from the row, and nowhere else, so changing
 * where the bytes live changes this file, lib/uploads.ts and lib/media-keys.ts only.
 */

export type FileKind = "image" | "video";

export type FileRow = {
  id: string;
  /** private: a client's own work · public: the site's collaborations and gallery · static: the site's own library in /public. */
  storage: "private" | "public" | "static";
  key: string;
  kind: FileKind;
  name: string;
  content_type: string;
  size_bytes: number;
  poster_key: string | null;
  status: "pending" | "ready";
  created_at: string;
};

/** What to select for a file, in a select or inside an embedded one. */
export const FILE_COLUMNS = "id, storage, key, kind, name, content_type, size_bytes, poster_key, status, created_at";

/** Where a file is served from: a file of the library is at its own path; an upload is under /media (app/media/[file]/route.ts). */
export const fileSrc = (file: Pick<FileRow, "storage" | "key">): string => (file.storage === "static" ? file.key : `/media/${file.key}`);

/** A film's cover, when it has one. */
export const posterSrc = (file: Pick<FileRow, "poster_key">): string | undefined => (file.poster_key ? `/media/${file.poster_key}` : undefined);

/** A file as the studio's pages list it. */
export function toUploadRecord(file: FileRow): UploadRecord {
  const poster = posterSrc(file);
  return {
    id: file.id,
    src: fileSrc(file),
    kind: file.kind,
    name: file.name,
    size: Number(file.size_bytes),
    createdAt: new Date(file.created_at).toISOString(),
    ...(poster ? { poster } : {}),
  };
}

/** The files the studio uploaded among some rows (a file of the library is not an upload), each once. */
export function uploadsAmong(files: readonly (FileRow | null | undefined)[]): UploadRecord[] {
  const seen = new Map<string, UploadRecord>();
  for (const file of files) if (file && file.storage !== "static" && !seen.has(file.id)) seen.set(file.id, toUploadRecord(file));
  return [...seen.values()];
}

const staticName = (src: string) => {
  const last = src.slice(src.lastIndexOf("/") + 1);
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
};

/** The ids of library files, each made a row of its own the first time it is used. A file of the library has no upload: it is in /public. */
async function staticIds(srcs: readonly string[], kind: FileKind): Promise<Map<string, string>> {
  if (srcs.length === 0) return new Map();
  const find = async () => rows<{ id: string; key: string }>("find library files", await db().from("files").select("id, key").eq("storage", "static").in("key", [...srcs]));

  let found = await find();
  const have = new Set(found.map((row) => row.key));
  const missing = srcs.filter((src) => !have.has(src));
  if (missing.length > 0) {
    const inserted = await db()
      .from("files")
      .insert(missing.map((src) => ({ storage: "static", key: src, kind, name: staticName(src), status: "ready", ready_at: new Date().toISOString() })));
    // Someone else added the same file a moment ago: that is as good.
    if (inserted.error && inserted.error.code !== "23505") throw new DatabaseError("add library files", inserted.error);
    found = await find();
  }
  return new Map(found.map((row) => [row.key, row.id]));
}

/**
 * The ids behind the addresses a form sends, in the same order: a file of the library (`library` is the set of addresses the studio
 * may use) or an upload. Null when one of them is neither. Whether an upload is this client's own, finished, and of the right kind is
 * for the database to decide, when the work or collaboration is saved: it refuses what does not fit.
 */
export async function sourceIds(srcs: readonly string[], kind: FileKind, library: ReadonlySet<string>): Promise<string[] | null> {
  const wanted = await staticIds(srcs.filter((src) => library.has(src)), kind);
  const ids: string[] = [];
  for (const src of srcs) {
    const id = library.has(src) ? wanted.get(src) : UPLOAD_SRC.exec(src)?.[1];
    if (!id) return null;
    ids.push(id);
  }
  return ids;
}

/** How many bytes these files take together. */
export async function totalBytes(ids: readonly string[]): Promise<number> {
  if (ids.length === 0) return 0;
  return rows<{ size_bytes: number }>("measure files", await db().from("files").select("size_bytes").in("id", [...ids])).reduce((total, file) => total + Number(file.size_bytes), 0);
}

/** The size of each of these uploads, by its key. Asked in small groups: the keys go in the address of the request. */
export async function sizesByKey(keys: readonly string[]): Promise<Map<string, number>> {
  const sizes = new Map<string, number>();
  for (let start = 0; start < keys.length; start += 80) {
    const found = rows<{ key: string; size_bytes: number }>("measure files", await db().from("files").select("key, size_bytes").eq("status", "ready").in("key", keys.slice(start, start + 80)));
    for (const file of found) sizes.set(file.key, Number(file.size_bytes));
  }
  return sizes;
}
