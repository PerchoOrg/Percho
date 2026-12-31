-- Where Directions takes a buyer who drives to a community (phase1605): one
-- more kind of page data, written weekly by
-- `scripts/admin/build-community-facts.ts`. Nothing stored changes; the table
-- stays service-role only.
alter table public.community_page_data drop constraint community_page_data_kind_check;
alter table public.community_page_data add constraint community_page_data_kind_check
  check (kind in ('safety', 'values', 'highway', 'commute', 'police', 'visit'));
