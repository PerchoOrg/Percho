-- Which police force serves a community (phase1563): one more kind of page
-- data beside the four, written by `scripts/admin/import-community-police.ts`.
-- Nothing stored changes; the table stays service-role only.
alter table public.community_page_data drop constraint community_page_data_kind_check;
alter table public.community_page_data add constraint community_page_data_kind_check
  check (kind in ('safety', 'values', 'highway', 'commute', 'police'));
