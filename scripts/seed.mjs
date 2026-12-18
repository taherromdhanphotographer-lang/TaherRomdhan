// Fills a new database with the site's starting content and, for development, demo data. It changes nothing that is already there.
//
//   npm run db:seed                  the site (collaborations, gallery) and the demo (clients, works, reservations)
//   npm run db:seed -- --site-only   only the site: what a live database needs
//   npm run db:seed -- --demo-only   only the demo
//
// The demo's clients have access codes that are in the repository: never load the demo into the database of a live site.

import { register } from "node:module";

for (const file of [".env", ".env.local"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // The file is not there: the variables may come from the environment.
  }
}

const args = new Set(process.argv.slice(2));
const site = !args.has("--demo-only");
const demo = !args.has("--site-only");

if (!(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error("The database is not set up: SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY are needed. See supabase/README.md.");
  process.exit(1);
}

register("./ts-resolve.mjs", import.meta.url);
const { seedSite, seedDemo, DEMO_CLIENTS } = await import("../lib/seed.ts");

try {
  if (site) for (const line of await seedSite()) console.log(line);
  if (demo) {
    for (const line of await seedDemo()) console.log(line);
    console.log("\nDemo clients sign in at /login (Client area) with:");
    for (const client of DEMO_CLIENTS) console.log(`  ${client.username.padEnd(18)} ${client.code}`);
  }
  console.log("\nDone.");
} catch (error) {
  console.error("\nSeeding stopped:", error instanceof Error ? error.message : error);
  process.exit(1);
}
