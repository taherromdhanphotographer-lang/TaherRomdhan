import { getSession } from "@/lib/auth";
import { saveUpload } from "@/lib/uploads";

/**
 * Receives one photograph or film from the studio's computer. The file is the request's body, as it is (not a form),
 * so a large film streams straight to disk: `POST /api/admin/upload?name=<the file's name>` with the file's own
 * Content-Type. Answers `{ upload }`, or `{ error }` with the status that says why.
 */
export async function POST(request: Request) {
  // Only the signed-in studio. (A page redirects; a call from a script gets the status instead.)
  const session = await getSession();
  if (session?.role !== "admin") return Response.json({ error: "Please sign in to the studio again." }, { status: 401 });

  // Only from the studio's own pages: a page on another site cannot make the browser upload here.
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) return Response.json({ error: "Not allowed." }, { status: 403 });

  const announced = request.headers.get("content-length");
  const result = await saveUpload({
    body: request.body,
    type: request.headers.get("content-type") ?? "",
    name: new URL(request.url).searchParams.get("name") ?? "",
    length: announced !== null && Number.isFinite(Number(announced)) ? Number(announced) : null,
  });
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ upload: result.upload });
}
