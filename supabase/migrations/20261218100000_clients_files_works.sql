-- 1 of 5 · Clients, files and works
--
-- What the client area is made of: who the clients are, the files (photographs and films) and the
-- works that group a client's files. Everything is reached through the Next.js server with the
-- service key; nothing here is readable with the public key (see the last migration).
--
-- Files: the bytes live in Cloudflare R2 (or, for the site's own library, in the repository's /public
-- folder); this table only knows where. `storage` says which:
--   private  an R2 bucket that is never public. A client's own work; `owner_client_id` says whose.
--   public   an R2 bucket served on the site's own domain. The collaborations and gallery on the public pages.
--   static   a file of the site's own library, kept in /public; `key` is its path ("/photos/x.jpg").

-- A number that grows with time: the default `position` of a new list entry puts it after the others.
create function public.next_position() returns bigint
language sql volatile
set search_path = public, pg_temp
as $$ select (extract(epoch from clock_timestamp()) * 1000000)::bigint $$;

/* ------------------------------------------------------------------ Clients */

create table public.clients (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 120),
  -- What the client types, with their access code, to sign in. Clients added before usernames existed have none
  -- and sign in with their email.
  username    text check (username ~ '^[a-z0-9][a-z0-9._-]{2,31}$'),
  -- Empty for a client added with a username. Only the older clients have one.
  email       text not null default '',
  address     text not null default '',
  phone       text not null default '',
  -- The name of the collaboration, when the client is a collaborator. Empty when not.
  collab      text not null default '',
  company     text not null default '',
  -- scrypt hash of the access code (see lib/secrets.ts). Never leaves the server.
  code_hash   text not null,
  -- How much the client's files may take in all: 50 GiB unless the studio says otherwise.
  quota_bytes bigint not null default 53687091200 check (quota_bytes >= 0),
  created_at  timestamptz not null default now()
);

create unique index clients_username_key on public.clients (username) where username is not null;
create unique index clients_email_key on public.clients (lower(email)) where email <> '';
create index clients_created_idx on public.clients (created_at desc);

/* -------------------------------------------------------------------- Files */

create table public.files (
  id              uuid primary key default gen_random_uuid(),
  storage         text not null check (storage in ('private', 'public', 'static')),
  -- The object key in the bucket, or the path under /public for a static file.
  key             text not null check (key <> ''),
  kind            text not null check (kind in ('image', 'video')),
  -- The file's own name, as it was on the studio's computer.
  name            text not null default '',
  content_type    text not null default '',
  size_bytes      bigint not null default 0 check (size_bytes >= 0),
  width           integer check (width > 0),
  height          integer check (height > 0),
  -- Smaller copies made in the browser at upload time, in the same bucket: the grid shows `thumb_key`, the viewer
  -- `preview_key`, only a download takes the original. A film's cover is `poster_key`.
  thumb_key       text,
  preview_key     text,
  poster_key      text,
  -- Whose work it is. Set on every private file, never on any other.
  owner_client_id uuid references public.clients (id) on delete cascade,
  -- pending: the upload has started (its size counts against the quota) · ready: it finished and was verified.
  status          text not null default 'pending' check (status in ('pending', 'ready')),
  -- The id of a multipart upload that is still going on.
  upload_id       text,
  created_at      timestamptz not null default now(),
  ready_at        timestamptz,
  constraint files_storage_rules check (
    case storage
      when 'private' then owner_client_id is not null
      when 'public' then owner_client_id is null
      else owner_client_id is null and left(key, 1) = '/' and status = 'ready'
    end
  ),
  constraint files_key_unique unique (storage, key)
);

create index files_owner_idx on public.files (owner_client_id) where owner_client_id is not null;
create index files_pending_idx on public.files (created_at) where status = 'pending';

/* ---------------------------------------------- Objects waiting to be deleted */

-- Deleting a file's row (alone, or because its client, work or project went) cannot delete its objects in R2:
-- the database does not talk to R2. So the row's keys are queued here, and the server (or a scheduled job)
-- deletes the objects, then the queue entries. A queue entry with an upload_id is a multipart upload to abort.
create table public.storage_cleanup (
  id         bigint generated always as identity primary key,
  storage    text not null check (storage in ('private', 'public')),
  key        text not null,
  upload_id  text,
  created_at timestamptz not null default now()
);

create function public.files_queue_cleanup() returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if old.storage = 'static' then
    return null;
  end if;
  if old.status = 'pending' and old.upload_id is not null then
    insert into public.storage_cleanup (storage, key, upload_id) values (old.storage, old.key, old.upload_id);
  end if;
  insert into public.storage_cleanup (storage, key)
  select old.storage, k
  from unnest(array[old.key, old.thumb_key, old.preview_key, old.poster_key]) as k
  where k is not null;
  return null;
end
$$;

create trigger files_queue_cleanup
  after delete on public.files
  for each row execute function public.files_queue_cleanup();

/* -------------------------------------------------------------------- Works */

create table public.works (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null references public.clients (id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 120),
  -- One of the studio's categories (WORK_CATEGORIES in lib/dashboard.ts). The app checks the list; a new one needs no migration.
  category     text not null check (char_length(btrim(category)) between 1 and 60),
  shot_on      date not null,
  stage        text not null default 'booked' check (stage in ('booked', 'shot', 'editing', 'delivered')),
  -- A note from the photographer to the client.
  note         text not null default '',
  delivered_on date,
  created_at   timestamptz not null default now(),
  -- A work is delivered exactly when it has a delivery date.
  constraint works_delivered_rule check ((stage = 'delivered') = (delivered_on is not null))
);

create index works_client_idx on public.works (client_id, shot_on desc);

-- The photographs and films of a work, in order (the first photograph is the cover).
create table public.work_files (
  work_id  uuid not null references public.works (id) on delete cascade,
  file_id  uuid not null references public.files (id) on delete cascade,
  position integer not null check (position >= 0),
  primary key (work_id, file_id),
  constraint work_files_position unique (work_id, position) deferrable initially deferred
);

create index work_files_file_idx on public.work_files (file_id);

-- A work may only hold files that are ready and that its own client owns (or the site's static library): a private
-- file of one client can never end up in another client's work, whatever the application does.
create function public.work_files_guard() returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  f public.files;
  w_client uuid;
begin
  select * into f from public.files where id = new.file_id;
  if not found then
    raise exception 'file_missing';
  end if;
  select client_id into w_client from public.works where id = new.work_id;
  if f.status <> 'ready' then
    raise exception 'file_not_ready';
  end if;
  if f.storage = 'public' then
    raise exception 'file_not_allowed';
  end if;
  if f.storage = 'private' and f.owner_client_id is distinct from w_client then
    raise exception 'file_not_yours';
  end if;
  return new;
end
$$;

create trigger work_files_guard
  before insert or update of work_id, file_id on public.work_files
  for each row execute function public.work_files_guard();

-- How much of its quota each client has used. Pending uploads count: their size is reserved.
create view public.client_storage with (security_invoker = true) as
select
  c.id as client_id,
  c.quota_bytes,
  coalesce(sum(f.size_bytes), 0)::bigint as used_bytes
from public.clients c
left join public.files f on f.owner_client_id = c.id
group by c.id, c.quota_bytes;
