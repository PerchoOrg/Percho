-- Home facts from the FMLS feed, for the home page and the feed card's
-- highlights (phase543).
--
-- The Bridge feed returns ~295 fields per listing; `listings` kept eight of
-- them. This holds the ones a buyer reads — per-level beds and baths, tax,
-- HOA, room and lot features, school names, list-price history, the listing
-- side's phone numbers — as one validated object
-- (`apps/web/lib/listings/home-details.ts` is the shape and its only writer's
-- source). One jsonb column rather than forty: nothing filters or sorts on
-- these, and the importer replaces the object whole on every run.
--
-- No policy change: `listings` rows are already readable where the listing
-- is, and nothing here is withheld from display (no lockbox or showing
-- fields are copied).
alter table public.listings
  add column if not exists home_details jsonb;

comment on column public.listings.home_details is
  'Display facts from the FMLS feed (see apps/web/lib/listings/home-details.ts). Null for listings not imported from it.';
