"use client";

/**
 * The current year. The page is built once and served as it is, so the year is worked out in the browser: it is
 * right on the first of January without a new build. (The page carries the year it was built in until then, which is why
 * the text may differ from the browser's for a moment.)
 */
export default function Year() {
  return <span suppressHydrationWarning>{new Date().getFullYear()}</span>;
}
