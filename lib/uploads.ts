import "server-only";
import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream, promises as fs } from "node:fs";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { UploadRecord } from "./dashboard";
import { isUuid, rows } from "./store/util";
import { db, must } from "./supabase";
import { MAX_BYTES, UPLOAD_TYPES as TYPES, formatBytes, type UploadScope } from "./upload-types";

/**
 * Photographs and films the studio uploads from its own computer. Each is recorded in the database (the `files` table: who owns it,
 * how big it is, whether it finished) and its bytes are kept in the `uploads` folder under `.data`, served from `/media/<file>`
 * (app/media/[file]/route.ts). Each has a random name, so the address cannot be guessed and one upload can never replace another.
 *
 * THE FOLDER IS FOR DEVELOPMENT. Serverless hosting (Cloudflare Workers, Vercel) has no disk that persists: there the bytes go to
 * Cloudflare R2 instead, and only this file and lib/store/files.ts change (the addresses the pages use are made in the latter).
 * Until then a Worker refuses uploads (HAS_DISK below), rather than "saving" a file into a temporary disk that is gone a moment later.
 */

/** False on Cloudflare Workers, which have no disk the files could be kept on. */
export const HAS_DISK = !(typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers");
export const NO_DISK_ERROR = "Uploads are not available on this server yet: it has no disk to keep the files on.";

/** The folder with the files the studio uploaded. */
export const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), ".data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");

/** The type a file is served as, from its extension. */
const SERVED_AS: Record<string, string> = Object.fromEntries(Object.entries(TYPES).map(([type, { ext }]) => [ext, type]));

/** "7f3c…-….jpg": a random id and a known extension, nothing else, so a file name from a request can never leave the folder. */
const FILE_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|avif|mp4|webm|mov)$/;

export type SaveResult = { ok: true; upload: UploadRecord } | { ok: false; error: string; status: number };

type Reserved =
  | { ok: true }
  | { ok: false; reason: "no_client" }
  | { ok: false; reason: "quota"; used: number; quota: number; requested: number };

/**
 * Keeps one uploaded file: the body of the request, written to disk as it arrives (a film is never held in memory), and recorded in the
 * database. Refuses a type that is not a photograph or film, a file that is too big, and, for a client's work, one that does not fit in
 * the room that client has left (50 GB unless the studio says otherwise). `scope` says whose it is: a client's own, or the site's.
 */
