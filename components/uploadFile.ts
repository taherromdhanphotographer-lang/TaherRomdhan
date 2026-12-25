import type { UploadRecord } from "@/lib/dashboard";
import { UPLOAD_TYPES, formatBytes, maxBytes, typeOfFile, type UploadKind, type UploadScope } from "@/lib/upload-types";

/** Why a file cannot be uploaded, said before sending it, or null when it can. `kind` is what the studio is adding. */
export function checkFile(file: File, kind: UploadKind, scope: UploadScope): string | null {
  const type = UPLOAD_TYPES[typeOfFile(file)];
  if (!type || type.kind !== kind) {
    return kind === "image" ? "Not a photograph. Use JPEG, PNG, WebP or AVIF." : "Not a film. Use MP4, WebM or MOV.";
  }
  if (file.size === 0) return "The file is empty.";
  const most = maxBytes(kind, scope);
  if (file.size > most) return `Too big (${formatBytes(file.size)}). The most is ${formatBytes(most)}.`;
  return null;
}

/** Asks the studio's server (app/api/admin/upload/route.ts) for one step of an upload. */
async function ask<T>(body: Record<string, unknown>): Promise<T> {
  const response = await fetch("/api/admin/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!response) throw new Error("The server could not be reached. Check the connection and choose the file again: it carries on where it stopped.");
  const answer = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (response.status === 401) throw new Error("You were signed out. Sign in again, then choose the file again: it carries on where it stopped.");
  if (!response.ok) throw new Error(answer.error ?? "The upload failed. Please try again.");
  return answer;
}

/** Sends bytes to a signed R2 address, saying how many have gone. */
function put(url: string, body: Blob, onSent: (bytes: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.upload.onprogress = (event) => onSent(event.loaded);
    request.onload = () => (request.status >= 200 && request.status < 300 ? resolve() : reject(new Error(`The storage refused the file (${request.status}).`)));
    request.onerror = () => reject(new Error("The upload could not be sent."));
    request.onabort = () => reject(new Error("The upload was canceled."));
    request.send(body);
  });
}

/** Pieces of one file sent at the same time, and how many times a piece is tried. */
const AT_ONCE = 4;
const TRIES = 4;

/**
 * Sends one file straight to storage, in pieces, reporting how much has gone (0 to 1). Choosing the same file again after an
 * interruption sends only the pieces that are missing. A photograph also gets two smaller copies, made here. `scope` says
 * whose the file is: a client's own work, or a collaboration. Resolves with the saved file, or rejects with a sentence.
 */
export async function uploadFile(file: File, onProgress: (fraction: number) => void, scope: UploadScope): Promise<UploadRecord> {
  const type = typeOfFile(file);
  const { id, partSize, parts, done } = await ask<{ id: string; partSize: number; parts: number; done: number[] }>({ action: "start", scope, name: file.name, type, size: file.size });

  const sizeOfPart = (n: number) => Math.min(partSize, file.size - (n - 1) * partSize);
  const already = new Set(done);
  const todo = Array.from({ length: parts }, (_, i) => i + 1).filter((n) => !already.has(n));
  const sent = new Map<number, number>(done.map((n) => [n, sizeOfPart(n)]));
  const report = () => onProgress(Math.min([...sent.values()].reduce((total, bytes) => total + bytes, 0) / file.size, 1));
  report();

  let failed = false;
  const worker = async () => {
    for (let n = todo.shift(); n !== undefined && !failed; n = todo.shift()) {
      for (let attempt = 1; ; attempt++) {
        try {
          // Signed just before it is sent: a long upload outlives any one address.
          const { urls } = await ask<{ urls: Record<number, string> }>({ action: "sign", id, parts: [n] });
          await put(urls[n], file.slice((n - 1) * partSize, (n - 1) * partSize + sizeOfPart(n)), (bytes) => {
            sent.set(n, bytes);
            report();
          });
          break;
        } catch (error) {
          sent.delete(n);
          if (attempt >= TRIES) {
            failed = true;
            throw new Error(`${error instanceof Error ? error.message : "The upload stopped."} Choose the file again to carry on where it stopped.`);
          }
          await new Promise((wait) => setTimeout(wait, attempt * 2000));
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, todo.length) }, worker));

  if (UPLOAD_TYPES[type]?.kind === "image") await sendSmallerCopies(id, file);
  return (await ask<{ upload: UploadRecord }>({ action: "complete", id })).upload;
}

/** The longest side of each smaller copy of a photograph. */
const COPIES = { thumb: 640, preview: 2200 } as const;

