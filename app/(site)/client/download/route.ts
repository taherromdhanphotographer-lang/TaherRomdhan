import { promises as fs } from "node:fs";
import { getSession } from "@/lib/auth";
import { SITE } from "@/lib/content";
import { getClientRecord } from "@/lib/store/clients";
import { worksOfClient } from "@/lib/store/works";
import { HAS_DISK, mediaPath } from "@/lib/uploads";
import { fileSafe, workMedia } from "@/lib/work-media";
import { zipFits, zipLength, zipStream, type ZipEntry } from "@/lib/zip";

/**
 * The signed-in client's photographs as one zip: `GET /client/download` for all of them, or `?category=Weddings` for those of one
 * category. It reads only the client's own works (the session says who they are; nothing in the request names a file), so a client
 * can never get anyone else's photographs. Without a category the photographs are in a folder for each category.
 */

const plain = (status: number, text: string) => new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  const session = await getSession();
  if (session?.role !== "client") return plain(401, "Please sign in again.");
  if (!(await getClientRecord(session.clientId))) return plain(401, "Please sign in again.");
  if (!HAS_DISK) return plain(501, "Downloads are not available on this server yet: it has no disk the photographs are kept on.");

  const category = new URL(request.url).searchParams.get("category");
  // The same photographs, in the same order, as the client's photos page: the newest session first.
  const works = await worksOfClient(session.clientId);

  const seen = new Set<string>();
  const names = new Set<string>();
  const entries: ZipEntry[] = [];
  for (const work of works) {
    for (const item of workMedia(work)) {
      // A file used in two works is one photograph, in the category of the newest: as on the photos page, whatever is asked for.
      if (item.kind !== "photo" || seen.has(item.src)) continue;
      seen.add(item.src);
      if (category && work.category !== category) continue;
      const file = mediaPath(item.src);
      if (!file) continue;
      let size: number;
      try {
        const stats = await fs.stat(file);
        if (!stats.isFile()) continue;
        size = stats.size;
      } catch {
        // A file that is gone from the disk is left out rather than failing the whole download.
        continue;
      }
      // Two photographs can have the same name (two works with one title): the second gets a number.
      const folder = category ? "" : `${fileSafe(work.category)}/`;
      let name = folder + item.fileName;
      for (let n = 2; names.has(name.toLowerCase()); n++) name = `${folder}${item.fileName.replace(/(\.[^.]*)?$/, ` (${n})$1`)}`;
      names.add(name.toLowerCase());
      entries.push({ name, path: file, size });
    }
  }

  if (entries.length === 0) return plain(404, "There are no photographs to download.");
  if (!zipFits(entries)) return plain(413, "That is too much to download at once. Download one category at a time, or one photograph at a time.");

  const zipName = `${SITE.name} - ${fileSafe(category ?? "All photos")}.zip`;
  const ascii = zipName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return new Response(zipStream(entries), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(zipLength(entries)),
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(zipName)}`,
      // Private to this client: never kept by a shared cache.
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
