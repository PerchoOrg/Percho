-- ─── community_contributions.city_id (phase646) ─────────────────────────
--
-- Owner 2026-12-03: 「每个city 和community卡 explore页面要有上传更多照片和视频的地方」.
-- A send from a city's Explore page is material of the city, not of one
-- community in it: `city_id` names the city, `community_id` stays null.
-- Additive, nullable, no backfill. RLS unchanged (enabled, no policies —
-- only the service role behind /api/mobile/contributions touches it).
-- ─────────────────────────────────────────────────────────────────────

alter table public.community_contributions
  add column city_id uuid references public.cities(id) on delete set null;

create index community_contributions_city_idx
  on public.community_contributions (city_id, created_at desc)
  where city_id is not null;
