import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The site caches the gallery and the collaborations with "use cache" (see lib/gallery.ts and
  // lib/collaborations.ts); the studio dashboard refreshes them with updateTag().
  cacheComponents: true,
  // Opt in to partial prefetching, as Next recommends for new Cache Components projects.
  partialPrefetching: true,
  // next/image is asked for quality 90 on the hero and portrait photographs.
  images: { qualities: [75, 90] },
};

export default nextConfig;
