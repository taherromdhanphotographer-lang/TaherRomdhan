// The Worker's entry on Cloudflare: the built site (OpenNext), except for the client's zip of photographs.
//
// OpenNext takes a response's bytes as fast as they can be made and keeps what the browser has not taken yet in memory,
// so a zip of a few hundred megabytes runs the Worker out of it and the download is cut off. Here the site still decides who
// is asking and which photographs they get (app/(site)/client/download/route.ts), and the zip is streamed from this file,
// which reads the next piece only when the browser is ready for it.
import site from "./.open-next/worker.js";
import { zipLength, zipStream } from "./lib/zip";

export { BucketCachePurge, DOQueueHandler, DOShardedTagCache } from "./.open-next/worker.js";

const worker = {
  async fetch(request, env, ctx) {
    if (request.method !== "GET" || new URL(request.url).pathname !== "/client/download") return site.fetch(request, env, ctx);

    const asking = new Request(request);
    asking.headers.set("x-zip-list", "1");
    const answer = await site.fetch(asking, env, ctx);
    // Anything else (sign in again, the page of parts, nothing to download) goes to the browser as it is.
    if (!answer.headers.get("content-type")?.startsWith("application/vnd.zip-list+json")) return answer;

    const { fileName, ascii, files } = await answer.json();
    const entries = files.map((file) => ({
      name: file.name,
      size: file.size,
      open: async () => {
        const found = await fetch(file.url);
        return found.ok ? found.body : null;
      },
    }));

    // With the length said up front, the browser shows how far it has got, and knows a cut-off download for what it is.
    const { readable, writable } = new FixedLengthStream(zipLength(entries));
    ctx.waitUntil(zipStream(entries).pipeTo(writable).catch((error) => console.error("[zip] the download stopped", error)));
    return new Response(readable, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
};

export default worker;
