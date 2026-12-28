-- The packages of the home page, edited in the dashboard. The Arabic columns are optional: empty, the Arabic page shows the English.

create table public.packs (
  id             uuid primary key default gen_random_uuid(),
  position       integer not null check (position >= 0),
  name           text not null check (btrim(name) <> ''),
  name_ar        text not null default '',
  description    text not null default '',
  description_ar text not null default '',
  features       text[] not null default '{}',
  features_ar    text[] not null default '{}',
  -- Empty: the page says "Price on request".
  price          text not null default '',
  price_ar       text not null default '',
  featured       boolean not null default false
);

alter table public.packs enable row level security;
revoke all on public.packs from anon, authenticated;
grant all on public.packs to service_role;

-- Adds a pack (p_id null) or changes one. Only one pack is featured: choosing one releases the others.
--   { "ok": true }   ·   { "ok": false, "reason": "missing" | "full" }
create function public.save_pack(p_id uuid, p_pack jsonb, p_max integer) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_id uuid := p_id;
begin
  -- One writer at a time, so two saves cannot both take the last place.
  lock table public.packs in exclusive mode;

  if v_id is null then
    if (select count(*) from public.packs) >= p_max then
      return jsonb_build_object('ok', false, 'reason', 'full');
    end if;
    insert into public.packs (position, name)
    values ((select coalesce(max(position) + 1, 0) from public.packs), p_pack ->> 'name')
    returning id into v_id;
  elsif not exists (select 1 from public.packs where id = v_id) then
    return jsonb_build_object('ok', false, 'reason', 'missing');
  end if;

  if (p_pack ->> 'featured')::boolean then
    update public.packs set featured = false where featured;
  end if;

  update public.packs set
    name           = p_pack ->> 'name',
    name_ar        = p_pack ->> 'name_ar',
    description    = p_pack ->> 'description',
    description_ar = p_pack ->> 'description_ar',
    features       = array(select jsonb_array_elements_text(p_pack -> 'features')),
    features_ar    = array(select jsonb_array_elements_text(p_pack -> 'features_ar')),
    price          = p_pack ->> 'price',
    price_ar       = p_pack ->> 'price_ar',
    featured       = (p_pack ->> 'featured')::boolean
  where id = v_id;

  return jsonb_build_object('ok', true);
end
$$;

-- Swaps a pack with its neighbour: -1 is earlier, 1 is later. Nothing happens at either end.
create function public.move_pack(p_id uuid, p_step integer) returns void
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_ids uuid[];
  v_at integer;
begin
  lock table public.packs in exclusive mode;
  v_ids := array(select id from public.packs order by position, id);
  v_at := array_position(v_ids, p_id);
  if v_at is null or v_at + sign(p_step) < 1 or v_at + sign(p_step) > cardinality(v_ids) then
    return;
  end if;
  v_ids[v_at] := v_ids[v_at + sign(p_step)::integer];
  v_ids[v_at + sign(p_step)::integer] := p_id;
  update public.packs p set position = (u.ord - 1)::integer
  from unnest(v_ids) with ordinality as u(id, ord) where p.id = u.id;
end
$$;

revoke all on function public.save_pack(uuid, jsonb, integer) from public, anon, authenticated;
revoke all on function public.move_pack(uuid, integer) from public, anon, authenticated;
grant execute on function public.save_pack(uuid, jsonb, integer) to service_role;
grant execute on function public.move_pack(uuid, integer) to service_role;

-- What the page showed before this table existed, to start from. SAMPLE CONTENT: replace it in the dashboard.
insert into public.packs (position, name, name_ar, description, description_ar, features, features_ar, featured) values
  (0, 'Essential', 'الأساسي', 'For an intimate session.', 'لجلسة تصوير صغيرة وحميمية.', array['2 hours of coverage', 'One location', '40 retouched photos', 'Private online gallery'], array['ساعتين تصوير', 'بلاصة وحدة', '40 صورة مرتّشة', 'معرض خاص أونلاين'], false),
  (1, 'Signature', 'المميّز', 'For the engagement or the big evening.', 'للخطوبة ولا للسهرية الكبيرة.', array['5 hours of coverage', 'Two locations', '150 retouched photos', 'Short highlight film', 'Private online gallery'], array['5 سوايع تصوير', 'زوز بلايص', '150 صورة مرتّشة', 'فيديو قصير لأحلى اللحظات', 'معرض خاص أونلاين'], true),
  (2, 'Royal', 'الملكي', 'For the whole wedding, from the first look.', 'للعرس الكل، من أول نظرة.', array['Full day coverage', 'Unlimited locations', '300 retouched photos', 'Wedding film', 'Printed album'], array['تصوير نهار كامل', 'البلايص اللي تحب', '300 صورة مرتّشة', 'فيلم العرس', 'ألبوم مطبوع'], false);
