-- 2 of 5 · What the public site shows: collaborations and the "Selected Photographs" gallery
--
-- Both are edited by the studio in the dashboard. Their photographs and films are rows of `files`
-- (in the public bucket, or the site's static library), so a file has one place where its size, cover and keys live.
--
-- Lists are kept in order with a `position`: the smaller comes first. A new entry takes the next number
-- (`next_position()`), the functions of migration 4 renumber a list when the studio reorders it.

/* ---------------------------------------------------- Files of the public site */

-- A file in a collaboration or the gallery must be ready, public (or static), and of the kind the place wants:
-- 'image' for a photograph, 'video' for a film. Used as a trigger with that kind as its argument.
create function public.site_file_guard() returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  f public.files;
begin
  select * into f from public.files where id = new.file_id;
  if not found then
    raise exception 'file_missing';
  end if;
  if f.status <> 'ready' then
    raise exception 'file_not_ready';
  end if;
  if f.storage = 'private' then
    raise exception 'file_not_public';
  end if;
  if f.kind <> tg_argv[0] then
    raise exception 'file_wrong_kind';
  end if;
  return new;
end
$$;

/* ------------------------------------------------------------ Collaborations */

-- The categories of the collaborations page (the "All" tab is added by the page itself, so no category may take its name).
create table public.collab_categories (
  id       uuid primary key default gen_random_uuid(),
  name     text not null check (name = btrim(name) and char_length(name) between 1 and 24 and lower(name) <> 'all'),
  position bigint not null default public.next_position()
);

create unique index collab_categories_name_key on public.collab_categories (lower(name));

create table public.collaborations (
  id           uuid primary key default gen_random_uuid(),
  -- Short, unique, URL-safe id: the address of its page.
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  position     bigint not null default public.next_position(),
  -- The brand, venue or artist the work was made with.
  partner      text not null check (char_length(btrim(partner)) between 1 and 120),
  title        text not null check (char_length(btrim(title)) between 1 and 120),
  -- A category cannot be deleted while a collaboration is in it.
  category_id  uuid not null references public.collab_categories (id) on delete restrict,
  year         text not null check (year ~ '^[0-9]{4}$'),
  location     text not null default '',
  -- What the photographer did on the project.
  role         text not null default '',
  -- One line, shown on the card.
  summary      text not null check (char_length(btrim(summary)) between 1 and 600),
  -- The story, one paragraph per entry.
  story        text[] not null default '{}',
  deliverables text[] not null default '{}',
  -- [{ "role": "Art direction", "name": "…" }, …]
  credits      jsonb not null default '[]' check (jsonb_typeof(credits) = 'array'),
  quote_text   text,
  quote_by     text,
  created_at   timestamptz not null default now(),
  constraint collaborations_quote_pair check ((quote_text is null) = (quote_by is null))
);

create index collaborations_position_idx on public.collaborations (position);
create index collaborations_category_idx on public.collaborations (category_id);

-- The photographs of a collaboration, cover first (the lowest position is the cover).
create table public.collaboration_images (
  collaboration_id uuid not null references public.collaborations (id) on delete cascade,
  file_id          uuid not null references public.files (id) on delete cascade,
  alt              text not null default '',
  position         integer not null check (position >= 0),
  primary key (collaboration_id, file_id),
  constraint collaboration_images_position unique (collaboration_id, position) deferrable initially deferred
);

create index collaboration_images_file_idx on public.collaboration_images (file_id);

create trigger collaboration_images_guard
  before insert or update of file_id on public.collaboration_images
  for each row execute function public.site_file_guard('image');

-- The films of a collaboration, shown after the photographs. A film's cover is its file's poster_key.
create table public.collaboration_videos (
  collaboration_id uuid not null references public.collaborations (id) on delete cascade,
  file_id          uuid not null references public.files (id) on delete cascade,
  title            text not null default '',
  position         integer not null check (position >= 0),
  primary key (collaboration_id, file_id),
  constraint collaboration_videos_position unique (collaboration_id, position) deferrable initially deferred
);

create index collaboration_videos_file_idx on public.collaboration_videos (file_id);

create trigger collaboration_videos_guard
  before insert or update of file_id on public.collaboration_videos
  for each row execute function public.site_file_guard('video');

/* ------------------------------------------------------------------ Gallery */

-- The tabs of the gallery (the "All" tab is the gallery's own).
create table public.gallery_categories (
  id       uuid primary key default gen_random_uuid(),
  name     text not null check (name = btrim(name) and char_length(name) between 1 and 24 and lower(name) <> 'all'),
  position bigint not null default public.next_position()
);

create unique index gallery_categories_name_key on public.gallery_categories (lower(name));

-- A project is a card of the gallery: its photographs, the first being the cover.
create table public.gallery_projects (
  id          uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.gallery_categories (id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 120),
  position    bigint not null default public.next_position()
);

create index gallery_projects_category_idx on public.gallery_projects (category_id, position);

create table public.gallery_images (
  project_id uuid not null references public.gallery_projects (id) on delete cascade,
  file_id    uuid not null references public.files (id) on delete cascade,
  alt        text not null default '',
  position   integer not null check (position >= 0),
  primary key (project_id, file_id),
  constraint gallery_images_position unique (project_id, position) deferrable initially deferred
);

create index gallery_images_file_idx on public.gallery_images (file_id);

create trigger gallery_images_guard
  before insert or update of file_id on public.gallery_images
  for each row execute function public.site_file_guard('image');
