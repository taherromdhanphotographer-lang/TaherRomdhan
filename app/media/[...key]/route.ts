import { getSession } from "@/lib/auth";
import { MEDIA_KEY, variantKey } from "@/lib/media-keys";
import { signedUrl, storageReady } from "@/lib/r2";

/**
 * `/media/<key>`: who may see a stored file is decided here, then the browser is sent to a signed R2 address, which serves it
 * (and lets a film be skipped through, and a download be resumed). Anyone may see a collaboration's files; a client's files are
 * for that client and the studio. `?v=thumb` or `?v=preview` asks for a smaller copy; `?download=<name>` saves it under that name.
 */

const missing = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  let key = (await params).key.join("/");
  const match = MEDIA_KEY.exec(key);
  if (!match || !storageReady()) return missing();

  const owner = match[1];
  if (owner) {
    const session = await getSession();
    if (session?.role !== "admin" && !(session?.role === "client" && session.clientId === owner)) return missing();
  }

  const search = new URL(request.url).searchParams;
  const variant = search.get("v");
  if (variant === "thumb" || variant === "preview") key = variantKey(key, variant);
  const name = search.get("download");
  const query: Record<string, string> = name
    ? { "response-content-disposition": `attachment; filename="${name.replace(/[^\x20-\x7e]|["\\]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}` }
    : {};

  return new Response(null, {
    status: 302,
    headers: {
      Location: await signedUrl("GET", key, query),
      // Shorter than the signed address lasts. A client's redirect is never kept by a shared cache.
      "Cache-Control": `${owner ? "private" : "public"}, max-age=3000`,
      "Referrer-Policy": "no-referrer",
    },
  });
}
