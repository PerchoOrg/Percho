-- phase1651: what Search finds a community by, kept and made again each week.
--
-- Owner, 2027-01-01: 「要确保这不是一次性的计算，在每天更新房子的管线里也要
-- 确保我们现在做的所有工作都可以持续的被维护」. A community's page prints an
-- amenity half its listings name; Search is to miss nobody, so it takes one a
-- quarter of them name, or one the community's own facts say it has.
-- `scripts/admin/build-community-facts.ts` writes both, weekly.
alter table public.community_home_facts
  add column if not exists search_amenities text[] not null default '{}';

-- What the facts were found to say a community shares, and of which answer:
-- a community is asked about again only when its facts are newer.
alter table public.community_page_data drop constraint community_page_data_kind_check;
alter table public.community_page_data add constraint community_page_data_kind_check
  check (kind in ('safety', 'values', 'highway', 'commute', 'police', 'visit', 'shares'));
