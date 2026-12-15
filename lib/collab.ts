/**
 * The collaborations showcase and the request form sit on the same page but not in the same
 * component tree. When a visitor says "I'd like this one", the showcase announces the project's slug
 * with a window event; the request form (or anything else) can listen for it with `onInterest`.
 */

export const INTEREST_EVENT = "collab:interest";

export function announceInterest(slug: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<string>(INTEREST_EVENT, { detail: slug }));
}

/** Calls `listener` with the slug whenever interest is announced. Returns the function that stops listening. */
export function onInterest(listener: (slug: string) => void): () => void {
  const handler = (event: Event) => listener((event as CustomEvent<string>).detail);
  window.addEventListener(INTEREST_EVENT, handler);
  return () => window.removeEventListener(INTEREST_EVENT, handler);
}
