import { INTL_LOCALE, type Locale } from "./config";

/**
 * The wording of a count, by the plural category of the number. English only has `one` and `other`;
 * Arabic has all of them (one, two, a few, many, and the rest). `{n}` stands for the number. A category
 * that is missing falls back to `other`.
 */
export type PluralForms = {
  zero?: string;
  one: string;
  two?: string;
  few?: string;
  many?: string;
  other: string;
};

/** Helps the dictionaries keep their count wordings typed as `PluralForms` (so Arabic can add the categories English lacks). */
export const forms = (value: PluralForms): PluralForms => value;

const rules = new Map<Locale, Intl.PluralRules>();

/** "1 day", "3 days" / "نهار واحد", "نهارين", "3 أيام", "12 نهار" */
export function plural(wording: PluralForms, count: number, locale: Locale): string {
  let pluralRules = rules.get(locale);
  if (!pluralRules) {
    pluralRules = new Intl.PluralRules(INTL_LOCALE[locale]);
    rules.set(locale, pluralRules);
  }
  const template = wording[pluralRules.select(count)] ?? wording.other;
  return template.replace("{n}", String(count));
}

/** Fills the `{name}` holes of a sentence: `fill("Hello {name}", { name: "Sam" })`. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (hole, key: string) => (key in values ? String(values[key]) : hole));
}
