-- phase707: use what the place library already holds before paying Google
-- or a model again (owner 2026-12-05: 「为啥需要0.4刀？？ 东西不都在」).
--
-- `pois_near`: the stored places inside a box around a point, so `resolve`,
-- the fill and the `around` step can read a neighbouring community's places
-- instead of searching for them. `location` is a point (lng, lat), which
-- PostgREST cannot filter on; the caller trims the box to a circle.
--
-- `note`: one sentence on what the place is (phase698), kept on the place so
-- every community that links it shows the same line and no run writes it twice.
alter table public.pois
  add column if not exists note text;

comment on column public.pois.note is
  'One sentence on what the place is and why a buyer would go (phase707). Model-written, about the place alone.';

create or replace function public.pois_near(p_lat double precision, p_lng double precision, p_radius_m double precision)
returns table (id uuid, google_place_id text, raw_place jsonb, note text)
language sql
stable
as $$
  select p.id, p.google_place_id, p.raw_place, p.note
  from public.pois p
  where p.location is not null
    and p.location <@ box(
      point(p_lng - p_radius_m / (111320 * cos(radians(p_lat))), p_lat - p_radius_m / 110540),
      point(p_lng + p_radius_m / (111320 * cos(radians(p_lat))), p_lat + p_radius_m / 110540)
    )
$$;

-- Pipeline only: the tour steps call it with the service client.
revoke execute on function public.pois_near(double precision, double precision, double precision) from public, anon, authenticated;
grant execute on function public.pois_near(double precision, double precision, double precision) to service_role;
