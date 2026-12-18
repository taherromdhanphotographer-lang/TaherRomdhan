-- 4 of 5 · Functions for the writes that touch several rows
--
-- supabase-js sends one statement at a time, so anything that must change several rows together (save a work and
-- its files, reserve space against a quota, reorder a list) is a function, called with `supabase.rpc(...)`. A
-- function runs in one transaction: it all happens or none of it does.
--
-- They return jsonb: { "ok": true, ... } or { "ok": false, "reason": "..." }, for refusals the application explains to
-- the studio. Anything unexpected (a bad value the table's checks refuse) is an error, as usual.
--
-- Files nothing uses any more are deleted with their last user (`delete_unreferenced_files`), which queues their objects
-- for deletion in R2 (see `storage_cleanup` and its trigger in migration 1).

/* ----------------------------------------------------------------- Helpers */

-- The ids without repeats, in the order they first appear.
create function public.uniq_ids(p_ids uuid[]) returns uuid[]
language sql immutable
set search_path = public, pg_temp
as $$
  select coalesce(array_agg(s.id order by s.first_pos), '{}'::uuid[])
  from (
    select t.id, min(t.ord) as first_pos
    from unnest(p_ids) with ordinality as t(id, ord)
    where t.id is not null
    group by t.id
  ) s
$$;

-- Deletes those files that no work, collaboration or gallery project holds any more. Static files (the site's own library)
-- are never deleted. Returns how many were.
create function public.delete_unreferenced_files(p_ids uuid[]) returns integer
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
    returning 1
  )
  select count(*) into v_count from gone;
  return v_count;
end
$$;

-- Deletes files nobody uses that are older than `p_older_than`: uploads that never finished, and files uploaded in a
-- dialog that was closed without saving. Run it now and then (a scheduled job). Returns how many were deleted.
create function public.sweep_orphan_files(p_older_than interval default interval '1 day') returns integer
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
        )
      )
    returning 1
  )
  select count(*) into v_count from gone;
  return v_count;
end
$$;

/* ------------------------------------------------------------------- Files */

/*
 * Starts an upload: reserves the file's size against its client's quota, and records it as 'pending'. The caller chooses
 * the id (so it can build the object key from it), then starts the upload in R2 and records its id with
 * `update files set upload_id = …`.
 *
 *   { "ok": true, "id": "…", "used": <bytes with this file>, "quota": <bytes> }
 *   { "ok": false, "reason": "no_client" }
 *   { "ok": false, "reason": "quota", "used": …, "quota": …, "requested": … }
 *
 * The client's row is locked while this runs, so two uploads starting together cannot both take the last of the space.
 */
create function public.reserve_file(
  p_id           uuid,
  p_storage      text,
  p_owner        uuid,
  p_key          text,
  p_kind         text,
  p_name         text,
  p_content_type text,
  p_size         bigint,
  p_width        integer default null,
  p_height       integer default null
) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_quota bigint;
  v_used  bigint := 0;
begin
  if p_storage not in ('private', 'public') then
    raise exception 'invalid_storage';
  end if;

  if p_storage = 'private' then
    select quota_bytes into v_quota from public.clients where id = p_owner for update;
    if not found then
      return jsonb_build_object('ok', false, 'reason', 'no_client');
    end if;
    select coalesce(sum(size_bytes), 0) into v_used from public.files where owner_client_id = p_owner;
    if v_used + p_size > v_quota then
      return jsonb_build_object('ok', false, 'reason', 'quota', 'used', v_used, 'quota', v_quota, 'requested', p_size);
    end if;
  end if;

  insert into public.files (id, storage, key, kind, name, content_type, size_bytes, width, height, owner_client_id, status)
  values (p_id, p_storage, p_key, p_kind, coalesce(p_name, ''), coalesce(p_content_type, ''), p_size, p_width, p_height,
          case when p_storage = 'private' then p_owner end, 'pending');

  return jsonb_build_object('ok', true, 'id', p_id, 'used', v_used + p_size, 'quota', v_quota);
end
$$;

/*
 * Ends an upload once the server has checked the object in R2: the file is 'ready'. Safe to call twice.
 * The size is the one measured in R2 (it should equal the one reserved).
 *
 *   { "ok": true }   ·   { "ok": false, "reason": "missing" }
 */
create function public.finish_file(
  p_id          uuid,
  p_size        bigint default null,
  p_width       integer default null,
  p_height      integer default null,
  p_thumb_key   text default null,
  p_preview_key text default null,
  p_poster_key  text default null
) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
begin
  update public.files
  set status = 'ready',
      ready_at = coalesce(ready_at, now()),
      upload_id = null,
      size_bytes = coalesce(p_size, size_bytes),
      width = coalesce(p_width, width),
      height = coalesce(p_height, height),
      thumb_key = coalesce(p_thumb_key, thumb_key),
      preview_key = coalesce(p_preview_key, preview_key),
      poster_key = coalesce(p_poster_key, poster_key)
  where id = p_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'missing');
  end if;
  return jsonb_build_object('ok', true);
