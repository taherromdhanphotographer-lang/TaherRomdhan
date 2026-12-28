-- A visitor can ask for any day, busy or not: the studio decides after calling them. So add_reservation now refuses a full
-- day only for a booking the studio adds itself as 'confirmed'; confirming a request is limited as before.

create or replace function public.add_reservation(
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

  -- One reservation at a time: the checks below and the insert are one step.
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
  if p_status = 'confirmed' and v_full is not null then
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