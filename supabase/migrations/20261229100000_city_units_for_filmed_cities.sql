-- A city with a film but no community of ours has a unit too (phase1454).
--
-- `city_geo_units` was built from the communities alone, and the feed hangs a
-- city's film on its unit: Bothell, WA, the first city filmed outside Georgia,
-- has no community here, so its film would have been on show and on no card.
-- Rome and Calhoun, GA, on show for two weeks, were in that state already.
-- Every active city the communities do not give a unit now gets one, at its
-- own point, with no communities and no listing figures (the card draws no line
-- for a count of nothing). Otherwise the function is 20261207130000's, word
-- for word.

create or replace function public.refresh_city_geo_units()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.city_geo_units where true;

  insert into public.city_geo_units (
    id, level, name, state, centroid_lat, centroid_lng, hero_storage_path,
    community_count, sample_community_names, median_list_price,
    median_sample_size, active_listings
  )
  with community_units as (
    select
      c.city,
      c.state,
      count(*) filter (where c.cover_storage_path is not null)   as community_count,
      avg(c.lat) filter (where c.lat is not null and c.lng is not null) as centroid_lat,
      avg(c.lng) filter (where c.lat is not null and c.lng is not null) as centroid_lng,
      (array_agg(c.name order by c.name)
         filter (where c.cover_storage_path is not null))[1:3]    as sample_community_names,
      (array_agg(c.cover_storage_path order by c.name)
         filter (where c.cover_storage_path is not null))[1]     as hero_storage_path
    from public.communities c
    where c.status = 'active'
      and c.city is not null
      and c.state is not null
    group by c.city, c.state
    having count(*) filter (where c.lat is not null and c.lng is not null) > 0
       and count(*) filter (where c.cover_storage_path is not null) > 0
  ),
  listing_stats as (
    select
      l.city,
      l.state,
      count(*)                                                  as active_listings,
      count(l.price) filter (where l.price > 0)                  as price_sample_size,
      percentile_cont(0.5) within group (
        order by l.price
      ) filter (where l.price is not null and l.price > 0)       as median_price
    from public.listings l
    where l.status = 'active'
      and l.city is not null
      and l.state is not null
    group by l.city, l.state
  )
  select
    'city:' || trim(both '-' from regexp_replace(
      lower(u.city || '-' || u.state), '[^a-z0-9]+', '-', 'g'
    )),
    'city',
    u.city,
    u.state,
    u.centroid_lat,
    u.centroid_lng,
    u.hero_storage_path,
    u.community_count,
    u.sample_community_names,
    case when s.price_sample_size >= 8 then round(s.median_price) end,
    case when s.price_sample_size >= 8 then s.price_sample_size end,
    nullif(s.active_listings, 0)
  from community_units u
  left join listing_stats s
    on s.city = u.city and s.state = u.state;

  -- A city on show that no community of ours stands in: its own row's point.
  insert into public.city_geo_units (
    id, level, name, state, centroid_lat, centroid_lng, community_count
  )
  select c.geo_unit_id, 'city', c.name, c.state, c.lat, c.lng, 0
  from public.cities c
  where c.status = 'active'
    and c.geo_unit_id like 'city:%'
    and c.lat is not null
    and c.lng is not null
  on conflict (id) do nothing;
end;
$$;

-- Only the scheduler (and an admin by hand) runs it.
revoke all on function public.refresh_city_geo_units() from public, anon, authenticated;
