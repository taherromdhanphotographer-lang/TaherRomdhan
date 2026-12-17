import { openUpload } from "@/lib/uploads";

/**
 * The photographs and films the studio uploaded, served from `/media/<file>`. They are public, like the pages that show
 * them. A `Range` request is answered with just that part of the file, which is how a film plays straight away and can
 * be skipped through.
 */
export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const opened = await openUpload(file, request.headers.get("range"));
  if (!opened) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  if ("rangeNotSatisfiable" in opened) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${opened.rangeNotSatisfiable}` } });
  }

  const partial = opened.start > 0 || opened.end < opened.size - 1;
  return new Response(opened.stream, {
    status: partial ? 206 : 200,
    headers: {
      "Content-Type": opened.type,
      "Content-Length": String(opened.end - opened.start + 1),
      ...(partial ? { "Content-Range": `bytes ${opened.start}-${opened.end}/${opened.size}` } : {}),
      "Accept-Ranges": "bytes",
      // The name is random and never reused, so the file never changes.
      "Cache-Control": "public, max-age=31536000, immutable",
      // Served as the type it was accepted as, never guessed from its content.
      "X-Content-Type-Options": "nosniff",
    },
  });
}
