import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * The one connection to the database (Supabase Postgres), used only on the server.
 *
 * It signs in with the service key, which bypasses row level security: the tables allow nobody else (see
 * supabase/migrations/…_security.sql), so every read and write in the app goes through this client, after the
 * data access layer (lib/dal.ts) and the actions have checked who is asking. That key must never reach a browser:
 * it is read from SUPABASE_SERVICE_ROLE_KEY, which has no NEXT_PUBLIC_ prefix, and this file is "server-only", so
 * importing it from a client component fails the build.
 */

let client: SupabaseClient | null = null;

/** The project's address. The public variable is accepted too: the address is not a secret. */
function projectUrl(): string | undefined {
  return process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || undefined;
}

export function supabaseConfigured(): boolean {
  return Boolean(projectUrl() && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function db(): SupabaseClient {
  if (client) return client;

  const url = projectUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "The database is not set up: add SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY to .env.local, and to the Vercel project's environment variables. See supabase/README.md.",
    );
  }

  client = createClient(url, key, {
    // This is a server, not a visitor: there is no user session to keep or refresh.
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    // No fetch options on purpose: Next does not cache a fetch that has none, so a change the studio just saved is what the next
    // page reads, and a "no-store" would opt a route into dynamic rendering, which does not mix with the cached public pages.
  });
  return client;
}

/**
 * What a failed call says, for the log. The message never reaches a visitor: the actions turn a failure into
 * their own words, and the details (table names, constraint names) stay on the server.
 */
export class DatabaseError extends Error {
  readonly code: string;
  constructor(operation: string, error: { message: string; code?: string }) {
    super(`${operation}: ${error.message}${error.code ? ` (${error.code})` : ""}`);
    this.name = "DatabaseError";
    this.code = error.code ?? "";
  }
}

/** Unwraps a supabase-js answer: the data, or a thrown DatabaseError that names the operation. */
export function must<T>(operation: string, answer: { data: T; error: { message: string; code?: string } | null }): T {
  if (answer.error) throw new DatabaseError(operation, answer.error);
  return answer.data;
}
