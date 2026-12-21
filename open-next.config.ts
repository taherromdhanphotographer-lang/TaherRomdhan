import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache";
import doQueue from "@opennextjs/cloudflare/overrides/queue/do-queue";
import d1NextTagCache from "@opennextjs/cloudflare/overrides/tag-cache/d1-next-tag-cache";

/**
 * How the site is cached on Cloudflare (see wrangler.jsonc for the bindings, https://opennext.js.org/cloudflare/caching):
 * the built pages and the cached gallery/collaborations data live in KV (R2 once it is enabled on the account), the studio's `revalidateTag()` calls are recorded in D1,
 * and a Durable Object refreshes pages in the background.
 */
export default defineCloudflareConfig({
	incrementalCache: kvIncrementalCache,
	tagCache: d1NextTagCache,
	queue: doQueue,
});
