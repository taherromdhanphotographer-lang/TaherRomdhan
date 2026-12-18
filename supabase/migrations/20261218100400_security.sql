-- 5 of 5 · Security
--
-- Supabase puts the `public` schema on a web API that anyone holding the project's public (anon) key can call. This
-- site's data is not meant for that: every read and write goes through the Next.js server, which holds the SERVICE key
-- (a server-side environment variable, never NEXT_PUBLIC_*) and decides who may see what from its own session.
--
-- So, for every table: row level security is ON with no policy (a role without the bypass attribute sees no rows),
-- and the public roles get no privileges at all, on tables, views, sequences or functions. Two locks, so one slip in
-- either still leaves the data closed. `service_role` keeps full access: it bypasses row level security.
--
-- A new table later must do the same: `alter table … enable row level security;` and no grants to anon/authenticated.

do $$
declare
  t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end
$$;

-- What exists now.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- What is created later (by the role that runs the migrations).
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;

alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
