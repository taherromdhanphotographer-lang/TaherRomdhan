/** The packages and their rules, with no server code in them. */

export type PackWords = { name: string; description: string; features: string[]; price: string };

export type Pack = {
  id: string;
  name: string;
  description: string;
  features: string[];
  /** Empty: "Price on request". */
  price: string;
  featured: boolean;
  /** The French words. Each is optional: empty, the French page shows the English one. Null until the database has their columns. */
  fr: PackWords | null;
  /** The Arabic words, optional in the same way. */
  ar: PackWords;
};

export const PACK_LIMITS = { packs: 9, name: 40, description: 160, price: 40, features: 12, feature: 80 } as const;
