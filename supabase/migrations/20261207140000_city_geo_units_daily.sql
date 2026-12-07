-- The city summary refreshes once a day, not every hour (phase749). Owner:
-- 「不用每小时 每天凌晨跑一次就行」. 11:17 UTC is 3:17 am Pacific, 6:17 am in
-- Atlanta (an hour later on both while daylight saving is off).

select cron.unschedule('refresh-city-geo-units');
select cron.schedule('refresh-city-geo-units', '17 11 * * *', 'select public.refresh_city_geo_units()');

comment on table public.city_geo_units is
  'City-level geo units for the discovery feed, refreshed daily at 11:17 UTC by refresh_city_geo_units() (pg_cron job refresh-city-geo-units) — up to a day behind communities/listings by design (phase747, phase749). community_count and sample_community_names count only communities WITH a cover photo; median_list_price/median_sample_size are NULL below an 8-listing sample. Read by apps/web/lib/feed/geo-units.ts.';
