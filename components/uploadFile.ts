import type { UploadRecord } from "@/lib/dashboard";
import { MAX_BYTES, UPLOAD_TYPES, formatBytes, typeOfFile, type UploadKind, type UploadScope } from "@/lib/upload-types";

/** Why a file cannot be uploaded, said before sending it, or null when it can. `kind` is what the studio is adding. */
export function checkFile(file: File, kind: UploadKind): string | null {
  const type = UPLOAD_TYPES[typeOfFile(file)];
  if (!type || type.kind !== kind) {
    return kind === "image" ? "Not a photograph. Use JPEG, PNG, WebP or AVIF." : "Not a film. Use MP4, WebM or MOV.";
  }
  if (file.size === 0) return "The file is empty.";
  if (file.size > MAX_BYTES[kind]) return `Too big (${formatBytes(file.size)}). The most is ${formatBytes(MAX_BYTES[kind])}.`;
  return null;
}

/**
 * Sends one file to the studio's server (app/api/admin/upload/route.ts) as it is, reporting how much has gone
 * (0 to 1) as it does. `scope` says whose the file is: a client's own work, or the public site's. Resolves with the saved file, or
 * rejects with a sentence that says what went wrong.
 */
export function uploadFile(file: File, onProgress: (fraction: number) => void, scope: UploadScope): Promise<UploadRecord> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const whose = scope === "site" ? "scope=site" : `client=${encodeURIComponent(scope.client)}`;
    request.open("POST", `/api/admin/upload?name=${encodeURIComponent(file.name)}&${whose}`);
    request.setRequestHeader("Content-Type", typeOfFile(file));
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    request.onload = () => {
      let body: { upload?: UploadRecord; error?: string } = {};
      try {
        body = JSON.parse(request.responseText);
      } catch {
        // Not our JSON: something between the browser and the server answered.
      }
      if (request.status >= 200 && request.status < 300 && body.upload) resolve(body.upload);
      else if (request.status === 401) reject(new Error("You were signed out. Sign in again, then upload the file."));
      else reject(new Error(body.error ?? "The upload failed. Please try again."));
    };
    request.onerror = () => reject(new Error("The upload could not be sent. Check the connection and try again."));
    request.onabort = () => reject(new Error("The upload was canceled."));
    request.send(file);
  });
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

/** Sends a film's cover (from `captureFilmFrame`) to the server, which keeps it with the film. Resolves with where it is served from. */
export async function uploadPoster(filmId: string, frame: Blob): Promise<string> {
  const response = await fetch(`/api/admin/upload?poster=${encodeURIComponent(filmId)}`, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: frame });
  const body: { poster?: string; error?: string } = await response.json().catch(() => ({}));
  if (!response.ok || !body.poster) throw new Error(body.error ?? "The cover could not be saved.");
  return body.poster;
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
