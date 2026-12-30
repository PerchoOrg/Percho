-- Which of three heads a fact is drawn under, at every level (phase1561).
--
-- Owner 2026-12-30, of Good to know / Trade-off: 「听着有点吓人 比如什么路要在
-- 2027年关闭 这是一个信息 但是不会过于影响生活 我们可以分成三个档位」, and of the
-- thirteen places tried (/demos/fact-tiers-v1) 「做」.
--
--   perk      Perks: a reader is glad of it
--   know      Good to know: neither good nor bad, or small, or it ends
--   heads_up  Heads up: it lasts, and it weighs on the choice
--
-- `tier_rank`: its place under that head, 0 the one that matters most.
-- Null: not sorted yet. `side` stays as it is: the films and the apps before
-- this phase read it. Written by `lib/communities/fact-tiers.ts`.
-- Additive; the tables keep their row level security and have no policies.
-- Timed before 20261230150000 (community_facts.section), which waits for the
-- owner's word: a plain push still works for that one afterwards.
alter table public.community_facts
  add column tier text check (tier in ('perk', 'know', 'heads_up')),
  add column tier_rank smallint;
alter table public.city_facts
  add column tier text check (tier in ('perk', 'know', 'heads_up')),
  add column tier_rank smallint;
alter table public.metro_area_facts
  add column tier text check (tier in ('perk', 'know', 'heads_up')),
  add column tier_rank smallint;
