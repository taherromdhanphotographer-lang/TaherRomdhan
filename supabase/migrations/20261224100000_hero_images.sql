-- The photographs of the home page's hero wall, as the studio chose them, in order. No rows means the site's own set.

create table public.hero_images (
  file_id  uuid primary key references public.files (id) on delete cascade,
  position integer not null check (position >= 0)
);

create trigger hero_images_guard
  before insert or update of file_id on public.hero_images
  for each row execute function public.site_file_guard('image');

alter table public.hero_images enable row level security;
revoke all on public.hero_images from anon, authenticated;
grant all on public.hero_images to service_role;

-- A photograph the hero holds is in use: both clean-ups must know, or taking it out of the gallery would delete it.
create or replace function public.delete_unreferenced_files(p_ids uuid[]) returns integer
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  with gone as (
    delete from public.files f
    where f.id = any (p_ids)
      and f.storage in ('private', 'public')
      and not exists (select 1 from public.work_files x where x.file_id = f.id)
      and not exists (select 1 from public.collaboration_images x where x.file_id = f.id)
      and not exists (select 1 from public.collaboration_videos x where x.file_id = f.id)
      and not exists (select 1 from public.gallery_images x where x.file_id = f.id)
      and not exists (select 1 from public.hero_images x where x.file_id = f.id)
    returning 1
  )
  select count(*) into v_count from gone;
  return v_count;
end
$$;

create or replace function public.sweep_orphan_files(p_older_than interval default interval '1 day') returns integer
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  with gone as (
    delete from public.files f
    where f.storage in ('private', 'public')
      and f.created_at < now() - p_older_than
      and (
        f.status = 'pending'
        or (
          not exists (select 1 from public.work_files x where x.file_id = f.id)
          and not exists (select 1 from public.collaboration_images x where x.file_id = f.id)
          and not exists (select 1 from public.collaboration_videos x where x.file_id = f.id)
          and not exists (select 1 from public.gallery_images x where x.file_id = f.id)
          and not exists (select 1 from public.hero_images x where x.file_id = f.id)
        )
      )
    returning 1
  )
  select count(*) into v_count from gone;
  return v_count;
end
$$;

-- Sets the hero's photographs, in order, in one step. Photographs it no longer holds, and nothing else does, are deleted.
--   { "ok": true }   ·   { "ok": false, "reason": "file_unavailable" }
create function public.replace_hero_images(p_ids uuid[]) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_ids uuid[] := public.uniq_ids(p_ids);
  v_old uuid[];
begin
  if exists (
    select 1 from unnest(v_ids) as u(id)
    where not exists (
      select 1 from public.files f
      where f.id = u.id and f.kind = 'image' and f.status = 'ready' and f.storage <> 'private'
    )
  ) then
    return jsonb_build_object('ok', false, 'reason', 'file_unavailable');
  end if;

  select array(select file_id from public.hero_images) into v_old;
  -- "where true": Supabase refuses a delete with no condition.
  delete from public.hero_images where true;

  insert into public.hero_images (file_id, position)
  select u.id, (u.ord - 1)::integer from unnest(v_ids) with ordinality as u(id, ord);

  perform public.delete_unreferenced_files(v_old);
  return jsonb_build_object('ok', true);
end
$$;

revoke all on function public.replace_hero_images(uuid[]) from public, anon, authenticated;
grant execute on function public.replace_hero_images(uuid[]) to service_role;
