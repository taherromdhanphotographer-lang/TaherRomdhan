import type { UploadRecord } from "@/lib/dashboard";
import { MAX_BYTES, UPLOAD_TYPES, formatBytes, typeOfFile, type UploadKind } from "@/lib/upload-types";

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
 * (0 to 1) as it does. Resolves with the saved file, or rejects with a sentence that says what went wrong.
 */
export function uploadFile(file: File, onProgress: (fraction: number) => void): Promise<UploadRecord> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `/api/admin/upload?name=${encodeURIComponent(file.name)}`);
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
