-- The city summary refreshes at midnight in Atlanta (phase750). Owner:
-- 「用亚特兰大凌晨0点」. pg_cron reads UTC: 05:00 UTC is 0:00 EST; while
-- daylight saving is on it runs at 1:00 EDT.

select cron.unschedule('refresh-city-geo-units');
select cron.schedule('refresh-city-geo-units', '0 5 * * *', 'select public.refresh_city_geo_units()');

comment on table public.city_geo_units is
  'City-level geo units for the discovery feed, refreshed daily at 05:00 UTC (midnight in Atlanta, EST) by refresh_city_geo_units() (pg_cron job refresh-city-geo-units) — up to a day behind communities/listings by design (phase747, phase750). community_count and sample_community_names count only communities WITH a cover photo; median_list_price/median_sample_size are NULL below an 8-listing sample. Read by apps/web/lib/feed/geo-units.ts.';
