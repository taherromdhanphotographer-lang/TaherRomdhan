import { ar } from "./ar";
import type { Locale } from "./config";
import { en } from "./en";
import { fr } from "./fr";
import type { Dictionary } from "./types";

export type { Dictionary } from "./types";

const DICTIONARIES: Record<Locale, Dictionary> = { fr, en, ar };

/** The copy of the translated pages in a language. Server components call it; client components read it with `useI18n()`. */
export const getDictionary = (locale: Locale): Dictionary => DICTIONARIES[locale];
