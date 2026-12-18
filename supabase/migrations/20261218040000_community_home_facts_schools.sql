-- ─── community_home_facts.schools (phase1064) ─────────────────────────
--
-- Owner 2026-12-17, on a count that found a community's page naming the
-- NEAREST school where its own listings name another, for a third of the
-- communities the feed can judge: 「应该以fmls找到的数据为准 学校要包括这个
-- 学区的所有 并且要知道哪个是最好的」.
--   schools   {elementary?, middle?, high?}, each [{name, listings}] — the
--             schools the community's listings name (two years of sales and
--             what is for sale), most-named first. A school counts from two
--             listings and a fifth of those naming one, so one agent's slip is
--             not a school and a community two schools serve keeps both.
--             Null where fewer than five listings name a school.
--
-- `community:profile` ranks these in place of the nearest school.
-- ─────────────────────────────────────────────────────────────────────

alter table public.community_home_facts add column schools jsonb;
