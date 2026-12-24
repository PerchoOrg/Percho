-- A community can now come from FMLS's own subdivision names.
--
-- `source` was 'agent' | 'nextdoor' | 'county_gis'. A film target is a
-- subdivision name FMLS sells homes under; when neither the Nextdoor seed nor
-- a county's plats has a row of that name where its sales are, one is made for
-- it at the middle of those sales (owner 2026-12-24: 「没有就建 不用再问了
-- 除非有conflict」). The first 96 were made by hand that day as 'agent'; the
-- job that makes them now writes 'fmls', so the rows can be told apart from a
-- person's and from a plat's, and found again.
alter table public.communities drop constraint if exists communities_source_chk;
alter table public.communities add constraint communities_source_chk
  check (source in ('agent', 'nextdoor', 'county_gis', 'fmls'));

comment on column public.communities.source is
  'Where the row came from: agent (created in the dashboard, or by hand), nextdoor (2026-07 seed import), county_gis (recorded-plat polygons from a county GIS service), fmls (made for a film target: an FMLS subdivision name with no row, placed at the middle of its sales).';
