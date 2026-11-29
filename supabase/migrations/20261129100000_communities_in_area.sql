-- ─── Communities in an area an agent marked on the map ───
--
-- Owner 2026-11-29: 「不要期待别人会知道我们库里的名字 要根据他的输入以及地图上
-- 的标记和大小去匹配我们的社区」. When a Spotlight's photos say nothing about
-- where they were taken, the agent types the name they use, puts a pin on the
-- map and picks a size. This returns the communities near that circle with how
-- much of each overlaps it; the app's server scores them with the typed name
-- (`lib/agent-films/rules.ts`, `scoreArea`).
--
-- `overlap` is the shared area over the smaller of the two shapes: 1 when the
-- circle covers a small subdivision whole, and 1 when it sits inside a large
-- one. A community without a boundary (anchor point only) has overlap 0 and
-- is still listed by distance, so a name can match it.
--
-- Read-only; called with the service role from `/api/mobile/agent/places/area`.

create or replace function public.communities_in_area(
  p_lat double precision,
  p_lng double precision,
  p_radius_m integer
)
returns table (
  id uuid,
  slug text,
  name text,
  city text,
  state text,
  overlap real,
  distance_m integer
)
language sql
stable
set search_path = public, extensions
as $$
  with area as (
    select
      st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography as pt,
      st_buffer(st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, p_radius_m) as g
  )
  select
    c.id, c.slug, c.name, c.city, c.state,
    case
      when c.boundary_geom is null then 0
      else coalesce(
        st_area(st_intersection(c.boundary_geom, a.g))
          / nullif(least(st_area(a.g), st_area(c.boundary_geom)), 0),
        0
      )
    end::real as overlap,
    st_distance(coalesce(c.boundary_geom, c.anchor_geom), a.pt)::integer as distance_m
  from public.communities c, area a
  where st_dwithin(coalesce(c.boundary_geom, c.anchor_geom), a.pt, p_radius_m + 1500)
  order by distance_m
  limit 40;
$$;

revoke execute on function public.communities_in_area(double precision, double precision, integer)
  from public, anon, authenticated;
grant execute on function public.communities_in_area(double precision, double precision, integer)
  to service_role;
