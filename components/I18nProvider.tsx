"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { DIRECTION, type Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/types";

type I18n = {
  locale: Locale;
  /** The reading direction of the page: "rtl" for Arabic. */
  dir: "ltr" | "rtl";
  /** The words of the page, in its language. */
  t: Dictionary;
};

const Context = createContext<I18n | null>(null);

/**
 * Gives the client components of a page their language and its words. The page (a server component)
 * chooses the dictionary and passes it down, so only the language being shown is sent to the browser.
 */
export function I18nProvider({ locale, dictionary, children }: { locale: Locale; dictionary: Dictionary; children: ReactNode }) {
  const value = useMemo<I18n>(() => ({ locale, dir: DIRECTION[locale], t: dictionary }), [locale, dictionary]);
  return <Context value={value}>{children}</Context>;
}

/** The page's language, direction and words. Only works under an `I18nProvider`. */
export function useI18n(): I18n {
  const value = useContext(Context);
  if (!value) throw new Error("useI18n() needs an <I18nProvider> above it.");
  return value;
}