/** Makes and sends a photograph's smaller copies. They are a convenience: without them the pages show the original. */
async function sendSmallerCopies(id: string, file: File) {
  try {
    const picture = await createImageBitmap(file);
    for (const [variant, side] of Object.entries(COPIES)) {
      const scale = Math.min(1, side / Math.max(picture.width, picture.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(picture.width * scale));
      canvas.height = Math.max(1, Math.round(picture.height * scale));
      const context = canvas.getContext("2d");
      if (!context) return;
      context.imageSmoothingQuality = "high";
      context.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const copy = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
      if (!copy) return;
      const { url } = await ask<{ url: string }>({ action: "variant", id, variant });
      await put(url, copy, () => undefined);
    }
    picture.close();
  } catch {
    // Nothing here fails the photograph.
  }
}

/**
 * Runs `work` on the items a few at a time, and hands the results to `onReady` in the items' own order (so photographs
 * stay in the order they were chosen). `work` answers null for an item that did not make it.
 */
export async function inOrder<T, R>(items: T[], atOnce: number, work: (item: T) => Promise<R | null>, onReady: (result: R) => void) {
  const results: (R | null | undefined)[] = [];
  let next = 0;
  let handed = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index]).catch(() => null);
      for (; results[handed] !== undefined; handed++) {
        const ready = results[handed];
        if (ready !== null) onReady(ready as R);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(atOnce, items.length) }, worker));
}

/** How dark a still is, 0 (black) to 255 (white): the average over a tiny copy of it. */
function brightness(canvas: HTMLCanvasElement): number {
  const small = document.createElement("canvas");
  small.width = small.height = 16;
  const context = small.getContext("2d", { willReadFrequently: true });
  if (!context) return 255;
  context.drawImage(canvas, 0, 0, 16, 16);
  const { data } = context.getImageData(0, 0, 16, 16);
  let total = 0;
  for (let i = 0; i < data.length; i += 4) total += data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
  return total / (data.length / 4);
}

/**
 * A still taken from a film, as a JPEG, to be its cover: the film is opened in the browser and a frame is drawn from a little way
 * in. Many films fade in from black, so if that frame is dark, a few later ones are tried and the brightest wins. `source` is
 * the file just chosen, or the address of one already on the server. Resolves with null, never an error, when the browser cannot
 * read the film (some phone films are in a format desktop browsers cannot play) or takes too long: such a film simply has no cover.
 */
export function captureFilmFrame(source: File | string): Promise<Blob | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    // A film already uploaded is served from the storage's address: ask for it in a way that lets a still be taken from it.
    video.crossOrigin = "anonymous";
    const url = typeof source === "string" ? source : URL.createObjectURL(source);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let done = false;

    const finish = (blob: Blob | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      if (typeof source !== "string") URL.revokeObjectURL(url);
      resolve(blob);
    };

    const seek = (time: number) =>
      new Promise<void>((resolveSeek, rejectSeek) => {
        video.onseeked = () => resolveSeek();
        video.onerror = () => rejectSeek(new Error("unreadable"));
        video.currentTime = time;
      });

    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onerror = () => finish(null);
    timer = setTimeout(() => finish(null), 15000);

    video.onloadedmetadata = async () => {
      try {
        const { videoWidth: width, videoHeight: height } = video;
        const length = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
        if (!width || !height) return finish(null);

        const scale = Math.min(1, 1280 / Math.max(width, height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        const context = canvas.getContext("2d");
        if (!context) return finish(null);

        // A little way in, then further on while the picture is still dark.
        const times = [...new Set([Math.min(Math.max(length * 0.1, 0.1), 2), length * 0.4, length * 0.7].map((time) => Math.min(time, length * 0.9)))];
        let best: { blob: Blob; light: number } | null = null;
        for (const time of times) {
          await seek(time);
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const light = brightness(canvas);
          const blob = await new Promise<Blob | null>((resolveBlob) => canvas.toBlob(resolveBlob, "image/jpeg", 0.82));
          if (blob && (!best || light > best.light)) best = { blob, light };
          if (light > 40) break;
        }
        finish(best?.blob ?? null);
      } catch {
        finish(null);
      }
    };

    video.src = url;
  });
}

/** Sends a film's cover (from `captureFilmFrame`) to storage, and records it with the film. Resolves with where it is served from. */
export async function uploadPoster(filmId: string, frame: Blob): Promise<string> {
  const { url } = await ask<{ url: string }>({ action: "variant", id: filmId, variant: "poster" });
  await put(url, frame, () => undefined);
  return (await ask<{ poster: string }>({ action: "poster", id: filmId })).poster;
}

/**
 * Makes and keeps the cover of a film already on the server (just uploaded, or uploaded before covers existed). Resolves with the
 * cover's address, or null when there is none to make: a cover is a nicety, so nothing here ever fails the film.
 */
export async function coverFilm(source: File | string, filmId: string): Promise<string | null> {
  try {
    const frame = await captureFilmFrame(source);
    return frame ? await uploadPoster(filmId, frame) : null;
  } catch {
    return null;
  }
}
