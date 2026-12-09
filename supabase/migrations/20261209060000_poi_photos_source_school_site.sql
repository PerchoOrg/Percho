-- A school's own website as a photo source (phase837).
-- Written by the tour's `schools` step (apps/web/lib/poi/tour-steps/school-sites.ts)
-- for a school Google Places has no photo of. Owner 2026-12-09: 「可以找学校官网」.

alter table public.poi_photos
  drop constraint if exists poi_photos_source_check;
alter table public.poi_photos
  add constraint poi_photos_source_check
  check (source in ('google_places', 'google_streetview', 'community_site', 'wikimedia_commons', 'agent_upload', 'school_site'));
