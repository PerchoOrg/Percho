-- A metro area's facts: the group each is in, and the drafts stand on no
-- version (phase1399), as a city's and a community's do (`20261228060000`,
-- `20261227064500`).
--
-- Owner 2026-12-28, of an area's facts shown in groups by what a mover weighs:
-- 「主题分组好」; of the ask settled over three rounds on four areas
-- (`/demos/area-facts-v3`) going into the code: 「可以」. A fact of an area
-- now carries its group — weather, costs, work, life, sides, homes,
-- getting-about, schools (`AREA_FACT_TOPICS`, `lib/communities/wider-facts.ts`)
-- — so that a page can show it under its heading. The facts of the draft ask
-- of 2026-12-25 have none.
--
-- That draft was numbered 1 on the track `area.facts`; he had refused what it
-- brought back (「同样的 需要改进」), and the track now begins with the new ask
-- as its version 1. The two stamps it wrote say 1; this puts them on 0,
-- "before the first".
--
-- Additive, and records only: no fact is touched.

alter table public.metro_area_facts
  add column topic text
    check (topic in ('weather', 'costs', 'work', 'life', 'sides', 'homes', 'getting-about', 'schools'));

comment on column public.metro_area_facts.topic is
  'The group the fact is in on the area''s page; null for a fact found before the groups (phase1399).';

update public.content_stamps
   set version = 0
 where level = 'area'
   and track = 'area.facts'
   and made_at < '2026-12-28T08:32:00Z';
