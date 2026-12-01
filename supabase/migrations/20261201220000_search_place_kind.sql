-- ─── search_log / community_requests: city or community (phase508) ────
--
-- Owner 2026-12-01, on phase507's "Request this community": 「有可能是city？
-- 要确认好了」. Only the 8 filmed cities have a `cities` row; every other
-- Georgia city exists only as `communities.city`. So an empty search for
-- "roswell" was a request for a CITY recorded as a community request.
--
-- The server now settles what the words name before the app labels the
-- button (`lib/listings/search-place.ts`):
--   place_kind     'city' — the words equal an active community's city;
--                  'community' — they are in a community's name;
--                  null — neither (a typo, or a place we do not hold).
--   place_name     the city, or the community when exactly one is meant.
--   community_id   that community, when exactly one is meant.
-- Rows written before this migration keep nulls.
-- ─────────────────────────────────────────────────────────────────────

alter table public.search_log
  add column place_kind text check (place_kind in ('city', 'community'));

alter table public.community_requests
  add column place_kind text check (place_kind in ('city', 'community')),
  add column place_name text,
  add column community_id uuid;
