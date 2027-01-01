/**
 * The languages of the public site, and the few facts the rest of the code needs about each.
 *
 * French, the main language, lives at the site's own addresses (`/`, `/collaborations`), English under `/en`
 * and Tunisian Arabic (Darja, written in Arabic script) under `/ar`. Only those two pages are translated: the
 * sign-in page and the dashboards stay in English.
 */

export const LOCALES = ["fr", "en", "ar"] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "fr";

/** The reading direction of each language. Arabic is set right to left. */
export const DIRECTION: Record<Locale, "ltr" | "rtl"> = { fr: "ltr", en: "ltr", ar: "rtl" };

/** The tag for `<html lang>` and `hreflang`. The Arabic is the one spoken in Tunisia. */
export const LANG_TAG: Record<Locale, string> = { fr: "fr", en: "en", ar: "ar-TN" };

/** The locale `Intl` formats dates and plurals with. `ar-TN` gives the Tunisian month names (Janvier, Février…) and Latin digits. */
export const INTL_LOCALE: Record<Locale, string> = { fr: "fr-FR", en: "en-GB", ar: "ar-TN" };

/** The button of the language switch that leads to each language, written in that language. */
export const LANG_SWITCH: Record<Locale, { label: string; title: string }> = {
  fr: { label: "FR", title: "Lire cette page en français" },
  en: { label: "EN", title: "Read this page in English" },
  ar: { label: "عربي", title: "اقرا الصفحة بالعربية" },
};

/** What comes before a page's path in each language. */
const PREFIX: Record<Locale, string> = { fr: "", en: "/en", ar: "/ar" };

/** The pages that exist in every language. Any other path (the sign-in page, say) has one version only. */
const TRANSLATED_PATHS: readonly string[] = ["/", "/collaborations"];

/**
 * The address of a page in a language: in Arabic `/#about` becomes `/ar#about` and `/collaborations` becomes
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

/** The languages the switch offers on a page: every one but the page's own. */
export const otherLocales = (locale: Locale): Locale[] => LOCALES.filter((other) => other !== locale);

/** A translated page's own address and those of its other languages, for search engines (Next's `alternates` metadata). */
export function alternates(locale: Locale, path: string) {
  return {
    canonical: localePath(locale, path),
    languages: {
      ...Object.fromEntries(LOCALES.map((each) => [LANG_TAG[each], localePath(each, path)])),
      "x-default": localePath(DEFAULT_LOCALE, path),
    },
  };
}
