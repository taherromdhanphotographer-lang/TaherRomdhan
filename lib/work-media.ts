import { PHOTO_LIBRARY, VIDEO_LIBRARY } from "./content";
import type { MediaItem, WorkRecord } from "./dashboard";

/** Text made safe to be a file or folder name anywhere: no slashes, colons, quotes or control characters, and not too long. */
export const fileSafe = (text: string) =>
  text
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .slice(0, 80)
    .trim() || "Untitled";

/** ".jpg" from "/media/…/photo.jpg", or nothing when the address has no extension. */
const extensionOf = (src: string) => {
  const dot = src.lastIndexOf(".");
  return dot > src.lastIndexOf("/") ? src.slice(dot).toLowerCase() : "";
};

/**
 * What one work puts in its client's gallery, the videos first and then the photographs, each in the work's own order. The
 * client's pages (their gallery, a work's page) and their downloads all read a work through this, so they agree on what a file is
 * called ("Wedding Day, Hammamet - 03.jpg") and which category it is in.
 */
export function workMedia(work: WorkRecord): MediaItem[] {
  const base = { project: work.title, category: work.category, shotOn: work.shotOn, note: work.note };
  const films = work.videos ?? [];

  const videos = films.map((src, index): MediaItem => {
    // A film the studio uploaded has no title of its own: it is the work's, numbered when the work has several.
    const label = VIDEO_LIBRARY.find((video) => video.src === src)?.title ?? (films.length > 1 ? `${work.title}, film ${index + 1}` : work.title);
    return { ...base, src, kind: "video", label, fileName: fileSafe(label) + extensionOf(src) };
  });

  const photos = work.photos.map((src, index): MediaItem => {
    const label = PHOTO_LIBRARY.find((photo) => photo.src === src)?.alt ?? `${work.title}, photo ${index + 1}`;
    return { ...base, src, kind: "photo", label, fileName: `${fileSafe(work.title)} - ${String(index + 1).padStart(2, "0")}${extensionOf(src)}` };
  });

  return [...videos, ...photos];
}
