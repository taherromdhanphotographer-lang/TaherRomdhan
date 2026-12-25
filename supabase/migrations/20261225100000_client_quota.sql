-- Storage is limited to 1 TB in all, not client by client. reserve_file refuses an upload that would pass it
-- (uploads still going on count too), and each client's own limit is raised to the same 1 TB so it never stops them first.
-- Clients whose limit was changed by hand keep theirs.
alter table public.clients alter column quota_bytes set default 1000000000000;
update public.clients set quota_bytes = 1000000000000 where quota_bytes = 53687091200;

create or replace function public.reserve_file(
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
  v_total bigint;
  -- 1 TB, counted as R2 bills it: everything stored, for all clients and the collaborations together.
  c_total constant bigint := 1000000000000;
begin
  if p_storage not in ('private', 'public') then
    raise exception 'invalid_storage';
  end if;

  -- One upload reserves at a time, so two cannot both take the last of the room.
  perform pg_advisory_xact_lock(hashtext('public.reserve_file'));
  select coalesce(sum(size_bytes), 0) into v_total from public.files where storage <> 'static';
  if v_total + p_size > c_total then
    return jsonb_build_object('ok', false, 'reason', 'full', 'used', v_total, 'quota', c_total, 'requested', p_size);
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
