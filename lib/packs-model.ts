/** The packages and their rules, with no server code in them. */

export type Pack = {
  id: string;
  name: string;
  description: string;
  features: string[];
  /** Empty: "Price on request". */
  price: string;
  featured: boolean;
  /** The Arabic words. Each is optional: empty, the Arabic page shows the English one. */
  ar: { name: string; description: string; features: string[]; price: string };
};

export const PACK_LIMITS = { packs: 9, name: 40, description: 160, price: 40, features: 12, feature: 80 } as const;
