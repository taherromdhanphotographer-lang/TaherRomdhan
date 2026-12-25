import "server-only";
import { randomUUID } from "node:crypto";
import type { UploadRecord } from "./dashboard";
import { variantKey, type Variant } from "./media-keys";
import { abortMultipart, completeMultipart, deleteObjects, listParts, signedUrl, sizeOf, startMultipart, storageReady } from "./r2";
import { isUuid, rows } from "./store/util";
import { db, must } from "./supabase";
import { PART_BYTES, UPLOAD_TYPES, formatBytes, maxBytes, type UploadKind, type UploadScope } from "./upload-types";

/**
 * Photographs and films the studio uploads, kept in the private R2 bucket. The bytes never pass through this server: the browser
 * sends them to R2 itself, in pieces, with addresses signed here, and this file records them in the database (the `files` table).
 *
 *   start    the file is checked, its room is set aside, and it is recorded as pending. An upload of the same file that was
 *            interrupted is taken up again, and only the missing pieces are asked for.
 *   sign     addresses for some of its pieces.
 *   complete the pieces are checked and put together, and the file is ready.
 */

export type Fail = { ok: false; error: string; status: number };

const fail = (status: number, error: string): Fail => ({ ok: false, status, error });

export const NOT_SET_UP = fail(501, "Uploads are not available on this server yet: its storage is not set up.");

/** An interrupted upload can be taken up again for this long; R2 itself drops its pieces after the same time. */
const RESUME_DAYS = 7;

type PendingRow = {
  id: string;
  key: string;
  kind: UploadKind;
  name: string;
  content_type: string;
  size_bytes: number;
  status: "pending" | "ready";
  upload_id: string | null;
  poster_key: string | null;
};

const COLUMNS = "id, key, kind, name, content_type, size_bytes, status, upload_id, poster_key";

async function fileById(id: string): Promise<PendingRow | null> {
  if (!isUuid(id)) return null;
  const found = rows<PendingRow>("find a file", await db().from("files").select(COLUMNS).eq("id", id).neq("storage", "static").limit(1));
  return found[0] ?? null;
}

export type Started = { ok: true; id: string; partSize: number; parts: number; done: number[] };

export async function startUpload(input: { scope: UploadScope; type: string; name: string; size: number }): Promise<Started | Fail> {
  if (!storageReady()) return NOT_SET_UP;
  const mime = input.type.split(";")[0].trim().toLowerCase();
  const type = UPLOAD_TYPES[mime];
  if (!type) return fail(415, "That kind of file is not accepted. Use JPEG, PNG, WebP or AVIF photographs, and MP4, WebM or MOV films.");
  if (!Number.isSafeInteger(input.size) || input.size <= 0) return fail(400, "The file is empty.");
  const limit = maxBytes(type.kind, input.scope);
  if (input.size > limit) return fail(413, `That file is too big. ${type.kind === "video" ? "Films" : "Photographs"} can be up to ${formatBytes(limit)}.`);

  const owner = input.scope === "site" ? null : input.scope.client;
  const storage = owner === null ? "public" : "private";
  // Only the file's own name, never a path, and not too long to show.
  const name = input.name.replace(/\\/g, "/").split("/").pop()!.slice(0, 120) || `file.${type.ext}`;
  const parts = Math.ceil(input.size / PART_BYTES);

  // Uploads given up on long ago, or never saved into anything, stop taking room.
  if ((must("clear old uploads", await db().rpc("sweep_orphan_files", { p_older_than: `${RESUME_DAYS} days` })) as number) > 0) await purgeStorage();

  let earlier = db().from("files").select(COLUMNS).eq("status", "pending").eq("storage", storage).eq("name", name).eq("size_bytes", input.size).eq("content_type", mime);
  earlier = owner === null ? earlier.is("owner_client_id", null) : earlier.eq("owner_client_id", owner);
  for (const row of rows<PendingRow>("find an interrupted upload", await earlier.limit(1))) {
    const arrived = row.upload_id ? await listParts(row.key, row.upload_id) : null;
    if (arrived) return { ok: true, id: row.id, partSize: PART_BYTES, parts, done: arrived.map((part) => part.number) };
    must("drop a lost upload", await db().from("files").delete().eq("id", row.id));
  }

  const id = randomUUID();
  const key = `${owner === null ? "public" : `private/${owner}`}/${id}.${type.ext}`;
  const reserved = must(
    "reserve an upload",
    await db().rpc("reserve_file", { p_id: id, p_storage: storage, p_owner: owner, p_key: key, p_kind: type.kind, p_name: name, p_content_type: mime, p_size: input.size }),
  ) as { ok: true } | { ok: false; reason: "no_client" } | { ok: false; reason: "quota" | "full"; used: number; quota: number; requested: number };
  if (!reserved.ok) {
    if (reserved.reason === "no_client") return fail(404, "That client no longer exists.");
    const room = Math.max(reserved.quota - reserved.used, 0);
    if (reserved.reason === "full") return fail(413, `The storage is full: this file is ${formatBytes(reserved.requested)} and ${formatBytes(room)} is left. Delete old works to make room.`);
    return fail(413, `There is not enough room for this file: it is ${formatBytes(reserved.requested)} and the client has ${formatBytes(room)} left of ${formatBytes(reserved.quota)}.`);
  }

  try {
    const uploadId = await startMultipart(key, mime);
    must("remember an upload", await db().from("files").update({ upload_id: uploadId }).eq("id", id));
  } catch (error) {
    await db().from("files").delete().eq("id", id);
    throw error;
  }
  return { ok: true, id, partSize: PART_BYTES, parts, done: [] };
}

