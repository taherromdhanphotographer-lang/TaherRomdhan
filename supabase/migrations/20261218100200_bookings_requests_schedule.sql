-- 3 of 5 · Reservations, collaboration requests and the schedule
--
-- Reservations come from the public booking form (or the studio adds one itself). A day takes at most two
-- CONFIRMED reservations. Until now an in-process queue made "check the day, then save" one step; with a real
-- database it is done by two functions (`add_reservation`, `set_reservation_status`) that take a lock first, and
-- a trigger that refuses to commit an overbooked day whatever wrote it.

-- How many confirmed reservations one day can take (DAY_CAPACITY in lib/availability.ts: change both together).
create function public.day_capacity() returns integer
language sql immutable
set search_path = public, pg_temp
as $$ select 2 $$;

-- Who a reservation is from, to tell when one person asks for the same day twice: their phone number
-- (digits only, so "+216 22 345 678" and "+21622345678" match), or the email of an older reservation.
create function public.person_key(p_phone text, p_email text) returns text
language sql immutable
set search_path = public, pg_temp
as $$
  select case
    when regexp_replace(coalesce(p_phone, ''), '\D', '', 'g') <> '' then 'tel:' || regexp_replace(p_phone, '\D', '', 'g')
    else 'mail:' || lower(btrim(coalesce(p_email, '')))
  end
$$;

/* ------------------------------------------------------------- Reservations */

-- new: waiting for the studio's answer · confirmed: accepted, on the agenda · declined: rejected, never accepted ·
-- canceled: accepted, then called off (its days are free again) · archived: put away.
create table public.reservations (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(btrim(name)) between 1 and 120),
  -- Where the client is (the form asks for an address, not an email).
  address      text not null default '',
  phone        text not null default '',
  -- Only on reservations made before the form asked for an address instead.
  email        text not null default '',
  session_type text not null check (char_length(btrim(session_type)) between 1 and 120),
  -- "" for a new reservation (the studio agrees the time afterwards); older ones hold "09:00-12:00" or a quick pick's name.
  time_slot    text not null default '',
  -- The ids of the poses the client picked in the booking's last step (lib/poses.ts), in the order they were picked.
  poses        text[] not null default '{}',
  notes        text not null default '',
  status       text not null default 'new' check (status in ('new', 'confirmed', 'declined', 'canceled', 'archived')),
  -- The studio marked the session as done. Only a confirmed reservation can be done.
  done         boolean not null default false,
  accepted_at  timestamptz,
  canceled_at  timestamptz,
  created_at   timestamptz not null default now(),
  person_key   text generated always as (public.person_key(phone, email)) stored,
  constraint reservations_done_rule check (not done or status = 'confirmed')
);

create index reservations_status_idx on public.reservations (status, created_at desc);
create index reservations_person_idx on public.reservations (person_key);

-- The days a reservation is for (earliest = the first day of the booking).
create table public.reservation_days (
  reservation_id uuid not null references public.reservations (id) on delete cascade,
  day            date not null,
  primary key (reservation_id, day)
);

create index reservation_days_day_idx on public.reservation_days (day);

-- The safety net: a day with more than `day_capacity()` confirmed reservations cannot be committed, however the rows
-- got there. It runs when the transaction commits, after all of a reservation's days are in.
create function public.check_day_capacity() returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_day date;
begin
  if tg_table_name = 'reservations' then
    v_id := new.id;
  else
    v_id := new.reservation_id;
  end if;

  if not exists (select 1 from public.reservations where id = v_id and status = 'confirmed') then
    return null;
  end if;

  for v_day in select day from public.reservation_days where reservation_id = v_id loop
    if (
      select count(*)
      from public.reservation_days rd
      join public.reservations r on r.id = rd.reservation_id
      where rd.day = v_day and r.status = 'confirmed'
    ) > public.day_capacity() then
      raise exception 'day_full' using detail = v_day::text;
    end if;
  end loop;
  return null;
end
$$;

create constraint trigger reservations_capacity
  after insert or update of status on public.reservations
  deferrable initially deferred
  for each row execute function public.check_day_capacity();

create constraint trigger reservation_days_capacity
  after insert on public.reservation_days
  deferrable initially deferred
  for each row execute function public.check_day_capacity();

/*
 * Saves a request for one or more days. A request ('new') waits for the studio's answer and takes no place until it is
 * confirmed; the studio can also add a booking itself, already 'confirmed', which takes a place on each day at once.
 *
 *   { "ok": true, "id": "…" }
 *   { "ok": false, "reason": "duplicate", "dates": [...] }   the same person already has a request for those days
 *   { "ok": false, "reason": "full", "dates": [...] }        those days already have their two confirmed reservations
 */
create function public.add_reservation(
  p_name         text,
  p_address      text,
  p_phone        text,
  p_session_type text,
  p_time_slot    text,
  p_poses        text[],
  p_notes        text,
  p_dates        date[],
  p_status       text default 'new',
  p_email        text default ''
) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_days date[];
  v_key  text;
  v_dup  date[];
  v_full date[];
  v_id   uuid;
