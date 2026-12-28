-- Smoke test for the schema in supabase/migrations.
--
-- Run it AFTER the five migrations, in the Supabase SQL Editor (paste it all and Run) or with psql. It creates test
-- rows, checks the rules the application relies on, and ROLLS EVERYTHING BACK: it leaves no trace, so it is safe to run
-- on a database that already holds data. Its one result is the text ALL CHECKS PASSED; anything else is an error whose
-- message starts with FAIL and names the check that broke.

create function pg_temp.ok(c boolean, msg text) returns void
language plpgsql
as $$
begin
  if c is not true then
    raise exception 'FAIL: %', msg;
  end if;
end
$$;

create function pg_temp.smoke() returns text
language plpgsql
as $smoke$
declare
  c1 uuid := gen_random_uuid();
  c2 uuid := gen_random_uuid();
  f1 uuid := gen_random_uuid();
  f2 uuid := gen_random_uuid();
  f3 uuid := gen_random_uuid();
  film uuid := gen_random_uuid();
  g1 uuid := gen_random_uuid();
  st uuid := gen_random_uuid();
  w1 uuid;
  w2 uuid;
  r jsonb;
  n integer;
  used bigint;
  d date;
begin
  /* ---------------------------------------------------------- Quota and files */

  insert into public.clients (id, name, code_hash, quota_bytes) values (c1, 'Smoke One', 'x', 1000), (c2, 'Smoke Two', 'x', 1000000);

  r := public.reserve_file(f1, 'private', c1, 'clients/' || c1 || '/' || f1 || '.jpg', 'image', 'a.jpg', 'image/jpeg', 600);
  perform pg_temp.ok((r ->> 'ok')::boolean, 'a file within the quota is reserved');

  r := public.reserve_file(f2, 'private', c1, 'k/f2.jpg', 'image', 'b.jpg', 'image/jpeg', 600);
  perform pg_temp.ok(r ->> 'reason' = 'quota' and (r ->> 'used')::bigint = 600, 'a file over the quota is refused, with the space used');
  perform pg_temp.ok(not exists (select 1 from public.files where id = f2), 'a refused file leaves no row');

  r := public.reserve_file(f3, 'private', c1, 'k/f3.jpg', 'image', 'c.jpg', 'image/jpeg', 400);
  perform pg_temp.ok((r ->> 'ok')::boolean, 'a file that exactly fills the quota is accepted');

  r := public.reserve_file(gen_random_uuid(), 'private', gen_random_uuid(), 'k/none.jpg', 'image', 'd.jpg', 'image/jpeg', 1);
  perform pg_temp.ok(r ->> 'reason' = 'no_client', 'reserving for an unknown client is refused');

  select used_bytes into used from public.client_storage where client_id = c1;
  perform pg_temp.ok(used = 1000, 'client_storage counts pending uploads');

  update public.clients set quota_bytes = 100000000 where id = c1;

  r := public.finish_file(f1, 600, 4000, 3000, 'k/f1.thumb.webp', 'k/f1.preview.webp');
  perform pg_temp.ok((r ->> 'ok')::boolean, 'finish_file succeeds');
  perform pg_temp.ok(
    (select status = 'ready' and ready_at is not null and thumb_key = 'k/f1.thumb.webp' and preview_key = 'k/f1.preview.webp' and width = 4000 and upload_id is null
       from public.files where id = f1),
    'a finished file is ready with its sizes and keys');
  perform public.finish_file(f3, 400);
  perform pg_temp.ok((public.finish_file(f1) ->> 'ok')::boolean, 'finish_file twice is harmless');
  perform pg_temp.ok(public.finish_file(gen_random_uuid()) ->> 'reason' = 'missing', 'finishing an unknown file says so');

  perform public.reserve_file(film, 'private', c1, 'k/film.mp4', 'video', 'film.mp4', 'video/mp4', 5000);
  perform public.finish_file(film, 5000, null, null, null, null, 'k/film.poster.jpg');
  perform public.reserve_file(g1, 'private', c2, 'k/g1.jpg', 'image', 'g.jpg', 'image/jpeg', 10);
  perform public.finish_file(g1, 10);
  insert into public.files (id, storage, key, kind, name, status, ready_at) values (st, 'static', '/photos/smoke.jpg', 'image', 'smoke.jpg', 'ready', now());

  begin
    insert into public.files (storage, key, kind) values ('private', 'k/orphan.jpg', 'image');
    raise exception 'FAIL: a private file without an owner was accepted';
  exception when check_violation then
    null;
  end;
  begin
    insert into public.files (storage, key, kind, owner_client_id) values ('public', 'k/owned.jpg', 'image', c1);
    raise exception 'FAIL: a public file with an owner was accepted';
  exception when check_violation then
    null;
  end;

  /* ------------------------------------------------------------------- Works */

  r := public.save_work(null, c1, 'Wedding Day', 'Weddings', date '2031-03-10', 'editing', 'note', array[f1, f3, st, f1], array[film]);
  perform pg_temp.ok((r ->> 'ok')::boolean, 'a work is created with its files');
  w1 := (r ->> 'id')::uuid;
  perform pg_temp.ok(
    (select array_agg(file_id order by position) from public.work_files where work_id = w1) = array[f1, f3, st, film],
    'the files are kept in order, photographs then films, without repeats');
  perform pg_temp.ok((select delivered_on is null from public.works where id = w1), 'a work in progress has no delivery date');

  r := public.save_work(null, c1, 'Other', 'Portraits', date '2031-03-11', 'editing', '', array[g1], '{}');
  perform pg_temp.ok(r ->> 'reason' = 'photo_unavailable', 'another client''s file cannot go in a work');
  r := public.save_work(null, c1, 'Other', 'Portraits', date '2031-03-11', 'editing', '', array[film], '{}');
  perform pg_temp.ok(r ->> 'reason' = 'photo_unavailable', 'a film cannot be used as a photograph');
  r := public.save_work(null, c1, 'Other', 'Portraits', date '2031-03-11', 'editing', '', '{}', array[f1]);
  perform pg_temp.ok(r ->> 'reason' = 'film_unavailable', 'a photograph cannot be used as a film');
  r := public.save_work(null, c1, 'Other', 'Portraits', date '2031-03-11', 'delivered', '', '{}', '{}');
  perform pg_temp.ok(r ->> 'reason' = 'empty', 'a delivered work cannot be empty');
  r := public.save_work(null, gen_random_uuid(), 'Other', 'Portraits', date '2031-03-11', 'editing', '', '{}', '{}');
  perform pg_temp.ok(r ->> 'reason' = 'no_client', 'a work for an unknown client is refused');
  r := public.save_work(gen_random_uuid(), c1, 'Other', 'Portraits', date '2031-03-11', 'editing', '', '{}', '{}');
  perform pg_temp.ok(r ->> 'reason' = 'no_work', 'saving an unknown work is refused');
  perform pg_temp.ok((select count(*) from public.works where client_id = c1) = 1, 'refused saves left no work behind');

  begin
    insert into public.work_files (work_id, file_id, position) values (w1, g1, 9);
    raise exception 'FAIL: another client''s file went into the work directly';
  exception when others then
    if sqlerrm <> 'file_not_yours' then
      raise;
    end if;
  end;

  r := public.save_work(w1, c1, 'Wedding Day', 'Weddings', date '2031-03-10', 'delivered', 'note', array[f1, f3, st], array[film]);
  perform pg_temp.ok((r ->> 'ok')::boolean, 'a work is marked as done');
  perform pg_temp.ok((select delivered_on = current_date from public.works where id = w1), 'delivering sets the date');
  update public.works set delivered_on = date '2031-04-01' where id = w1;
  perform public.save_work(w1, c1, 'Wedding Day', 'Weddings', date '2031-03-10', 'delivered', 'note', array[f1, f3, st], array[film]);
  perform pg_temp.ok((select delivered_on = date '2031-04-01' from public.works where id = w1), 'saving a done work keeps its date');
  perform public.save_work(w1, c1, 'Wedding Day', 'Weddings', date '2031-03-10', 'editing', 'note', array[f1, f3, st], array[film]);
  perform pg_temp.ok((select delivered_on is null from public.works where id = w1), 'reopening clears the date');

  perform public.save_work(w1, c1, 'Wedding Day', 'Weddings', date '2031-03-10', 'editing', 'note', array[f1, st], array[film]);
  perform pg_temp.ok(not exists (select 1 from public.files where id = f3), 'a file taken out of a work is deleted');
  perform pg_temp.ok(exists (select 1 from public.storage_cleanup where key = 'k/f3.jpg'), 'its object is queued for deletion in R2');
  perform pg_temp.ok(exists (select 1 from public.files where id = st), 'a static library file is never deleted');

  r := public.save_work(null, c2, 'Second', 'Portraits', date '2031-05-05', 'editing', '', array[st, g1], '{}');
  w2 := (r ->> 'id')::uuid;
  perform pg_temp.ok((r ->> 'ok')::boolean, 'a static file can be in two works');

  r := public.delete_work(w1);
  perform pg_temp.ok((r ->> 'ok')::boolean, 'a work is deleted');
  perform pg_temp.ok(not exists (select 1 from public.files where id in (f1, film)), 'the files only it held are deleted');
  perform pg_temp.ok(exists (select 1 from public.storage_cleanup where key = 'k/film.poster.jpg'), 'a film''s poster is queued for deletion too');
  perform pg_temp.ok(exists (select 1 from public.files where id = st), 'a file another work still holds stays');
  perform pg_temp.ok(public.delete_work(w1) ->> 'reason' = 'missing', 'deleting a work twice says so');

  /* ------------------------------------------------------------ Reservations */

  declare
    d1 date := date '2031-05-01';
    d2 date := date '2031-05-02';
    d3 date := date '2031-05-03';
    d5 date := date '2031-05-05';
    d6 date := date '2031-05-06';
    d7 date := date '2031-05-07';
    amel uuid;
    bilel uuid;
    chaima uuid;
    h uuid;
    i uuid;
    j uuid;
    k uuid;
  begin
    r := public.add_reservation('Amel', 'Tunis', '+216 22 345 678', 'Portrait', '', array['p1'], '', array[d1, d2, d1], 'confirmed');
    perform pg_temp.ok((r ->> 'ok')::boolean, 'the studio adds a confirmed booking');
    amel := (r ->> 'id')::uuid;
    perform pg_temp.ok((select count(*) from public.reservation_days where reservation_id = amel) = 2, 'repeated days are kept once');
    perform pg_temp.ok((select accepted_at is not null from public.reservations where id = amel), 'a confirmed booking has its accepted time');

    r := public.add_reservation('No type', 'Tunis', '+216 20 000 099', '', '', '{}', '', array[date '2031-05-20']);
    perform pg_temp.ok((r ->> 'ok')::boolean, 'a booking may have no session type (the form does not ask for one)');

    r := public.add_reservation('Amel again', 'Tunis', '+21622345678', 'Portrait', '', '{}', '', array[d2]);
    perform pg_temp.ok(r ->> 'reason' = 'duplicate' and r -> 'dates' = '["2031-05-02"]'::jsonb, 'the same person (same digits) cannot ask for the same day twice');

    r := public.add_reservation('Bilel', 'Sfax', '+216 20 000 001', 'Wedding', '', '{}', '', array[d1], 'confirmed');
    perform pg_temp.ok((r ->> 'ok')::boolean, 'a second booking fits on a day');
    bilel := (r ->> 'id')::uuid;

    r := public.add_reservation('Chaima', 'Sousse', '+216 20 000 002', 'Portrait', '', '{}', '', array[d1, d3], 'confirmed');
    perform pg_temp.ok(r ->> 'reason' = 'full' and r -> 'dates' = '["2031-05-01"]'::jsonb, 'a day with two confirmed bookings is full');
    r := public.add_reservation('Dorra', 'Sousse', '+216 20 000 003', 'Portrait', '', '{}', '', array[d1]);
    perform pg_temp.ok((r ->> 'ok')::boolean, 'a visitor can still ask for a full day');

    r := public.add_reservation('Chaima', 'Sousse', '+216 20 000 002', 'Portrait', '', '{}', '', array[d3]);
    chaima := (r ->> 'id')::uuid;
    perform pg_temp.ok((r ->> 'ok')::boolean and (select status = 'new' from public.reservations where id = chaima), 'a request waits as new');
    perform pg_temp.ok((public.set_reservation_status(chaima, 'confirmed') ->> 'ok')::boolean, 'a request is confirmed');
    perform pg_temp.ok((select accepted_at is not null and canceled_at is null from public.reservations where id = chaima), 'confirming records when');

    r := public.add_reservation('H', '', '+1 100', 'Portrait', '', '{}', '', array[d5]);
    h := (r ->> 'id')::uuid;
    r := public.add_reservation('I', '', '+1 101', 'Portrait', '', '{}', '', array[d5]);
    i := (r ->> 'id')::uuid;
    r := public.add_reservation('J', '', '+1 102', 'Portrait', '', '{}', '', array[d5]);
    j := (r ->> 'id')::uuid;
    perform pg_temp.ok((public.set_reservation_status(h, 'confirmed') ->> 'ok')::boolean, 'first of three requests on a day is confirmed');
    perform pg_temp.ok((public.set_reservation_status(i, 'confirmed') ->> 'ok')::boolean, 'second is confirmed');
    r := public.set_reservation_status(j, 'confirmed');
    perform pg_temp.ok(r ->> 'reason' = 'full' and r -> 'dates' = '["2031-05-05"]'::jsonb, 'the third cannot be confirmed into a full day');
    perform pg_temp.ok((select status = 'new' from public.reservations where id = j), 'a refused confirmation leaves the request as it was');

    update public.reservations set done = true where id = h;
    perform public.set_reservation_status(i, 'canceled');
    perform pg_temp.ok((select canceled_at is not null and not done from public.reservations where id = i), 'canceling records when');
    perform public.set_reservation_status(h, 'archived');
    perform pg_temp.ok((select not done from public.reservations where id = h), 'a session that leaves the agenda is no longer done');
    perform pg_temp.ok((public.set_reservation_status(j, 'confirmed') ->> 'ok')::boolean, 'a canceled booking frees its place');

    r := public.add_reservation('K', '', '+1 103', 'Portrait', '', '{}', '', array[d6]);
    k := (r ->> 'id')::uuid;
    begin
      update public.reservations set done = true where id = k;
      raise exception 'FAIL: a request that is not confirmed was marked done';
    exception when check_violation then
      null;
    end;

    perform pg_temp.ok(public.set_reservation_status(gen_random_uuid(), 'confirmed') ->> 'reason' = 'missing', 'an unknown reservation says so');
    begin
      perform public.set_reservation_status(k, 'bogus');
      raise exception 'FAIL: an unknown status was accepted';
    exception when others then
      if sqlerrm <> 'invalid_status' then
        raise;
      end if;
    end;

    -- The safety net: three confirmed rows on one day, written directly, cannot be committed.
    begin
      insert into public.reservations (id, name, session_type, phone, status)
      values (gen_random_uuid(), 'X1', 't', '+9 1', 'confirmed'), (gen_random_uuid(), 'X2', 't', '+9 2', 'confirmed'), (gen_random_uuid(), 'X3', 't', '+9 3', 'confirmed');
      insert into public.reservation_days (reservation_id, day) select id, d7 from public.reservations where name in ('X1', 'X2', 'X3');
      set constraints all immediate;
      raise exception 'FAIL: an overbooked day was accepted';
    exception when others then
      if sqlerrm <> 'day_full' then
        raise;
      end if;
    end;
  end;

  /* --------------------------------------------------------- Collaborations */

  declare
    cat1 uuid;
    cat2 uuid;
    p1 uuid := gen_random_uuid();
    p2 uuid := gen_random_uuid();
    p3 uuid := gen_random_uuid();
    pv uuid := gen_random_uuid();
    pv2 uuid := gen_random_uuid();
    pend uuid := gen_random_uuid();
    a uuid;
    b uuid;
    data jsonb;
  begin
    insert into public.collab_categories (name) values ('Smoke A') returning id into cat1;
    insert into public.collab_categories (name) values ('Smoke B') returning id into cat2;
    begin
      insert into public.collab_categories (name) values ('smoke a');
      raise exception 'FAIL: a category name repeated in another case was accepted';
    exception when unique_violation then
      null;
    end;
    begin
      insert into public.collab_categories (name) values ('All');
      raise exception 'FAIL: the category name All was accepted';
    exception when check_violation then
      null;
    end;

    insert into public.files (id, storage, key, kind, name, size_bytes, status, ready_at) values
      (p1, 'public', 'site/p1.jpg', 'image', 'p1.jpg', 10, 'ready', now()),
      (p2, 'public', 'site/p2.jpg', 'image', 'p2.jpg', 10, 'ready', now()),
      (p3, 'public', 'site/p3.jpg', 'image', 'p3.jpg', 10, 'ready', now()),
      (pv, 'public', 'site/pv.mp4', 'video', 'pv.mp4', 10, 'ready', now()),
      (pv2, 'public', 'site/pv2.mp4', 'video', 'pv2.mp4', 10, 'ready', now());
    insert into public.files (id, storage, key, kind, name, size_bytes, status) values (pend, 'public', 'site/pend.jpg', 'image', 'pend.jpg', 10, 'pending');

    data := jsonb_build_object(
      'slug', 'smoke-one', 'title', 'Smoke One', 'partner', 'Partner', 'category_id', cat1, 'year', '2031', 'summary', 'S', 'location', 'Tunis',
      'images', jsonb_build_array(jsonb_build_object('file_id', p1, 'alt', 'one'), jsonb_build_object('file_id', p2, 'alt', 'two')),
      'videos', jsonb_build_array(jsonb_build_object('file_id', pv, 'title', 'Film')),
      'story', jsonb_build_array('One', 'Two'));
    r := public.save_collaboration(null, data);
    perform pg_temp.ok((r ->> 'ok')::boolean and r ->> 'slug' = 'smoke-one', 'a collaboration is created');
    a := (r ->> 'id')::uuid;
    perform pg_temp.ok((select position = (select min(position) from public.collaborations) from public.collaborations where id = a), 'a new collaboration goes first');
    perform pg_temp.ok((select array_agg(file_id order by position) from public.collaboration_images where collaboration_id = a) = array[p1, p2], 'its photographs are in order, cover first');

    r := public.save_collaboration(null, data);
    perform pg_temp.ok(r ->> 'reason' = 'slug_taken', 'a repeated slug is refused');
    r := public.save_collaboration(null, jsonb_set(data, '{slug}', '"smoke-x"') || jsonb_build_object('images', jsonb_build_array(jsonb_build_object('file_id', pend))));
    perform pg_temp.ok(r ->> 'reason' = 'file_unavailable', 'a file still uploading cannot be used');
    r := public.save_collaboration(null, jsonb_set(data, '{slug}', '"smoke-x"') || jsonb_build_object('images', jsonb_build_array(jsonb_build_object('file_id', pv))));
    perform pg_temp.ok(r ->> 'reason' = 'file_unavailable', 'a film cannot be a photograph');
    r := public.save_collaboration(null, jsonb_set(data, '{slug}', '"smoke-x"') || jsonb_build_object('images', jsonb_build_array(jsonb_build_object('file_id', g1))));
    perform pg_temp.ok(r ->> 'reason' = 'file_unavailable', 'a private file cannot go on the public site');
    r := public.save_collaboration(null, jsonb_set(data, '{slug}', '"smoke-x"') || jsonb_build_object('images', '[]'::jsonb));
    perform pg_temp.ok(r ->> 'reason' = 'no_images', 'a collaboration needs a cover');
    r := public.save_collaboration(null, jsonb_set(data, '{slug}', '"smoke-x"') || jsonb_build_object('category_id', gen_random_uuid()));
    perform pg_temp.ok(r ->> 'reason' = 'no_category', 'an unknown category is refused');

    r := public.save_collaboration(
      a,
      jsonb_build_object('title', 'Smoke One!', 'partner', 'Partner', 'category_id', cat1, 'year', '2031', 'summary', 'S',
        'images', jsonb_build_array(jsonb_build_object('file_id', p2, 'alt', 'two')), 'videos', '[]'::jsonb));
    perform pg_temp.ok((r ->> 'ok')::boolean, 'a collaboration is changed');
    perform pg_temp.ok(
      (select location = 'Tunis' and story = array['One', 'Two'] and title = 'Smoke One!' from public.collaborations where id = a),
      'a change leaves what it does not name as it was');
    perform pg_temp.ok(not exists (select 1 from public.files where id in (p1, pv)), 'files taken out of a collaboration are deleted');
    perform pg_temp.ok(exists (select 1 from public.storage_cleanup where key = 'site/pv.mp4'), 'their objects are queued for deletion');
    r := public.save_collaboration(
      gen_random_uuid(),
      jsonb_build_object('title', 'X', 'partner', 'X', 'category_id', cat1, 'year', '2031', 'summary', 'S',
        'images', jsonb_build_array(jsonb_build_object('file_id', p2))));
    perform pg_temp.ok(r ->> 'reason' = 'no_collab', 'changing an unknown collaboration is refused');

    r := public.save_collaboration(null, jsonb_build_object('slug', 'smoke-two', 'title', 'Smoke Two', 'partner', 'P', 'category_id', cat2, 'year', '2031', 'summary', 'S',
      'images', jsonb_build_array(jsonb_build_object('file_id', p3)), 'videos', '[]'::jsonb));
    b := (r ->> 'id')::uuid;
    perform public.reorder_collaborations(array[b, a]);
    perform pg_temp.ok((select position from public.collaborations where id = b) < (select position from public.collaborations where id = a), 'collaborations are reordered');

    begin
      delete from public.collab_categories where id = cat1;
      raise exception 'FAIL: a category with a collaboration in it was deleted';
    exception when restrict_violation or foreign_key_violation then
      -- ON DELETE RESTRICT reports SQLSTATE 23001 (restrict_violation); 23503 is the same refusal under NO ACTION.
      null;
    end;
    begin
      insert into public.collaboration_images (collaboration_id, file_id, position) values (a, pv2, 5);
      raise exception 'FAIL: a film went in as a photograph';
    exception when others then
      if sqlerrm <> 'file_wrong_kind' then
        raise;
      end if;
    end;
    begin
      insert into public.collaboration_images (collaboration_id, file_id, position) values (a, g1, 5);
      raise exception 'FAIL: a private file went in a collaboration';
    exception when others then
      if sqlerrm <> 'file_not_public' then
        raise;
      end if;
    end;

    perform pg_temp.ok((public.delete_collaboration(a) ->> 'ok')::boolean, 'a collaboration is deleted');
    perform pg_temp.ok(not exists (select 1 from public.files where id = p2), 'its files are deleted with it');
    perform pg_temp.ok(public.delete_collaboration(a) ->> 'reason' = 'missing', 'deleting it twice says so');
    perform public.delete_collaboration(b);
    delete from public.collab_categories where id in (cat1, cat2);

    /* ---------------------------------------------------------------- Gallery */

    declare
      gc uuid;
      gp1 uuid;
      gp2 uuid;
      ga uuid := gen_random_uuid();
      gb uuid := gen_random_uuid();
      gc2 uuid := gen_random_uuid();
    begin
      insert into public.gallery_categories (name) values ('Smoke Gallery') returning id into gc;
      insert into public.gallery_projects (category_id, title) values (gc, 'P1') returning id into gp1;
      insert into public.gallery_projects (category_id, title) values (gc, 'P2') returning id into gp2;
      insert into public.files (id, storage, key, kind, name, size_bytes, status, ready_at) values
        (ga, 'public', 'site/ga.jpg', 'image', 'ga.jpg', 10, 'ready', now()),
        (gb, 'public', 'site/gb.jpg', 'image', 'gb.jpg', 10, 'ready', now()),
        (gc2, 'public', 'site/gc2.jpg', 'image', 'gc2.jpg', 10, 'ready', now());

      r := public.replace_gallery_images(gp1, jsonb_build_array(jsonb_build_object('file_id', ga, 'alt', 'a'), jsonb_build_object('file_id', gb, 'alt', 'b')));
      perform pg_temp.ok((r ->> 'ok')::boolean, 'a project gets its photographs');
      r := public.replace_gallery_images(gp1, jsonb_build_array(jsonb_build_object('file_id', gb, 'alt', 'b')));
      perform pg_temp.ok(not exists (select 1 from public.files where id = ga) and exists (select 1 from public.files where id = gb), 'a photograph taken out of a project is deleted');
      perform public.replace_gallery_images(gp2, jsonb_build_array(jsonb_build_object('file_id', gc2, 'alt', 'c')));
      perform pg_temp.ok(public.replace_gallery_images(gen_random_uuid(), '[]'::jsonb) ->> 'reason' = 'no_project', 'an unknown project is refused');
      perform pg_temp.ok(public.replace_gallery_images(gp1, jsonb_build_array(jsonb_build_object('file_id', g1))) ->> 'reason' = 'file_unavailable', 'a private file cannot go in the gallery');

      perform pg_temp.ok(public.reorder_gallery_projects(gc, array[gp2, gp1]) = 2, 'projects are reordered');
      perform pg_temp.ok((select position from public.gallery_projects where id = gp2) < (select position from public.gallery_projects where id = gp1), 'in the order given');
      perform pg_temp.ok(public.reorder_gallery_projects(gen_random_uuid(), array[gp2, gp1]) = 0, 'projects of another category are not touched');

      perform pg_temp.ok((public.delete_gallery_category(gc) ->> 'ok')::boolean, 'a gallery category is deleted');
      perform pg_temp.ok(not exists (select 1 from public.files where id in (gb, gc2)), 'with its projects'' photographs');
      perform pg_temp.ok(public.delete_gallery_category(gc) ->> 'reason' = 'missing', 'twice says so');
    end;
  end;

  /* ------------------------------------------------ Cleanup and deleting clients */

  declare
    stale uuid := gen_random_uuid();
    fresh uuid := gen_random_uuid();
  begin
    insert into public.files (id, storage, key, kind, owner_client_id, size_bytes, status, upload_id, created_at) values
      (stale, 'private', 'k/stale.mp4', 'video', c2, 5, 'pending', 'upload-stale', now() - interval '3 days'),
      (fresh, 'private', 'k/fresh.mp4', 'video', c2, 5, 'pending', 'upload-fresh', now());
    n := public.sweep_orphan_files();
    perform pg_temp.ok(n >= 1, 'the sweeper reports what it deleted');
    perform pg_temp.ok(not exists (select 1 from public.files where id = stale) and exists (select 1 from public.files where id = fresh), 'an old unfinished upload is swept, a new one is not');
    perform pg_temp.ok(exists (select 1 from public.storage_cleanup where key = 'k/stale.mp4' and upload_id = 'upload-stale'), 'its multipart upload is queued to be aborted');
  end;

  delete from public.clients where id = c2;
  perform pg_temp.ok(not exists (select 1 from public.works where client_id = c2) and not exists (select 1 from public.files where owner_client_id = c2), 'deleting a client deletes their works and files');
  perform pg_temp.ok(exists (select 1 from public.storage_cleanup where key = 'k/g1.jpg'), 'and queues their objects for deletion');

  /* ---------------------------------------------------------------- Security */

  perform pg_temp.ok(not exists (select 1 from pg_tables where schemaname = 'public' and not rowsecurity), 'row level security is on for every table');
  perform pg_temp.ok(
    not exists (
      select 1
      from pg_class c
      join pg_namespace s on s.oid = c.relnamespace
      where s.nspname = 'public' and c.relkind in ('r', 'v')
        and (has_table_privilege('anon', c.oid, 'select, insert, update, delete') or has_table_privilege('authenticated', c.oid, 'select, insert, update, delete'))
    ),
    'the public roles have no privilege on any table or view');
  perform pg_temp.ok(
    not exists (
      select 1
      from pg_proc p
      join pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
    ),
    'the public roles can run no function');
  perform pg_temp.ok(has_table_privilege('service_role', 'public.clients', 'select, insert, update, delete'), 'the service role keeps full access');

  begin
    execute 'set local role anon';
    perform count(*) from public.clients;
    raise exception 'FAIL: the public key could read clients';
  exception when insufficient_privilege then
    null;
  end;

  raise exception 'SMOKE_ROLLBACK';
exception when others then
  if sqlerrm = 'SMOKE_ROLLBACK' then
    return 'ALL CHECKS PASSED (everything was rolled back)';
  end if;
  raise;
end
$smoke$;

select pg_temp.smoke();
