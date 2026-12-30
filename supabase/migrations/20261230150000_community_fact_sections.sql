-- Which section of a community's Explore page a fact goes under (phase1530).
--
-- Owner 2026-12-30, of the page drawn in seven sections
-- (/demos/explore-content-v6): 「facts如果太长有咩有可能每个部分下面放几个？」,
-- then 「分段 跑codex拿到每一条的类别」. A fact had a side and a place in its
-- list and nothing that says what it is about.
--
-- Null: not asked yet. 'none': asked, and no section is about it — it stays in
-- the Facts block alone. Written by `lib/communities/fact-sections.ts`.
-- Additive; the table keeps its row level security and has no policies.
alter table public.community_facts
  add column section text
    check (section in ('price', 'homes', 'community', 'schools', 'convenience', 'getting_around', 'crime', 'none'));
