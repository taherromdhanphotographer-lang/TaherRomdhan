/**
 * The languages of the public site, and the few facts the rest of the code needs about each.
 *
 * English lives at the site's own addresses (`/`, `/collaborations`) and Tunisian Arabic (Darja, written in
 * Arabic script) under `/ar` (`/ar`, `/ar/collaborations`). Only those two pages are translated: the sign-in
 * page and the dashboards stay in English.
 */

export const LOCALES = ["en", "ar"] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

/** The reading direction of each language. Arabic is set right to left. */
export const DIRECTION: Record<Locale, "ltr" | "rtl"> = { en: "ltr", ar: "rtl" };

/** The tag for `<html lang>` and `hreflang`: Arabic as spoken in Tunisia. */
export const LANG_TAG: Record<Locale, string> = { en: "en", ar: "ar-TN" };

/** The locale `Intl` formats dates and plurals with. `ar-TN` gives the Tunisian month names (Janvier, Février…) and Latin digits. */
export const INTL_LOCALE: Record<Locale, string> = { en: "en-GB", ar: "ar-TN" };

/** What comes before a page's path in each language. */
const PREFIX: Record<Locale, string> = { en: "", ar: "/ar" };

/** The pages that exist in every language. Any other path (the sign-in page, say) has one version only. */
const TRANSLATED_PATHS: readonly string[] = ["/", "/collaborations"];

/**
 * The address of a page in a language: `/#about` becomes `/ar#about`, `/collaborations` becomes
 * `/ar/collaborations`. A link inside the page (`#request`) and a page that is not translated
 * (`/login`) are left as they are.
 */
export function localePath(locale: Locale, href: string): string {
  if (href.startsWith("#")) return href;
  const cut = href.search(/[#?]/);
  const path = cut === -1 ? href : href.slice(0, cut);
  const rest = cut === -1 ? "" : href.slice(cut);
  if (!TRANSLATED_PATHS.includes(path)) return href;
  const prefixed = path === "/" ? PREFIX[locale] || "/" : `${PREFIX[locale]}${path}`;
  return `${prefixed}${rest}`;
}

/** The other language of the two, for the language switch. */
export const otherLocale = (locale: Locale): Locale => (locale === "en" ? "ar" : "en");