export async function saveUpload(input: {
  body: ReadableStream<Uint8Array> | null;
  /** The type the browser reports ("image/jpeg"). */
  type: string;
  /** The file's own name. */
  name: string;
  /** The size the request announced, when it did. */
  length: number | null;
  scope: UploadScope;
}): Promise<SaveResult> {
  if (!HAS_DISK) return { ok: false, status: 501, error: NO_DISK_ERROR };
  const mime = input.type.split(";")[0].trim().toLowerCase();
  const type = TYPES[mime];
  if (!type) return { ok: false, status: 415, error: "That kind of file is not accepted. Use JPEG, PNG, WebP or AVIF photographs, and MP4, WebM or MOV films." };
  const limit = MAX_BYTES[type.kind];
  const tooBig = { ok: false as const, status: 413, error: `That file is too big. ${type.kind === "video" ? "Films" : "Photographs"} can be up to ${formatBytes(limit)}.` };
  if (input.length !== null && input.length > limit) return tooBig;
  if (!input.body || input.length === 0) return { ok: false, status: 400, error: "The file is empty." };

  const owner = input.scope === "site" ? null : input.scope.client;
  // A client's room is reserved before the first byte arrives, so the size has to be known.
  if (owner !== null && input.length === null) return { ok: false, status: 411, error: "The file's size was not sent. Please try again." };

  const id = randomUUID();
  const file = `${id}.${type.ext}`;
  // Only the file's own name, never a path, and not too long to show.
  const name = path.basename(input.name.replace(/\\/g, "/")).slice(0, 120) || file;

  // The file is recorded as pending, with its size set aside against the client's room: two uploads starting together cannot both take the last of it.
  const reserved = must(
    "reserve an upload",
    await db().rpc("reserve_file", {
      p_id: id,
      p_storage: owner === null ? "public" : "private",
      p_owner: owner,
      p_key: file,
      p_kind: type.kind,
      p_name: name,
      p_content_type: mime,
      p_size: input.length ?? 0,
    }),
  ) as Reserved;
  if (!reserved.ok) {
    if (reserved.reason === "no_client") return { ok: false, status: 404, error: "That client no longer exists." };
    const room = Math.max(reserved.quota - reserved.used + reserved.requested, 0);
    return { ok: false, status: 413, error: `There is not enough room for this file: it is ${formatBytes(reserved.requested)} and the client has ${formatBytes(room)} left of ${formatBytes(reserved.quota)}.` };
  }

  const target = path.join(UPLOAD_DIR, file);
  const temporary = `${target}.part`;
  await fs.mkdir(UPLOAD_DIR, { recursive: true });

  let size = 0;
  let exceeded = false;
  // A client's file cannot be bigger than the room that was set aside for it.
  const allowed = owner !== null && input.length !== null ? Math.min(limit, input.length) : limit;
  const counter = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      size += chunk.length;
      if (size > allowed) {
        exceeded = true;
        done(new Error("too big"));
      } else done(null, chunk);
    },
  });

  const abandon = async () => {
    await fs.rm(temporary, { force: true });
    await fs.rm(target, { force: true });
    // The file's row goes too, which gives the client back the room set aside for it.
    await db().from("files").delete().eq("id", id);
  };

  try {
    await pipeline(Readable.fromWeb(input.body as import("node:stream/web").ReadableStream<Uint8Array>), counter, createWriteStream(temporary));
    if (size === 0) throw new Error("empty");
    await fs.rename(temporary, target);
  } catch {
    await abandon();
    return exceeded ? tooBig : { ok: false, status: 400, error: "The upload was interrupted. Please try again." };
  }

  try {
    must("finish an upload", await db().rpc("finish_file", { p_id: id, p_size: size }));
  } catch (error) {
    await abandon();
    throw error;
  }

  return { ok: true, upload: { id, src: `/media/${file}`, kind: type.kind, name, size, createdAt: new Date().toISOString() } };
}

/** The most a film's cover can be. A still of a film is tens of kilobytes as a JPEG; this is generous. */
const MAX_POSTER_BYTES = 2 * 1024 * 1024;

export type PosterResult = { ok: true; poster: string } | { ok: false; error: string; status: number };

/**
 * Keeps the cover (a JPEG still) of a film that was uploaded: the file goes in the uploads folder under a name of its own, and
 * the film's record points at it. A cover that was there before is replaced. The cover is held in memory, which is fine for
 * something this small; the limit is enforced as it arrives. Refuses anything that is not a JPEG, and a film that does not exist.
 */
export async function savePoster(input: { id: string; body: ReadableStream<Uint8Array> | null; type: string }): Promise<PosterResult> {
  if (!HAS_DISK) return { ok: false, status: 501, error: NO_DISK_ERROR };
  const notJpeg = { ok: false as const, status: 415, error: "A cover must be a JPEG picture." };
  if (input.type.split(";")[0].trim().toLowerCase() !== "image/jpeg") return notJpeg;
  if (!input.body) return { ok: false, status: 400, error: "The cover is empty." };

  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = input.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_POSTER_BYTES) {
      await reader.cancel();
      return { ok: false, status: 413, error: "That cover is too big." };
    }
    chunks.push(value);
  }
  const bytes = Buffer.concat(chunks);
  // The type is only what the browser says, so look at the file itself: a JPEG begins FF D8 FF.
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return notJpeg;

  const file = `${randomUUID()}.jpg`;
  const target = path.join(UPLOAD_DIR, file);
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  await fs.writeFile(target, bytes);

  // The cover belongs to a film that exists. (The id comes from the request: anything that is not an id is no film.)
  const films = isUuid(input.id)
    ? rows<{ poster_key: string | null }>("find a film", await db().from("files").select("poster_key").eq("id", input.id).eq("kind", "video").neq("storage", "static").limit(1))
    : [];
  if (films.length === 0) {
    await fs.rm(target, { force: true });
    return { ok: false, status: 404, error: "That film is not among the uploads." };
  }
  must("save a cover", await db().from("files").update({ poster_key: file }).eq("id", input.id));

  const poster = `/media/${file}`;
  // The cover it had before is no longer used by anything.
  const before = films[0].poster_key;
  if (before && FILE_NAME.test(before)) await fs.rm(path.join(UPLOAD_DIR, before), { force: true });
  return { ok: true, poster };
}

