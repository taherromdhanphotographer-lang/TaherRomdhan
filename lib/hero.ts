import "server-only";
import { unstable_cache } from "next/cache";
import { listHeroImages } from "./store/hero";

/** The cache tag the studio's action expires after a change, so the home page shows it at once. */
export const HERO_TAG = "hero";

/** The photographs the studio chose for the hero, cached so the home page stays static. Empty: the site's own wall. */
export const getHeroImages: () => Promise<string[]> = unstable_cache(async () => (await listHeroImages()) ?? [], ["hero"], {
  tags: [HERO_TAG],
});
