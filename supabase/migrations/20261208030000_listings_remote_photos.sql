-- ─── listings.remote_photos, listings.bgm_path (phase783) ─────────────
--
-- Owner 2026-12-07: 「现在把fmls 的listing全面接入communities」, then
-- 「现场动 / 只做有片子的小区」 — every home for sale in a filmed community
-- is on its community's page, shown as its photos (the app's photo strip),
-- with no film rendered and no photo copied.
--
--   remote_photos  the home's gallery as the FMLS feed serves it, in the
--                  listing agent's order: [{url, w, h}]. The photos stay on
--                  the feed's CDN — nothing is uploaded to Storage and there
--                  are no `listing_photos` rows for these homes. On the
--                  listing row because a gallery is ~50 photos: 580 homes
--                  as `listing_photos` rows is 29,000 rows behind a
--                  1000-row read cap. Null for every other listing.
--   bgm_path       the track under the home's photo strip ("vibe/file.mp3"
--                  in the `bgm` bucket), chosen as a home tour's is, for a
--                  home that has no tour to take it from.
--
-- Written by `scripts/admin/refresh-fmls-listings.ts`. Covered by the
-- table's existing RLS — columns of a row a buyer may already read.
-- ─────────────────────────────────────────────────────────────────────

alter table public.listings
  add column if not exists remote_photos jsonb,
  add column if not exists bgm_path text;

comment on column public.listings.remote_photos is
  'FMLS gallery served from the feed''s CDN, in order: [{url, w, h}]. Null when the photos are listing_photos rows.';
comment on column public.listings.bgm_path is
  'Music under the home''s photo strip, "vibe/file.mp3" in the bgm bucket, when no tour carries one.';