/**
 * Deletes from the disk the files the database no longer has. When a file's row goes (its work, project or client was deleted, or it
 * was taken out of the only place that held it) its keys are queued in `storage_cleanup`; this empties the queue. Call it after
 * anything that can delete files. A failure here never fails what the studio was doing: the queue is still there for the next call.
 */
export async function purgeStorage(): Promise<void> {
  try {
    const queued = rows<{ id: number; key: string }>("read the cleanup queue", await db().from("storage_cleanup").select("id, key").order("id").limit(500));
    if (queued.length === 0) return;
    for (const entry of queued) if (FILE_NAME.test(entry.key)) await fs.rm(path.join(UPLOAD_DIR, entry.key), { force: true });
    must("empty the cleanup queue", await db().from("storage_cleanup").delete().in("id", queued.map((entry) => entry.id)));
  } catch (error) {
    console.error("[uploads] could not clean up deleted files", error);
  }
}

const PUBLIC_DIR = path.join(process.cwd(), "public");

/**
 * Where the file behind a media address is on disk: an upload ("/media/<file>") or one of the site's own files ("/photos/…").
 * Null for any other address, or one that would leave those folders. Only addresses the studio's own data holds should
 * go through it (a client's photographs), never text from a request.
 */
export function mediaPath(src: string): string | null {
  if (src.startsWith("/media/")) {
    const file = src.slice("/media/".length);
    return FILE_NAME.test(file) ? path.join(UPLOAD_DIR, file) : null;
  }
  if (!src.startsWith("/") || src.includes("\0")) return null;
  let decoded = src;
  try {
    if (src.includes("%")) decoded = decodeURIComponent(src);
  } catch {
    return null;
  }
  const target = path.resolve(PUBLIC_DIR, `.${decoded}`);
  return target.startsWith(PUBLIC_DIR + path.sep) ? target : null;
}

export type OpenedUpload = { type: string; size: number; stream: ReadableStream<Uint8Array>; start: number; end: number };

/**
 * One uploaded file for `GET /media/<file>`: its type and size, and the bytes from `start` to `end` (the whole file, or the
 * part a `Range` header asked for: films need it to play and to be skipped through). Null when there is no such file.
 */
export async function openUpload(file: string, range: string | null): Promise<OpenedUpload | { rangeNotSatisfiable: number } | null> {
  if (!FILE_NAME.test(file)) return null;
  const target = path.join(UPLOAD_DIR, file);
  let size: number;
  try {
    const stats = await fs.stat(target);
    if (!stats.isFile()) return null;
    size = stats.size;
  } catch {
    return null;
  }

  let start = 0;
  let end = size - 1;
  const match = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
  if (match && (match[1] || match[2])) {
    if (match[1]) {
      start = Number(match[1]);
      if (match[2]) end = Math.min(Number(match[2]), size - 1);
    } else {
      // "bytes=-500": the last 500 bytes.
      start = Math.max(size - Number(match[2]), 0);
    }
    if (start > end || start >= size) return { rangeNotSatisfiable: size };
  }

  const type = SERVED_AS[file.slice(file.lastIndexOf(".") + 1)];
  const stream = Readable.toWeb(createReadStream(target, { start, end })) as ReadableStream<Uint8Array>;
  return { type, size, stream, start, end };
}
