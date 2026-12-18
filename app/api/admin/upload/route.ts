import { revalidateTag } from "next/cache";
import { getSession } from "@/lib/auth";
import { COLLABORATIONS_TAG } from "@/lib/collaborations";
import { isUuid } from "@/lib/store/util";
import { savePoster, saveUpload } from "@/lib/uploads";

/**
 * Receives one photograph or film from the studio's computer. The file is the request's body, as it is (not a form),
 * so a large film streams straight to disk: `POST /api/admin/upload?name=<the file's name>&client=<a client's id>` with the file's own
 * Content-Type (`scope=site` instead of `client` for a file of the public site). Answers `{ upload }`, or `{ error }` with the status that says why.
 *
 * `POST /api/admin/upload?poster=<a film's id>` with a JPEG as the body sets that film's cover (a still the browser took
 * from it). Answers `{ poster }`.
 */
export async function POST(request: Request) {
  // Only the signed-in studio. (A page redirects; a call from a script gets the status instead.)
  const session = await getSession();
  if (session?.role !== "admin") return Response.json({ error: "Please sign in to the studio again." }, { status: 401 });

  // Only from the studio's own pages: a page on another site cannot make the browser upload here.
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) return Response.json({ error: "Not allowed." }, { status: 403 });

  const posterFor = new URL(request.url).searchParams.get("poster");
  if (posterFor !== null) {
    const saved = await savePoster({ id: posterFor, body: request.body, type: request.headers.get("content-type") ?? "" });
    if (!saved.ok) return Response.json({ error: saved.error }, { status: saved.status });
    // The public pages show the cover through the collaborations they cache: expire them, so it shows at once.
    revalidateTag(COLLABORATIONS_TAG, { expire: 0 });
    return Response.json({ poster: saved.poster });
  }

  // Whose file it is: a client's own work, or the public site's. Nothing else is accepted: every file has an owner.
  const params = new URL(request.url).searchParams;
  const client = params.get("client");
  const scope = client !== null ? (isUuid(client) ? { client } : null) : params.get("scope") === "site" ? ("site" as const) : null;
  if (!scope) return Response.json({ error: "Say whose file this is." }, { status: 400 });

  const announced = request.headers.get("content-length");
  const result = await saveUpload({
    scope,
    body: request.body,
    type: request.headers.get("content-type") ?? "",
    name: params.get("name") ?? "",
    length: announced !== null && Number.isFinite(Number(announced)) ? Number(announced) : null,
  });
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ upload: result.upload });
}