end
$$;

/* ------------------------------------------------------------------- Works */

/*
 * Creates a work (p_id null) or changes one, with its files, in one step. The photographs and films are lists of file
 * ids, in order. A file must be ready, of the right kind, and either this client's own or one of the static library: one
 * client's file can never go in another client's work. Delivering sets the date once; reopening clears it. Files that were
 * in the work and are not any more, and are in no other, are deleted.
 *
 *   { "ok": true, "id": "…" }
 *   { "ok": false, "reason": "no_client" | "no_work" | "photo_unavailable" | "film_unavailable" | "empty" }
 */
create function public.save_work(
  p_id        uuid,
  p_client_id uuid,
  p_title     text,
  p_category  text,
  p_shot_on   date,
  p_stage     text,
  p_note      text,
  p_photos    uuid[],
  p_films     uuid[]
) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_photos uuid[] := public.uniq_ids(p_photos);
  v_films  uuid[] := public.uniq_ids(p_films);
  v_id     uuid;
  v_old    uuid[] := '{}';
begin
  perform 1 from public.clients where id = p_client_id for share;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_client');
  end if;

  if exists (
    select 1 from unnest(v_photos) as u(id)
    where not exists (
      select 1 from public.files f
      where f.id = u.id and f.kind = 'image' and f.status = 'ready'
        and (f.storage = 'static' or (f.storage = 'private' and f.owner_client_id = p_client_id))
    )
  ) then
    return jsonb_build_object('ok', false, 'reason', 'photo_unavailable');
  end if;

  if exists (
    select 1 from unnest(v_films) as u(id)
    where not exists (
      select 1 from public.files f
      where f.id = u.id and f.kind = 'video' and f.status = 'ready'
        and (f.storage = 'static' or (f.storage = 'private' and f.owner_client_id = p_client_id))
    )
  ) then
    return jsonb_build_object('ok', false, 'reason', 'film_unavailable');
  end if;

  if p_stage = 'delivered' and cardinality(v_photos) + cardinality(v_films) = 0 then
    return jsonb_build_object('ok', false, 'reason', 'empty');
  end if;

  if p_id is null then
    insert into public.works (client_id, title, category, shot_on, stage, note, delivered_on)
    values (p_client_id, p_title, p_category, p_shot_on, p_stage, coalesce(p_note, ''),
            case when p_stage = 'delivered' then current_date end)
    returning id into v_id;
  else
    select array(select file_id from public.work_files where work_id = p_id) into v_old;
    update public.works
    set title = p_title,
        category = p_category,
        shot_on = p_shot_on,
        stage = p_stage,
        note = coalesce(p_note, ''),
        delivered_on = case when p_stage = 'delivered' then coalesce(delivered_on, current_date) else null end
    where id = p_id and client_id = p_client_id
    returning id into v_id;
    if v_id is null then
      return jsonb_build_object('ok', false, 'reason', 'no_work');
    end if;
    delete from public.work_files where work_id = v_id;
  end if;

  insert into public.work_files (work_id, file_id, position)
  select v_id, u.id, (u.ord - 1)::integer
  from unnest(v_photos || v_films) with ordinality as u(id, ord);

  perform public.delete_unreferenced_files(v_old);
  return jsonb_build_object('ok', true, 'id', v_id);
end
$$;

-- Deletes a work and the files only it held (their objects are queued for deletion).
create function public.delete_work(p_id uuid) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_old uuid[];
  v_id  uuid;
begin
  select array(select file_id from public.work_files where work_id = p_id) into v_old;
  delete from public.works where id = p_id returning id into v_id;
  if v_id is null then
    return jsonb_build_object('ok', false, 'reason', 'missing');
  end if;
  perform public.delete_unreferenced_files(v_old);
  return jsonb_build_object('ok', true);
end
$$;

/* ----------------------------------------------------------- Collaborations */

/*
 * Creates a collaboration (p_id null) or changes one, with its photographs and films, in one step. p_data:
 *
 *   { "slug", "title", "partner", "category_id", "year", "summary",            required (slug only for a new one)
 *     "images": [{ "file_id", "alt" }, …]   cover first, at least one,
 *     "videos": [{ "file_id", "title" }, …],
 *     "location", "role", "story": [..], "deliverables": [..], "credits": [..], "quote": { "text", "by" } | null }
 *                                         the last line changes only what it names (a change leaves the rest as it was)
 *
 * A new collaboration goes first in the list. The files must be ready, not private, and of the right kind.
 *
 *   { "ok": true, "id": "…", "slug": "…" }
 *   { "ok": false, "reason": "no_category" | "no_images" | "file_unavailable" | "slug_taken" | "no_collab" }
 */
