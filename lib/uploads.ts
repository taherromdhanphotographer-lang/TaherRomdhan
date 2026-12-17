import "server-only";
import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream, promises as fs } from "node:fs";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { UploadRecord } from "./dashboard";
import { DATA_DIR, mutateDb } from "./db";
import { MAX_BYTES, UPLOAD_TYPES as TYPES } from "./upload-types";

/**
 * Photographs and films the studio uploads from its own computer (the Collaborations page). The files are kept in
 * the `uploads` folder next to the data file, and served from `/media/<file>` (app/media/[file]/route.ts). Each has
 * a random name, so the address cannot be guessed and one upload can never replace another.
 *
 * Like the data file (lib/db.ts) this needs a disk that persists: on serverless hosting, keep the files in a bucket
 * instead, and change `saveUpload` and `openUpload`; nothing else touches the folder.
 */

export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");

/** The type a file is served as, from its extension. */
const SERVED_AS: Record<string, string> = Object.fromEntries(Object.entries(TYPES).map(([type, { ext }]) => [ext, type]));

/** "7f3c…-….jpg": a random id and a known extension, nothing else, so a file name from a request can never leave the folder. */
const FILE_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|avif|mp4|webm|mov)$/;

export type SaveResult = { ok: true; upload: UploadRecord } | { ok: false; error: string; status: number };

/**
 * Keeps one uploaded file: the body of the request, written to disk as it arrives (a film is never held in memory),
 * and recorded in the studio's data. Refuses a type that is not a photograph or film, and a file that is too big.
 */
export async function saveUpload(input: {
  body: ReadableStream<Uint8Array> | null;
  /** The type the browser reports ("image/jpeg"). */
  type: string;
  /** The file's own name. */
  name: string;
  /** The size the request announced, when it did. */
  length: number | null;
}): Promise<SaveResult> {
  const type = TYPES[input.type.split(";")[0].trim().toLowerCase()];
  if (!type) return { ok: false, status: 415, error: "That kind of file is not accepted. Use JPEG, PNG, WebP or AVIF photographs, and MP4, WebM or MOV films." };
  const limit = MAX_BYTES[type.kind];
  const tooBig = { ok: false as const, status: 413, error: `That file is too big. ${type.kind === "video" ? "Films" : "Photographs"} can be up to ${Math.round(limit / 1024 / 1024)} MB.` };
  if (input.length !== null && input.length > limit) return tooBig;
  if (!input.body || input.length === 0) return { ok: false, status: 400, error: "The file is empty." };

  const id = randomUUID();
  const file = `${id}.${type.ext}`;
  const target = path.join(UPLOAD_DIR, file);
  const temporary = `${target}.part`;
  await fs.mkdir(UPLOAD_DIR, { recursive: true });

  let size = 0;
  let exceeded = false;
  const counter = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      size += chunk.length;
      if (size > limit) {
        exceeded = true;
        done(new Error("too big"));
      } else done(null, chunk);
    },
  });

  try {
    await pipeline(Readable.fromWeb(input.body as import("node:stream/web").ReadableStream<Uint8Array>), counter, createWriteStream(temporary));
    if (size === 0) throw new Error("empty");
    await fs.rename(temporary, target);
  } catch {
    await fs.rm(temporary, { force: true });
    return exceeded ? tooBig : { ok: false, status: 400, error: "The upload was interrupted. Please try again." };
  }

  const upload: UploadRecord = {
    id,
    src: `/media/${file}`,
    kind: type.kind,
    // Only the file's own name, never a path, and not too long to show.
    name: path.basename(input.name.replace(/\\/g, "/")).slice(0, 120) || file,
    size,
    createdAt: new Date().toISOString(),
  };
  await mutateDb((db) => {
    (db.uploads ??= []).unshift(upload);
  });
  return { ok: true, upload };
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
