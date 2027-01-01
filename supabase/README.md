# The database (Supabase Postgres)

The studio's data: clients and their works, the files (photographs and films), the public site's collaborations and
gallery, reservations, collaboration requests and the schedule. Today it is a JSON file (`.data/db.json`, `lib/db.ts`);
these migrations are what replaces it. The files themselves go to a private Cloudflare R2 bucket (lib/uploads.ts): the database only knows
where each one is.

## Create the project

1. In your Supabase organization, **New project**. Name it (for example `taher-romdhan`), choose a strong database
   password (keep it somewhere safe, the app does not need it), and pick the region closest to your clients and to the
   Vercel functions' region (Paris `eu-west-3` or Frankfurt `eu-central-1` for clients in Tunisia and Europe).
2. **Project Settings → API**: copy the **Project URL** and the **service_role** (secret) key into `.env.local`
   (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, see `.env.example`) and into the Vercel project's environment variables.
   The service key bypasses every restriction: never commit it, never expose it to the browser.

## Apply the migrations

Run the files of `supabase/migrations/`, **in order** (the numbers in their names are the order). Either:

- **SQL Editor** (no tools needed): open each file, paste it, **Run**. One at a time, in order.
- **CLI**: `npx supabase login`, then in this folder `npx supabase init` (once; it only adds `supabase/config.toml`),
  `npx supabase link --project-ref <your project ref>`, `npx supabase db push`.

Then run **`supabase/tests/smoke.sql`** the same way (paste it all and Run). It creates test rows, checks the rules,
rolls everything back, and answers `ALL CHECKS PASSED`. Anything else is an error starting with `FAIL` that names the
check that broke: send it to me. It is safe on a database that already has data.

## What is in it

| Migration | Contents |
| --- | --- |
| `…_clients_files_works` | `clients` (with a 50 GiB `quota_bytes` each), `files`, `works`, `work_files`, the `client_storage` view, the `storage_cleanup` queue |
| `…_site_content` | `collab_categories`, `collaborations` (+ images, videos), `gallery_categories`, `gallery_projects`, `gallery_images` |
| `…_bookings_requests_schedule` | `reservations` (+ days), `collab_requests`, `schedule_events`, the two-confirmed-per-day rule |
| `…_functions` | the writes that touch several rows, as functions: `save_work`, `reserve_file`, `save_collaboration`, reorders… |
| `…_security` | row level security on every table, no privileges for the public roles |
| `…_session_type_optional` | a reservation may have no session type (the booking form does not ask for one) |
| `…_hero_images` | `hero_images` (the home page's hero photographs) and `replace_hero_images` |
| `…_packs` | `packs` (the home page's packages, starting with three samples), `save_pack` and `move_pack` |
| `…_free_requests` | `add_reservation` accepts a request for any day; only confirmed bookings are limited |
| `…_short_phones` | rewrites older `+216` reservation numbers as 8 digits |
| `…_packs_french` | French columns for `packs`, and `save_pack` writing them |

### Files

A file's bytes are never in the database. `files.storage` says where they are:

- `private`: a Cloudflare R2 bucket that is never public: a client's own work (`owner_client_id` says whose).
- `public`: the same bucket, under `public/`: the collaborations (served through `/media`).
- `static`: the site's own library in `/public` (`key` is the path, like `/photos/x.jpg`). The demo works use these.

An upload is two calls: `reserve_file` (checks the client's quota, records the file as `pending`), then, once the server
has verified the object in R2, `finish_file` (marks it `ready`). Only `ready` files can be in a work, a collaboration or
the gallery, and a private file can only be in a work of the client who owns it (a trigger enforces it, not just the app).

When a file's row goes (its work, project or client was deleted, or it was taken out and nothing else uses it), its
object keys are queued in `storage_cleanup`; the server deletes the objects from R2 and then the queue entries. Uploads
that never finished, and files uploaded in a dialog that was never saved, are removed by `sweep_orphan_files()`.

### Writes are functions

`supabase-js` sends one statement at a time, so anything that must change several rows together is a function, called
with `supabase.rpc('save_work', { … })`. Each runs in one transaction and returns `{ "ok": true, … }` or
`{ "ok": false, "reason": "…" }`; the application turns a reason into the message the studio reads. Reservations take a
lock so that "check the day, then save" cannot be raced, and a trigger refuses to commit more than two confirmed
reservations on a day whatever wrote them (`day_capacity()` is 2: change it together with `DAY_CAPACITY` in
`lib/availability.ts`).

### Security

Every table has row level security on with **no policy**, and the `anon` and `authenticated` roles have no privileges
on anything. The public key can therefore read and write nothing: every request goes through the Next.js server with the
service key, which decides who may see what from its own session cookie (`lib/auth.ts`). A new table must do the same:
`alter table … enable row level security;` and no grants to the public roles.

### Error codes the data layer maps

Refusals the functions know about come back as `{ "ok": false, "reason": … }`. A few come straight from the tables' own
rules and surface as errors with a SQLSTATE: `23505` a repeated username, email, slug or category name; `23001` deleting a
collaboration category that still has collaborations in it (`ON DELETE RESTRICT` reports 23001, not 23503); `23514` a
value a check refuses (an empty title, a `done` reservation that is not confirmed…). A trigger refusing a file has its
own message: `file_not_yours`, `file_not_ready`, `file_not_public`, `file_wrong_kind`; and `day_full` refuses an overbooked day.

## Checked on

The migrations and `smoke.sql` pass on PostgreSQL 18 (Supabase runs 15 or 17: nothing here needs more than 15), and
the two reasons for the functions were raced with parallel connections: six simultaneous confirmed bookings for one
day leave exactly two, and six simultaneous 300-byte uploads against a 1000-byte quota reserve exactly three.

## Fill it, and test the app against it

```
npm run db:check              reads every table: is the database reachable and the schema complete?
npm run db:seed               the site's collaborations and gallery (lib/content.ts) + demo clients, works and reservations
npm run db:seed -- --site-only   only what a live site needs (no demo clients: their access codes are in the repository)
npm run db:test               tests every read and write the app makes; makes its own "zz" rows and deletes them again
```

The seed changes nothing that is already there, so it can be run again. A new database must be seeded with `--site-only` at least
once, or the public site shows no collaborations and no gallery.

## Types

Once the migrations are applied, generate the TypeScript types for the data layer:

```
npx supabase gen types typescript --project-id <your project ref> --schema public > lib/database.types.ts
```
