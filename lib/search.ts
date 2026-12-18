/**
 * The studio's search boxes (Requests, Schedule): what they fold a text down to, and how they match it.
 * A search is the words typed; a record is found when every word is somewhere in its text, in any order.
 */

/** Lower case and without accents, so "Hélène" is found by "helene". */
export const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** The words of a search, folded. None means nothing was typed: everything is shown. */
export const searchTerms = (query: string) => fold(query).split(/\s+/).filter(Boolean);

/** Whether a record's (already folded) text holds every word of the search. */
export const matchesTerms = (text: string, terms: string[]) => terms.every((term) => text.includes(term));
