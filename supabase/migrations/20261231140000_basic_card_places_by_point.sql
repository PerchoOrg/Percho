-- The basic cards of a view of the map (phase1592; owner, 2026-12-31: 「地图上拉近
-- 看不到基础卡那些地方了」). `communities` keeps its point as numeric, `cities` and
-- `metro_areas` as double precision, and Postgres hands a condition down into the
-- parts of a union only where the column is of one type in all of them. So each
-- rest of the map read every community with a basic card, 18,479 since the
-- night's batch, to find the few in view: 0.3 s of the processor each, and a
-- minute of panning was fifty at once, 20-39 s apiece.
--
-- The view is `20261230147000_basic_card_places_letters.sql`'s with the point of
-- a community cast; its columns and their types are as they were.
create or replace view public.basic_card_places with (security_invoker = true) as
select 'community'::text as level, c.id as place_id, c.name, c.city, c.state, p.made_at,
  c.slug, c.county, c.zip, c.lat::double precision as lat, c.lng::double precision as lng,
  f.sales as size, null::text as also,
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

-- As the view asks for it.
create index if not exists communities_point_idx
  on public.communities ((lat::double precision), (lng::double precision));

-- An index over an expression is not counted until the table is.
analyze public.communities;