/** Signed addresses to send some pieces of an upload to. */
export async function signParts(id: string, numbers: number[]): Promise<{ ok: true; urls: Record<number, string> } | Fail> {
  const file = await fileById(id);
  if (!file || file.status !== "pending" || !file.upload_id) return fail(404, "That upload is not going on any more. Choose the file again.");
  const count = Math.ceil(Number(file.size_bytes) / PART_BYTES);
  const wanted = numbers.filter((n) => Number.isInteger(n) && n >= 1 && n <= count).slice(0, 20);
  const urls = await Promise.all(wanted.map(async (n) => [n, await signedUrl("PUT", file.key, { partNumber: String(n), uploadId: file.upload_id! })] as const));
  return { ok: true, urls: Object.fromEntries(urls) };
}

/** A signed address for a smaller copy of a file (a thumbnail, a preview, a film's cover). */
export async function signVariant(id: string, variant: Variant): Promise<{ ok: true; url: string } | Fail> {
  const file = await fileById(id);
  if (!file) return fail(404, "That file is not among the uploads.");
  return { ok: true, url: await signedUrl("PUT", variantKey(file.key, variant)) };
}

/** Records the cover of a film, once the browser has sent it. */
export async function savePoster(id: string): Promise<{ ok: true; poster: string } | Fail> {
  const file = await fileById(id);
  if (!file || file.kind !== "video") return fail(404, "That film is not among the uploads.");
  const key = variantKey(file.key, "poster");
  if ((await sizeOf(key)) === null) return fail(400, "The cover did not arrive.");
  must("save a cover", await db().from("files").update({ poster_key: key }).eq("id", id));
  return { ok: true, poster: `/media/${key}` };
}

export async function completeUpload(id: string): Promise<{ ok: true; upload: UploadRecord } | Fail> {
  const file = await fileById(id);
  if (!file) return fail(404, "That upload is not going on any more. Choose the file again.");
  const size = Number(file.size_bytes);
  const upload: UploadRecord = { id, src: `/media/${file.key}`, kind: file.kind, name: file.name, size, createdAt: new Date().toISOString() };
  if (file.status === "ready") return { ok: true, upload };

  const parts = file.upload_id ? await listParts(file.key, file.upload_id) : null;
  if (parts) {
    if (parts.reduce((total, part) => total + part.size, 0) !== size) return fail(409, "Some of the file did not arrive. Choose it again to send the rest.");
    await completeMultipart(file.key, file.upload_id!, parts);
  }
  // With no upload left, the file is either already together (a second try) or gone.
  if ((await sizeOf(file.key)) !== size) return fail(409, "The file did not arrive whole. Choose it again.");

  const has = async (variant: Variant) => ((await sizeOf(variantKey(file.key, variant))) === null ? null : variantKey(file.key, variant));
  const [thumb, preview] = file.kind === "image" ? await Promise.all([has("thumb"), has("preview")]) : [null, null];
  must("finish an upload", await db().rpc("finish_file", { p_id: id, p_size: size, p_thumb_key: thumb, p_preview_key: preview }));
  return { ok: true, upload };
}

/**
 * Deletes from the bucket the files the database no longer has. When a file's row goes (its work or collaboration was deleted, or it
 * was taken out of the only place that held it) its keys are queued in `storage_cleanup`; this empties the queue. Call it after
 * anything that can delete files. A failure here never fails what the studio was doing: the queue is still there for the next call.
 */
export async function purgeStorage(): Promise<void> {
  if (!storageReady()) return;
  try {
    for (let round = 0; round < 10; round++) {
      const queued = rows<{ id: number; key: string; upload_id: string | null }>(
        "read the cleanup queue",
        await db().from("storage_cleanup").select("id, key, upload_id").order("id").limit(500),
      );
      if (queued.length === 0) return;
      for (const entry of queued) if (entry.upload_id) await abortMultipart(entry.key, entry.upload_id);
      await deleteObjects([...new Set(queued.map((entry) => entry.key))]);
      must("empty the cleanup queue", await db().from("storage_cleanup").delete().in("id", queued.map((entry) => entry.id)));
    }
  } catch (error) {
    console.error("[uploads] could not clean up deleted files", error);
  }
}
