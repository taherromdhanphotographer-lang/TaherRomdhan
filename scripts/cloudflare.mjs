// Builds the site for Cloudflare Workers and deploys it: `npm run deploy` (or `npm run upload` to upload a version without going live).
//
// Why this is not just `opennextjs-cloudflare build && opennextjs-cloudflare deploy`: the OpenNext build copies the values of every
// .env file into the Worker's code. The Worker's secrets (the studio password, the database key) belong in Cloudflare's own secrets,
// where nobody can read them back (see .env.example), so for the build the .env files are put aside, and only what the build itself
// needs (the database address and key, to prerender the pages) is handed over in the environment, where it is not copied anywhere.
// The files are put back when the build is over, whatever happens.
//
//   node scripts/cloudflare.mjs deploy   build, then deploy
//   node scripts/cloudflare.mjs upload   build, then upload a new version (not live)
//   node scripts/cloudflare.mjs build    build only

import { existsSync, readFileSync, renameSync } from "node:fs";
import { spawnSync } from "node:child_process";

const action = process.argv[2];
if (!["deploy", "upload", "build"].includes(action ?? "")) {
  console.error("Usage: node scripts/cloudflare.mjs <deploy|upload|build>");
  process.exit(1);
}

const ENV_FILES = [".env", ".env.local", ".env.production", ".env.production.local", ".env.development", ".env.development.local", ".env.test", ".env.test.local"];
const ASIDE = ".aside-for-cloudflare-build";

/** What the build needs from the .env files: the database (to prerender the pages) and the public values. */
const NEEDED = (name) => name.startsWith("NEXT_PUBLIC_") || name === "SUPABASE_URL" || name === "SUPABASE_SERVICE_ROLE_KEY";

function parseEnvFile(path) {
  const values = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    let value = match[2];
    if (/^(["']).*\1$/.test(value)) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, "");
    values[match[1]] = value;
  }
  return values;
}

// Read first (in Next's order: .env, then the more specific files), then put aside.
const present = ENV_FILES.filter((file) => existsSync(file));
const fromFiles = {};
for (const file of present) for (const [name, value] of Object.entries(parseEnvFile(file))) if (NEEDED(name)) fromFiles[name] = value;

// The build prerenders the pages from the database, so it needs the database's address and key. Say so plainly, before a
// two-minute build fails with a stack trace. Only names are printed here, never values.
const seen = { ...fromFiles, ...process.env };
const has = (name) => Boolean(seen[name]?.trim());
const related = Object.keys(seen).filter((name) => /supa|^next_public|^session_secret|^admin_/i.test(name)).sort();
console.log(`Variables the build can see (names only): ${related.length ? related.join(", ") : "none of the expected ones"}`);
if (!has("SUPABASE_SERVICE_ROLE_KEY") || !(has("SUPABASE_URL") || has("NEXT_PUBLIC_SUPABASE_URL"))) {
  console.error(
    [
      "",
      "The build cannot start: the database variables are missing.",
      `  SUPABASE_SERVICE_ROLE_KEY: ${has("SUPABASE_SERVICE_ROLE_KEY") ? "found" : "MISSING"}`,
      `  SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL): ${has("SUPABASE_URL") || has("NEXT_PUBLIC_SUPABASE_URL") ? "found" : "MISSING"}`,
      "On Cloudflare, add them under the Worker's Settings > Builds > Build variables and secrets (the list for the build),",
      "not only under Settings > Variables and secrets (that one is for the running site). On your computer they come from .env.",
      "",
    ].join("\n"),
  );
  process.exit(1);
}

const moved = [];
function putAside() {
  for (const file of present) {
    renameSync(file, file + ASIDE);
    moved.push(file);
  }
}
function putBack() {
  while (moved.length) {
    const file = moved.pop();
    try {
      renameSync(file + ASIDE, file);
    } catch (error) {
      console.error(`Could not put ${file} back: it is saved as ${file + ASIDE}. Rename it by hand. (${error.message})`);
    }
  }
}
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    putBack();
    process.exit(130);
  });
}

// One command string (the arguments are fixed above, never from the outside), run through the shell: `npx` is a .cmd file on Windows.
const run = (args, env = process.env) => spawnSync(`npx opennextjs-cloudflare ${args.join(" ")}`, { stdio: "inherit", shell: true, env }).status ?? 1;

let status;
try {
  putAside();
  // Values already in the environment win over the files, as they do in Next.
  status = run(["build"], { ...fromFiles, ...process.env });
} finally {
  putBack();
}
if (status !== 0) process.exit(status);
if (action !== "build") process.exit(run([action]));
