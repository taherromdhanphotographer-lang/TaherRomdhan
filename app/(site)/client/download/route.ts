import { getSession } from "@/lib/auth";
import { SITE } from "@/lib/content";
import { getClientRecord } from "@/lib/store/clients";
import { sizesByKey } from "@/lib/store/files";
import { worksOfClient } from "@/lib/store/works";
import { readObject, signedUrl, storageReady } from "@/lib/r2";
import { formatBytes } from "@/lib/upload-types";
import { fileSafe, workMedia } from "@/lib/work-media";
import { zipLength, zipParts, zipStream, type ZipEntry } from "@/lib/zip";

/**
 * The signed-in client's photographs as one zip: `GET /client/download` for all of them, or `?category=Weddings` for those of one
 * category. It reads only the client's own works (the session says who they are; nothing in the request names a file), so a client
 * can never get anyone else's photographs. Without a category the photographs are in a folder for each category. When they are too
 * much for one zip, this answers with a small page that lists the parts (`?part=1`, `?part=2`, …).
 */

const plain = (status: number, text: string) => new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  const session = await getSession();
  if (session?.role !== "client") return plain(401, "Please sign in again.");
  if (!(await getClientRecord(session.clientId))) return plain(401, "Please sign in again.");
  if (!storageReady()) return plain(501, "Downloads are not available on this server yet: its storage is not set up.");

  const url = new URL(request.url);
  const category = url.searchParams.get("category");
  // The same photographs, in the same order, as the client's photos page: the newest session first.
  const works = await worksOfClient(session.clientId);

  const seen = new Set<string>();
  const chosen: { src: string; folder: string; fileName: string }[] = [];
  for (const work of works) {
    for (const item of workMedia(work)) {
      // A file used in two works is one photograph, in the category of the newest: as on the photos page, whatever is asked for.
      if (item.kind !== "photo" || seen.has(item.src)) continue;
      seen.add(item.src);
      if (category && work.category !== category) continue;
      chosen.push({ src: item.src, folder: category ? "" : `${fileSafe(work.category)}/`, fileName: item.fileName });
    }
  }

  const uploaded = await sizesByKey(chosen.filter((item) => item.src.startsWith("/media/")).map((item) => item.src.slice("/media/".length)));

  const names = new Set<string>();
  const entries: (ZipEntry & { url?: () => Promise<string> })[] = [];
  for (const item of chosen) {
    let size: number | undefined;
    let open: ZipEntry["open"];
    let address: () => Promise<string>;
    if (item.src.startsWith("/media/")) {
      const key = item.src.slice("/media/".length);
      size = uploaded.get(key);
      open = () => readObject(key);
      address = () => signedUrl("GET", key);
    } else {
      // A photograph of the site's library is one of its static files.
      const file = new URL(item.src, url.origin);
      const found = await fetch(file, { method: "HEAD" });
      size = found.ok ? Number(found.headers.get("content-length")) || undefined : undefined;
      open = async () => (await fetch(file)).body;
      address = async () => file.toString();
    }
    // A file that is gone is left out rather than failing the whole download.
    if (size === undefined) continue;
    // Two photographs can have the same name (two works with one title): the second gets a number.
    let name = item.folder + item.fileName;
    for (let n = 2; names.has(name.toLowerCase()); n++) name = `${item.folder}${item.fileName.replace(/(\.[^.]*)?$/, ` (${n})$1`)}`;
    names.add(name.toLowerCase());
    entries.push({ name, open, size, url: address });
  }

  if (entries.length === 0) return plain(404, "There are no photographs to download.");

  const parts = zipParts(entries);
  const asked = Number(url.searchParams.get("part"));
  if (parts.length > 1 && !(Number.isInteger(asked) && asked >= 1 && asked <= parts.length)) {
    const links = parts.map((part, index) => {
      const query = new URLSearchParams({ ...(category ? { category } : {}), part: String(index + 1) });
      return `<li><a href="/client/download?${query}">Part ${index + 1} of ${parts.length}</a> (${part.length} photographs, ${formatBytes(zipLength(part))})</li>`;
    });
    return new Response(
      `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Download in parts</title><body style="font-family:system-ui;max-width:32rem;margin:3rem auto;padding:0 1rem;line-height:2"><h1>Download in ${parts.length} parts</h1><p>Your photographs are too many for one file. Download each part.</p><ul>${links.join("")}</ul><p><a href="/client">Back to your photographs</a></p>`,
      { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } },
    );
  }
  const part = parts.length > 1 ? parts[asked - 1] : entries;

  const zipName = `${SITE.name} - ${fileSafe(category ?? "All photos")}${parts.length > 1 ? ` (${asked} of ${parts.length})` : ""}.zip`;
  const ascii = zipName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  // On Cloudflare the zip is put together by the Worker's own entry (worker.js), which asks for the list only: a response
  // that goes through the Next.js adapter is held in memory as fast as it is read, and a large zip runs the Worker out of it.
  if (request.headers.get("x-zip-list") === "1") {
    const files = await Promise.all(part.map(async (entry) => ({ name: entry.name, size: entry.size, url: await entry.url!() })));
    return Response.json({ fileName: zipName, ascii, files }, { headers: { "Content-Type": "application/vnd.zip-list+json", "Cache-Control": "private, no-store" } });
  }

  return new Response(zipStream(part), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(zipLength(part)),
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(zipName)}`,
      // Private to this client: never kept by a shared cache.
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
