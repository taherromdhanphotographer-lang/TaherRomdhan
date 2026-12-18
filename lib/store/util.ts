import "server-only";
import { must } from "../supabase";

/** What the database keeps ids as. Anything else (a stale cookie, a tampered form field) is "no such thing", never a query. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** A timestamp the way the app has always had them: ISO, in UTC, to the millisecond. The strings compare in time order. */
export const iso = (value: string): string => new Date(value).toISOString();

/** The rows of a select, or a thrown error that names the operation. */
export function rows<T>(operation: string, answer: { data: unknown; error: { message: string; code?: string } | null }): T[] {
  return (must(operation, answer) ?? []) as T[];
}

/** Escapes what `ilike` treats as a wildcard, so a typed "100%" or "a_b" matches only itself. */
export const escapeLike = (value: string) => value.replace(/[\\%_]/g, (character) => `\\${character}`);
