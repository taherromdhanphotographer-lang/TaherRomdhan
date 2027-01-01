-- French words for the packs, French being the site's main language. Optional: empty, the French page shows the English.

alter table public.packs
  add column name_fr        text not null default '',
  add column description_fr text not null default '',
  add column features_fr    text[] not null default '{}',
  add column price_fr       text not null default '';

-- As before, with the French columns. A save that does not send them (the site before this change) leaves them as they are.
create or replace function public.save_pack(p_id uuid, p_pack jsonb, p_max integer) returns jsonb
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
    name_fr        = coalesce(p_pack ->> 'name_fr', name_fr),
    name_ar        = p_pack ->> 'name_ar',
    description    = p_pack ->> 'description',
    description_fr = coalesce(p_pack ->> 'description_fr', description_fr),
    description_ar = p_pack ->> 'description_ar',
    features       = array(select jsonb_array_elements_text(p_pack -> 'features')),
    features_fr    = case when p_pack ? 'features_fr' then array(select jsonb_array_elements_text(p_pack -> 'features_fr')) else features_fr end,
    features_ar    = array(select jsonb_array_elements_text(p_pack -> 'features_ar')),
    price          = p_pack ->> 'price',
    price_fr       = coalesce(p_pack ->> 'price_fr', price_fr),
    price_ar       = p_pack ->> 'price_ar',
    featured       = (p_pack ->> 'featured')::boolean
  where id = v_id;

  return jsonb_build_object('ok', true);
end
$$;

-- French for the sample packs, only where their English is still the sample's.
update public.packs set name_fr = 'Essentielle', description_fr = 'Pour une séance intime.',
  features_fr = array['2 heures de reportage', 'Un lieu', '40 photos retouchées', 'Galerie privée en ligne']
  where name = 'Essential' and description = 'For an intimate session.'
    and features = array['2 hours of coverage', 'One location', '40 retouched photos', 'Private online gallery'];
update public.packs set name_fr = 'Signature', description_fr = 'Pour les fiançailles ou la grande soirée.',
  features_fr = array['5 heures de reportage', 'Deux lieux', '150 photos retouchées', 'Court film des meilleurs moments', 'Galerie privée en ligne']
  where name = 'Signature' and description = 'For the engagement or the big evening.'
    and features = array['5 hours of coverage', 'Two locations', '150 retouched photos', 'Short highlight film', 'Private online gallery'];
update public.packs set name_fr = 'Royale', description_fr = 'Pour tout le mariage, dès le premier regard.',
  features_fr = array['Reportage sur la journée entière', 'Lieux illimités', '300 photos retouchées', 'Film de mariage', 'Album imprimé']
  where name = 'Royal' and description = 'For the whole wedding, from the first look.'
    and features = array['Full day coverage', 'Unlimited locations', '300 retouched photos', 'Wedding film', 'Printed album'];
