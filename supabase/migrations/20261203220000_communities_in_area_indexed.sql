-- ─── communities_in_area: let the spatial indexes find the candidates ───
--
-- phase649. The agent who filmed Waterside (Peachtree Corners) typed its name
-- after the photos matched Riverfield; `/api/mobile/agent/places/area` timed
-- out (57014 — 3.4 to 8.2 s measured at that pin), the phone took no answer to
-- mean "a place Percho does not have", and a second "Waterside" was added.
--
-- The filter was `st_dwithin(coalesce(boundary_geom, anchor_geom), …)`: an
-- expression no index covers, so every community's geography was measured.
-- Split into the two columns, each test is answered by its own GiST index
-- (`communities_boundary_geom_gist`, `communities_anchor_geom_gist`). Same
-- rows, same order, same return type.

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
  where st_dwithin(c.boundary_geom, a.pt, p_radius_m + 1500)
     or (c.boundary_geom is null and st_dwithin(c.anchor_geom, a.pt, p_radius_m + 1500))
  order by distance_m
  limit 40;
$$;

revoke execute on function public.communities_in_area(double precision, double precision, integer)
  from public, anon, authenticated;
grant execute on function public.communities_in_area(double precision, double precision, integer)
  to service_role;
