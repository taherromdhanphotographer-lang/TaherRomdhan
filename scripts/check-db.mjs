// Checks that the app can reach its database and that the schema is there. Read-only: it changes nothing and prints
// no secret (only table names and row counts).
//
//   node scripts/check-db.mjs
//
// It reads .env and .env.local the way the app does.

import { createClient } from "@supabase/supabase-js";

for (const file of [".env", ".env.local"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // The file is not there: fine, the variables may come from the environment.
  }
}

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error(
    `Missing: ${[!url && "SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL)", !key && "SUPABASE_SERVICE_ROLE_KEY"].filter(Boolean).join(", ")}.\nSee supabase/README.md.`,
  );
  process.exit(1);
}
if (process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY) {
  console.error("NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY is set: remove it. A NEXT_PUBLIC_ variable is sent to every browser.");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const tables = [
  "clients",
  "files",
  "storage_cleanup",
  "works",
  "work_files",
  "collab_categories",
  "collaborations",
  "collaboration_images",
  "collaboration_videos",
  "gallery_categories",
  "gallery_projects",
  "gallery_images",
  "hero_images",
  "reservations",
  "reservation_days",
  "collab_requests",
  "schedule_events",
];

let failed = 0;
for (const table of tables) {
  const { count, error } = await supabase.from(table).select("*", { count: "exact", head: true });
  if (error) {
    failed += 1;
    console.log(`FAIL  ${table.padEnd(22)} ${error.message} (${error.code ?? "?"})`);
  } else {
    console.log(`ok    ${table.padEnd(22)} ${count} rows`);
  }
}

const capacity = await supabase.rpc("day_capacity");
console.log(capacity.error ? `FAIL  day_capacity()  ${capacity.error.message}` : `ok    day_capacity()         ${capacity.data}`);
if (capacity.error) failed += 1;

const usage = await supabase.from("client_storage").select("client_id", { count: "exact", head: true });
console.log(usage.error ? `FAIL  client_storage   ${usage.error.message}` : `ok    client_storage         ${usage.count} rows`);
if (usage.error) failed += 1;

console.log(failed === 0 ? "\nThe database is reachable and the schema is complete." : `\n${failed} check(s) failed.`);
process.exit(failed === 0 ? 0 : 1);
