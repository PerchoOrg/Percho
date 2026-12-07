-- The city summary is stored, not computed on every read (phase747).
--
-- `city_geo_units` was a view: each read grouped all ~21k active communities
-- (two ordered array_aggs) and joined the listing medians. That ran 0.04 s on
-- a quiet database and past the anon role's 3 s statement_timeout on a slow
-- one; the feed endpoint reads it on every cache miss, so on 2026-12-07 the
-- feed hung and the phone showed no cards. Owner: 「城市汇总是offline job
-- 数据不要求100%准确 过一段时间更新一次就好 不能实时计算」.
--
-- So it becomes a table of the same name and columns — readers do not change —
-- filled by `refresh_city_geo_units()`, which pg_cron runs every hour. The
-- refresh deletes and re-inserts in one transaction, so a reader sees either
-- the old rows or the new ones, never an empty table. The aggregate itself is
-- the view's (20260907230000) unchanged: photographed communities counted, the
-- 8-listing median floor, units with no coordinates or no photo dropped.

drop view if exists public.city_geo_units;

create table public.city_geo_units (
  -- "city:decatur-ga" — must match the slug the mobile engine builds.
  id                     text primary key,
  level                  text not null default 'city',
  name                   text not null,
  state                  text not null,
  centroid_lat           numeric,
  centroid_lng           numeric,
  hero_storage_path      text,
  community_count        bigint not null,
  sample_community_names text[],
  median_list_price      double precision,
  median_sample_size     bigint,
  active_listings        bigint,
  refreshed_at           timestamptz not null default now()
);

alter table public.city_geo_units enable row level security;

create policy "public reads city_geo_units"
  on public.city_geo_units for select
  to anon, authenticated
  using (true);

grant select on public.city_geo_units to anon, authenticated;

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
end;
$$;

-- Only the scheduler (and an admin by hand) runs it.
revoke all on function public.refresh_city_geo_units() from public, anon, authenticated;

comment on table public.city_geo_units is
  'City-level geo units for the discovery feed, refreshed hourly by refresh_city_geo_units() (pg_cron job refresh-city-geo-units) — up to an hour behind communities/listings by design (phase747). community_count and sample_community_names count only communities WITH a cover photo; median_list_price/median_sample_size are NULL below an 8-listing sample. Read by apps/web/lib/feed/geo-units.ts.';

select public.refresh_city_geo_units();

select cron.schedule('refresh-city-geo-units', '17 * * * *', 'select public.refresh_city_geo_units()');