create function public.save_collaboration(p_id uuid, p_data jsonb) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_id     uuid;
  v_old    uuid[] := '{}';
  v_images jsonb := coalesce(p_data -> 'images', '[]'::jsonb);
  v_videos jsonb := coalesce(p_data -> 'videos', '[]'::jsonb);
begin
  if not exists (select 1 from public.collab_categories where id = (p_data ->> 'category_id')::uuid) then
    return jsonb_build_object('ok', false, 'reason', 'no_category');
  end if;
  if jsonb_array_length(v_images) = 0 then
    return jsonb_build_object('ok', false, 'reason', 'no_images');
  end if;

  if exists (
    select 1 from jsonb_array_elements(v_images) as e
    where not exists (
      select 1 from public.files f
      where f.id = (e.value ->> 'file_id')::uuid and f.kind = 'image' and f.status = 'ready' and f.storage <> 'private'
    )
  ) or exists (
    select 1 from jsonb_array_elements(v_videos) as e
    where not exists (
      select 1 from public.files f
      where f.id = (e.value ->> 'file_id')::uuid and f.kind = 'video' and f.status = 'ready' and f.storage <> 'private'
    )
  ) then
    return jsonb_build_object('ok', false, 'reason', 'file_unavailable');
  end if;

  if p_id is null then
    begin
      insert into public.collaborations (
        slug, position, partner, title, category_id, year, location, role, summary, story, deliverables, credits, quote_text, quote_by
      )
      values (
        p_data ->> 'slug',
        -- The newest goes first: before every entry already there.
        (select coalesce(min(position), 0) - 1 from public.collaborations),
        p_data ->> 'partner',
        p_data ->> 'title',
        (p_data ->> 'category_id')::uuid,
        p_data ->> 'year',
        coalesce(p_data ->> 'location', ''),
        coalesce(p_data ->> 'role', ''),
        p_data ->> 'summary',
        array(select jsonb_array_elements_text(p_data -> 'story')),
        array(select jsonb_array_elements_text(p_data -> 'deliverables')),
        coalesce(p_data -> 'credits', '[]'::jsonb),
        p_data #>> '{quote,text}',
        p_data #>> '{quote,by}'
      )
      returning id into v_id;
    exception when unique_violation then
      return jsonb_build_object('ok', false, 'reason', 'slug_taken');
    end;
  else
    select array(
      select file_id from public.collaboration_images where collaboration_id = p_id
      union
      select file_id from public.collaboration_videos where collaboration_id = p_id
    ) into v_old;

    update public.collaborations
    set title = p_data ->> 'title',
        partner = p_data ->> 'partner',
        category_id = (p_data ->> 'category_id')::uuid,
        year = p_data ->> 'year',
        summary = p_data ->> 'summary',
        location = case when p_data ? 'location' then coalesce(p_data ->> 'location', '') else location end,
        role = case when p_data ? 'role' then coalesce(p_data ->> 'role', '') else role end,
        story = case when p_data ? 'story' then array(select jsonb_array_elements_text(p_data -> 'story')) else story end,
        deliverables = case when p_data ? 'deliverables' then array(select jsonb_array_elements_text(p_data -> 'deliverables')) else deliverables end,
        credits = case when p_data ? 'credits' then coalesce(p_data -> 'credits', '[]'::jsonb) else credits end,
        quote_text = case when p_data ? 'quote' then p_data #>> '{quote,text}' else quote_text end,
        quote_by = case when p_data ? 'quote' then p_data #>> '{quote,by}' else quote_by end
    where id = p_id
    returning id into v_id;
    if v_id is null then
      return jsonb_build_object('ok', false, 'reason', 'no_collab');
    end if;

    delete from public.collaboration_images where collaboration_id = v_id;
    delete from public.collaboration_videos where collaboration_id = v_id;
  end if;

  insert into public.collaboration_images (collaboration_id, file_id, alt, position)
  select v_id, (e.value ->> 'file_id')::uuid, coalesce(e.value ->> 'alt', ''), (e.ordinality - 1)::integer
  from jsonb_array_elements(v_images) with ordinality as e(value, ordinality)
  on conflict (collaboration_id, file_id) do nothing;

  insert into public.collaboration_videos (collaboration_id, file_id, title, position)
  select v_id, (e.value ->> 'file_id')::uuid, coalesce(e.value ->> 'title', ''), (e.ordinality - 1)::integer
  from jsonb_array_elements(v_videos) with ordinality as e(value, ordinality)
  on conflict (collaboration_id, file_id) do nothing;

  perform public.delete_unreferenced_files(v_old);
  return jsonb_build_object('ok', true, 'id', v_id, 'slug', (select slug from public.collaborations where id = v_id));
