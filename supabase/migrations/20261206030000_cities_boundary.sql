-- phase714: a city's limits, so "in Suwanee" means inside them.
--
-- The page after a city's film lists the places inside the city (owner
-- 2026-12-06: 「highlights应该是在城市范围」) and its map draws the limits.
-- `cities` held a point and nothing else. One GeoJSON Polygon or MultiPolygon
-- per city, from OpenStreetMap (`scripts/admin/import-city-limits.ts`), as
-- `communities.boundary` holds a community's.
alter table public.cities
  add column if not exists boundary jsonb;

comment on column public.cities.boundary is
  'City limits as a GeoJSON Polygon/MultiPolygon, from OpenStreetMap (phase714).';
