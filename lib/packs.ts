import "server-only";
import { unstable_cache } from "next/cache";
import type { Pack } from "./packs-model";
import { listPacks } from "./store/packs";

/** The cache tag the studio's actions expire after a change, so the home page shows it at once. */
export const PACKS_TAG = "packs";

/** The studio's packs, cached so the home page stays static. Null: no table yet, so the page shows its sample packs. */
export const getPacks: () => Promise<Pack[] | null> = unstable_cache(listPacks, ["packs"], { tags: [PACKS_TAG] });
