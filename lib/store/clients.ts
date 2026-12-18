import "server-only";
import type { ClientRecord } from "../dashboard";
import { db, must } from "../supabase";
import { escapeLike, isUuid, iso, rows } from "./util";

/** The studio's clients. Who may call these is decided by the callers (lib/dal.ts, the actions, sign-in). */

type ClientRow = {
  id: string;
  name: string;
  username: string | null;
  email: string;
  address: string;
  phone: string;
  collab: string;
  company: string;
  code_hash: string;
  created_at: string;
};

const COLUMNS = "id, name, username, email, address, phone, collab, company, code_hash, created_at";

const toRecord = (row: ClientRow): ClientRecord => ({
  id: row.id,
  name: row.name,
  ...(row.username ? { username: row.username } : {}),
  email: row.email,
  address: row.address,
  phone: row.phone,
  collab: row.collab,
  company: row.company,
  codeHash: row.code_hash,
  createdAt: iso(row.created_at),
});

export async function getClientRecord(id: string): Promise<ClientRecord | null> {
  if (!isUuid(id)) return null;
  const found = rows<ClientRow>("read a client", await db().from("clients").select(COLUMNS).eq("id", id).limit(1));
  return found[0] ? toRecord(found[0]) : null;
}

/** The client who signs in with this username, or (an older client, added before usernames existed) this email. `login` is lowercase. */
export async function findClientByLogin(login: string): Promise<ClientRecord | null> {
  if (!login) return null;
  const byUsername = rows<ClientRow>("find a client", await db().from("clients").select(COLUMNS).eq("username", login).limit(1));
  if (byUsername[0]) return toRecord(byUsername[0]);
  const byEmail = rows<ClientRow>("find a client", await db().from("clients").select(COLUMNS).neq("email", "").ilike("email", escapeLike(login)).limit(1));
  return byEmail[0] ? toRecord(byEmail[0]) : null;
}

/** Every client, the newest first, each with the number of their works. */
export async function listClientRecords(): Promise<(ClientRecord & { works: number })[]> {
  const found = rows<ClientRow & { works: { count: number }[] }>(
    "list clients",
    await db().from("clients").select(`${COLUMNS}, works(count)`).order("created_at", { ascending: false }),
  );
  return found.map((row) => ({ ...toRecord(row), works: row.works?.[0]?.count ?? 0 }));
}

/** Adds a client. "taken" when the username is already someone's (in any case; an older client's email counts as a username too). */
export async function createClientRecord(input: {
  name: string;
  username: string;
  address: string;
  phone: string;
  collab: string;
  codeHash: string;
}): Promise<"taken" | ClientRecord> {
  if (await findClientByLogin(input.username)) return "taken";
  const answer = await db()
    .from("clients")
    .insert({ name: input.name, username: input.username, address: input.address, phone: input.phone, collab: input.collab, code_hash: input.codeHash })
    .select(COLUMNS)
    .limit(1);
  // Two people choosing the same username at the same moment: the database's unique index lets only one in.
  if (answer.error?.code === "23505") return "taken";
  return toRecord(rows<ClientRow>("add a client", answer)[0]);
}

/** Replaces a client's access code; null when there is no such client. */
export async function setClientCode(id: string, codeHash: string): Promise<ClientRecord | null> {
  if (!isUuid(id)) return null;
  const changed = rows<ClientRow>("reset an access code", await db().from("clients").update({ code_hash: codeHash }).eq("id", id).select(COLUMNS));
  return changed[0] ? toRecord(changed[0]) : null;
}

/** Deletes a client, with their works and files (their objects are queued for deletion: see purgeStorage in lib/uploads.ts). */
export async function deleteClientRecord(id: string): Promise<void> {
  if (!isUuid(id)) return;
  must("delete a client", await db().from("clients").delete().eq("id", id));
}
