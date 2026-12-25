import { revalidateTag } from "next/cache";
import { getSession } from "@/lib/auth";
import { COLLABORATIONS_TAG } from "@/lib/collaborations";
import { isUuid } from "@/lib/store/util";
import { completeUpload, savePoster, signParts, signVariant, startUpload } from "@/lib/uploads";

/**
 * The studio's side of an upload. The file itself goes from the browser straight to R2 (see lib/uploads.ts); these small JSON
 * requests start it, sign the addresses its pieces go to, and finish it. `action` says which:
 *
 *   start { scope, name, type, size } · sign { id, parts } · variant { id, variant } · poster { id } · complete { id }
 */
export async function POST(request: Request) {
  // Only the signed-in studio. (A page redirects; a call from a script gets the status instead.)
  const session = await getSession();
  if (session?.role !== "admin") return Response.json({ error: "Please sign in to the studio again." }, { status: 401 });

  // Only from the studio's own pages: a page on another site cannot make the browser upload here.
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) return Response.json({ error: "Not allowed." }, { status: 403 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "That request could not be read." }, { status: 400 });
  const id = String(body.id ?? "");

  const answer = await (async () => {
    switch (body.action) {
      case "start": {
        // Whose file it is: a client's own work, or a collaboration. Nothing else is accepted: every file has an owner.
        const client = (body.scope as { client?: unknown } | null)?.client;
        const scope = typeof client === "string" && isUuid(client) ? { client } : body.scope === "site" ? ("site" as const) : null;
        if (!scope) return { ok: false as const, status: 400, error: "Say whose file this is." };
        return startUpload({ scope, name: String(body.name ?? ""), type: String(body.type ?? ""), size: Number(body.size) });
      }
      case "sign":
        return signParts(id, Array.isArray(body.parts) ? body.parts.map(Number) : []);
      case "variant":
        return body.variant === "thumb" || body.variant === "preview" || body.variant === "poster"
          ? signVariant(id, body.variant)
          : { ok: false as const, status: 400, error: "No such copy." };
      case "poster": {
        const saved = await savePoster(id);
        // The public pages show the cover through the collaborations they cache: expire them, so it shows at once.
        if (saved.ok) revalidateTag(COLLABORATIONS_TAG, { expire: 0 });
        return saved;
      }
      case "complete":
        return completeUpload(id);
      default:
        return { ok: false as const, status: 400, error: "No such request." };
    }
  })();

  if (!answer.ok) return Response.json({ error: answer.error }, { status: answer.status });
  return Response.json(answer);
}
