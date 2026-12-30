-- Basic cards in Search (phase1554): a place's name run together, with its city
-- on either side, so that "RiverWalk Johns Creek" finds River Walk in Johns
-- Creek (`namesPlace`, `apps/web/lib/listings/place-match.ts`, reads a filmed
-- place's name so in memory; there are too many of these to hold there).
create or replace view public.basic_card_places with (security_invoker = true) as
select 'community'::text as level, c.id as place_id, c.name, c.city, c.state, p.made_at,
  c.slug, c.county, c.zip, c.lat, c.lng, f.sales as size, null::text as also,
  lower(regexp_replace(concat(c.name, c.city, c.state), '[^a-zA-Z0-9]', '', 'g')
    || ' ' || regexp_replace(concat(c.city, c.name), '[^a-zA-Z0-9]', '', 'g')) as letters
from public.basic_card_photos p
join public.communities c on c.id = p.community_id
left join public.community_home_facts f on f.community_id = c.id
where p.position = 0
  and not exists (select 1 from public.film_boards b where b.community_id = c.id and b.state = 'show')
union all
select 'city', c.id, c.name, null, c.state, p.made_at,
  c.slug, c.county, null, c.lat, c.lng, f.sales, null,
  lower(regexp_replace(concat(c.name, c.state), '[^a-zA-Z0-9]', '', 'g'))
from public.basic_card_photos p
join public.cities c on c.id = p.city_id
left join public.city_home_facts f on f.city_id = c.id
where p.position = 0
  and not exists (select 1 from public.film_boards b where b.city_id = c.id and b.state = 'show')
union all
select 'area', m.id, m.name, null, m.state, p.made_at,
  m.slug, null, null, m.lat, m.lng, m.population::integer, concat_ws(' ', m.core_city, m.census_name),
  lower(regexp_replace(concat(m.name, m.state), '[^a-zA-Z0-9]', '', 'g'))
from public.basic_card_photos p
join public.metro_areas m on m.id = p.metro_area_id
where p.position = 0
  and not exists (select 1 from public.film_boards b where b.metro_area_id = m.id and b.state = 'show');

revoke all on public.basic_card_places from anon, authenticated;