end
$$;

create function public.delete_collaboration(p_id uuid) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_old uuid[];
  v_id  uuid;
begin
  select array(
    select file_id from public.collaboration_images where collaboration_id = p_id
    union
    select file_id from public.collaboration_videos where collaboration_id = p_id
  ) into v_old;
  delete from public.collaborations where id = p_id returning id into v_id;
  if v_id is null then
    return jsonb_build_object('ok', false, 'reason', 'missing');
  end if;
  perform public.delete_unreferenced_files(v_old);
  return jsonb_build_object('ok', true);
end
$$;

/* --------------------------------------------------------------- Reordering */

-- Each takes the ids in the order they should now be shown and numbers them 1, 2, 3… (an entry not listed keeps its place
-- after the listed ones). Returns how many were renumbered.

create function public.reorder_collaborations(p_ids uuid[]) returns integer
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  with moved as (
    update public.collaborations c
    set position = t.ord
    from unnest(public.uniq_ids(p_ids)) with ordinality as t(id, ord)
    where c.id = t.id
    returning 1
  )
  select count(*) into v_count from moved;
  return v_count;
end
$$;

create function public.reorder_collab_categories(p_ids uuid[]) returns integer
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  with moved as (
    update public.collab_categories c
    set position = t.ord
    from unnest(public.uniq_ids(p_ids)) with ordinality as t(id, ord)
    where c.id = t.id
    returning 1
  )
  select count(*) into v_count from moved;
  return v_count;
end
$$;

create function public.reorder_gallery_categories(p_ids uuid[]) returns integer
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  with moved as (
    update public.gallery_categories c
    set position = t.ord
    from unnest(public.uniq_ids(p_ids)) with ordinality as t(id, ord)
    where c.id = t.id
    returning 1
  )
  select count(*) into v_count from moved;
  return v_count;
end
$$;

create function public.reorder_gallery_projects(p_category uuid, p_ids uuid[]) returns integer
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  with moved as (
    update public.gallery_projects p
    set position = t.ord
    from unnest(public.uniq_ids(p_ids)) with ordinality as t(id, ord)
    where p.id = t.id and p.category_id = p_category
    returning 1
  )
  select count(*) into v_count from moved;
  return v_count;
end
$$;

/* ------------------------------------------------------------------ Gallery */

/*
 * Sets the photographs of a gallery project, in order (the first is the cover): p_items is
 * [{ "file_id", "alt" }, …]. Files the project no longer holds, and nothing else does, are deleted.
 *
 *   { "ok": true }   ·   { "ok": false, "reason": "no_project" | "file_unavailable" }
 */
create function public.replace_gallery_images(p_project uuid, p_items jsonb) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_old uuid[];
begin
  if not exists (select 1 from public.gallery_projects where id = p_project) then
    return jsonb_build_object('ok', false, 'reason', 'no_project');
  end if;

  if exists (
    select 1 from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) as e
    where not exists (
      select 1 from public.files f
      where f.id = (e.value ->> 'file_id')::uuid and f.kind = 'image' and f.status = 'ready' and f.storage <> 'private'
    )
  ) then
    return jsonb_build_object('ok', false, 'reason', 'file_unavailable');
  end if;

  select array(select file_id from public.gallery_images where project_id = p_project) into v_old;
  delete from public.gallery_images where project_id = p_project;

  insert into public.gallery_images (project_id, file_id, alt, position)
  select p_project, (e.value ->> 'file_id')::uuid, coalesce(e.value ->> 'alt', ''), (e.ordinality - 1)::integer
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as e(value, ordinality)
  on conflict (project_id, file_id) do nothing;

  perform public.delete_unreferenced_files(v_old);
  return jsonb_build_object('ok', true);
end
$$;

create function public.delete_gallery_project(p_id uuid) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_old uuid[];
  v_id  uuid;
begin
  select array(select file_id from public.gallery_images where project_id = p_id) into v_old;
  delete from public.gallery_projects where id = p_id returning id into v_id;
  if v_id is null then
    return jsonb_build_object('ok', false, 'reason', 'missing');
  end if;
  perform public.delete_unreferenced_files(v_old);
  return jsonb_build_object('ok', true);
end
$$;

-- Deletes a category with its projects and their photographs.
create function public.delete_gallery_category(p_id uuid) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_old uuid[];
  v_id  uuid;
begin
  select array(
    select gi.file_id
    from public.gallery_images gi
    join public.gallery_projects gp on gp.id = gi.project_id
    where gp.category_id = p_id
  ) into v_old;
  delete from public.gallery_categories where id = p_id returning id into v_id;
  if v_id is null then
    return jsonb_build_object('ok', false, 'reason', 'missing');
  end if;
  perform public.delete_unreferenced_files(v_old);
  return jsonb_build_object('ok', true);
end
$$;
