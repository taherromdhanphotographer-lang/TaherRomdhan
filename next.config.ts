import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  
  // The site runs on Cloudflare Workers through OpenNext (see wrangler.jsonc), which does not support Cache Components yet, so the
  // gallery and the collaborations are cached with unstable_cache (see lib/gallery.ts and lib/collaborations.ts) and the studio
  // dashboard refreshes them with revalidateTag().
  // next/image is asked for quality 90 on the hero and portrait photographs.
  images: { qualities: [75, 90] },
  
};

export default nextConfig;
