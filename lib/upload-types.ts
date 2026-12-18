/**
 * What the studio can upload, and how big a file can be. No server code in here, so the upload form in the browser and the
 * server (lib/uploads.ts) apply the same rules: the form tells the studio at once, and the server does not trust it.
 */

export type UploadKind = "image" | "video";

/** Whose a file is: one client's own work (the studio uploads it for them), or the public site's (collaborations and gallery). */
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

/** The biggest file of each kind, in bytes. */
export const MAX_BYTES: Record<UploadKind, number> = { image: 25 * 1024 * 1024, video: 500 * 1024 * 1024 };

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
