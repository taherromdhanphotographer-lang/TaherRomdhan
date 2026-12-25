/**
 * What the studio can upload, and how big and how many. No server code in here, so the upload forms in the browser and the
 * server apply the same rules: the form tells the studio at once, and the server does not trust it.
 */

export type UploadKind = "image" | "video";

/** Whose a file is: one client's own work (the studio uploads it for them), or a collaboration on the public site ("site"). */
export type UploadScope = { client: string } | "site";

/** The type the browser reports for a file, the extension it is kept under, and what it is. */
export const UPLOAD_TYPES: Record<string, { ext: string; kind: UploadKind }> = {
  "image/jpeg": { ext: "jpg", kind: "image" },
  "image/png": { ext: "png", kind: "image" },
  "image/webp": { ext: "webp", kind: "image" },
  "image/avif": { ext: "avif", kind: "image" },
  "video/mp4": { ext: "mp4", kind: "video" },
  "video/webm": { ext: "webm", kind: "video" },
  "video/quicktime": { ext: "mov", kind: "video" },
};

const MB = 1024 * 1024;
const GB = 1024 * MB;

/** One client work: its photographs, its films, and how much all its films may take together. */
export const WORK_LIMITS = { photos: 2000, films: 50, filmBytes: 60 * GB };
/** One collaboration. */
export const COLLAB_LIMITS = { photos: 50, films: 3 };

const MAX_PHOTO_BYTES = 50 * MB;
const MAX_COLLAB_FILM_BYTES = 30 * GB;

/** The biggest single file of each kind, in bytes. A client's film can be as big as all the films of a work together. */
export const maxBytes = (kind: UploadKind, scope: UploadScope): number =>
  kind === "image" ? MAX_PHOTO_BYTES : scope === "site" ? MAX_COLLAB_FILM_BYTES : WORK_LIMITS.filmBytes;

/** Originals are sent in pieces of this size (every piece but the last must be the same size). */
export const PART_BYTES = 50 * MB;

/** What the file picker should offer (the `accept` of a file input). */
export const ACCEPT: Record<UploadKind, string> = {
  image: "image/jpeg,image/png,image/webp,image/avif",
  video: "video/mp4,video/webm,video/quicktime",
};

const BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

/** The type of a file: what the browser says, or, when it says nothing (Windows does that for some films), what its name says. */
export function typeOfFile(file: { type: string; name: string }): string {
  if (file.type) return file.type;
  return BY_EXTENSION[file.name.slice(file.name.lastIndexOf(".") + 1).toLowerCase()] ?? "";
}

/** "12.4 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`;
}
