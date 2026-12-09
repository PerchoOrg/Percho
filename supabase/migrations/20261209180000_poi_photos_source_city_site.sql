-- A city's own sites as a photo source (phase849).
-- Written by a city film's `ingest` step (apps/web/lib/poi/tour-steps/city-sites.ts):
-- the city government's site and its visitors' site, and any .gov page a
-- highlight names as its own. Owner 2026-12-09 approved reading them, as a
-- community's own site is read.

alter table public.poi_photos
  drop constraint if exists poi_photos_source_check;
alter table public.poi_photos
  add constraint poi_photos_source_check
  check (source in ('google_places', 'google_streetview', 'community_site', 'wikimedia_commons', 'agent_upload', 'school_site', 'city_site'));