begin
  if p_status not in ('new', 'confirmed') then
    raise exception 'invalid_status';
  end if;

  select coalesce(array_agg(distinct d order by d), '{}') into v_days from unnest(p_dates) as d where d is not null;
  if cardinality(v_days) = 0 then
    raise exception 'no_days';
  end if;

  -- One reservation at a time: the checks below and the insert are one step, so two requests cannot take the last place of a day.
  perform pg_advisory_xact_lock(hashtext('reservations'));

  v_key := public.person_key(p_phone, p_email);

  select array_agg(distinct rd.day order by rd.day) into v_dup
  from public.reservation_days rd
  join public.reservations r on r.id = rd.reservation_id
  where r.person_key = v_key and r.status in ('new', 'confirmed') and rd.day = any (v_days);
  if v_dup is not null then
    return jsonb_build_object('ok', false, 'reason', 'duplicate', 'dates', to_jsonb(v_dup));
  end if;

  select array_agg(f.day order by f.day) into v_full
  from (
    select rd.day
    from public.reservation_days rd
    join public.reservations r on r.id = rd.reservation_id
    where r.status = 'confirmed' and rd.day = any (v_days)
    group by rd.day
    having count(*) >= public.day_capacity()
  ) f;
  if v_full is not null then
    return jsonb_build_object('ok', false, 'reason', 'full', 'dates', to_jsonb(v_full));
  end if;

  insert into public.reservations (name, address, phone, email, session_type, time_slot, poses, notes, status, accepted_at)
  values (
    p_name, coalesce(p_address, ''), coalesce(p_phone, ''), coalesce(p_email, ''), p_session_type,
    coalesce(p_time_slot, ''), coalesce(p_poses, '{}'), coalesce(p_notes, ''), p_status,
    case when p_status = 'confirmed' then now() end
  )
  returning id into v_id;

  insert into public.reservation_days (reservation_id, day) select v_id, unnest(v_days);

  return jsonb_build_object('ok', true, 'id', v_id);
end
$$;

/*
 * Changes what the studio has decided about a request. Confirming it takes a place on each of its days, so it is refused
 * when one of them already has two confirmed reservations (the request stays as it was).
 *
 *   { "ok": true }
 *   { "ok": false, "reason": "missing", "dates": [] }
 *   { "ok": false, "reason": "full", "dates": [...] }
 */
create function public.set_reservation_status(p_id uuid, p_status text) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v public.reservations;
  v_full date[];
  v_confirming boolean;
begin
  if p_status not in ('new', 'confirmed', 'declined', 'canceled', 'archived') then
    raise exception 'invalid_status';
  end if;

  perform pg_advisory_xact_lock(hashtext('reservations'));

  select * into v from public.reservations where id = p_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'missing', 'dates', '[]'::jsonb);
  end if;

  v_confirming := p_status = 'confirmed' and v.status <> 'confirmed';

  if v_confirming then
    select array_agg(rd.day order by rd.day) into v_full
    from public.reservation_days rd
    where rd.reservation_id = p_id
      and (
        select count(*)
        from public.reservation_days other
        join public.reservations r on r.id = other.reservation_id
        where other.day = rd.day and r.status = 'confirmed' and r.id <> p_id
      ) >= public.day_capacity();
    if v_full is not null then
      return jsonb_build_object('ok', false, 'reason', 'full', 'dates', to_jsonb(v_full));
    end if;
  end if;

  update public.reservations
  set status = p_status,
      -- The agenda needs to know what came first: a canceled booking gives its date up to one accepted after it.
      accepted_at = case when v_confirming then now() else accepted_at end,
      canceled_at = case when v_confirming then null when p_status = 'canceled' then now() else canceled_at end,
      -- A session that is no longer on the agenda is not "done" either.
      done = case when p_status <> 'confirmed' then false else done end
  where id = p_id;

  return jsonb_build_object('ok', true);
end
$$;

/* ----------------------------------------------- Collaboration requests */

-- What a brand or artist sends from the collaborations page.
create table public.collab_requests (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  email      text not null,
  brand      text not null default '',
  link       text not null default '',
  type       text not null default '',
  timeframe  text not null default '',
  message    text not null default '',
  -- Slug of the collaboration that inspired the request, or "". Not a reference: the collaboration may be deleted later.
  reference  text not null default '',
  status     text not null default 'new' check (status in ('new', 'replied', 'archived')),
  created_at timestamptz not null default now()
);

create index collab_requests_status_idx on public.collab_requests (status, created_at desc);

/* ---------------------------------------------------------------- Schedule */

-- One entry the studio put in its own schedule (the agenda also shows the confirmed reservations).
create table public.schedule_events (
  id         uuid primary key default gen_random_uuid(),
  title      text not null check (char_length(btrim(title)) between 1 and 120),
  kind       text not null default 'other' check (kind in ('shoot', 'editing', 'meeting', 'delivery', 'other')),
  day        date not null,
  -- Null for an all-day entry, and for an entry with no set end.
  start_time time,
  end_time   time,
  -- The client it is for. The entry stays if the client is deleted.
  client_id  uuid references public.clients (id) on delete set null,
  place      text not null default '',
  notes      text not null default '',
  done       boolean not null default false,
  created_at timestamptz not null default now(),
  constraint schedule_events_times check (start_time is null or end_time is null or end_time >= start_time)
);

create index schedule_events_day_idx on public.schedule_events (day);
