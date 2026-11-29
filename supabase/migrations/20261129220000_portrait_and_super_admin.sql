-- ─── A talking portrait on a Spotlight; one super admin ───
--
-- Owner 2026-11-29: 「有没有可能用agent头像生成一段视频放在agent card的地方
-- 像是在实时解说」 → test it on Vivian's account (「用Vivian的账号做测试」),
-- and 「把我设置super admin账号 可以access她的测试数据」.
--
-- `agent_films.portrait`: the agent asked for their photo to speak the
-- narration in the corner of the film (HeyGen Avatar 6 Turbo, a paid
-- feature, off until chosen). `tour_assemblies.portrait`: whether a cut has
-- it — a Spotlight keeps cuts with and without, as it keeps one per voice
-- (phase471), and switches between them.
--
-- `agents.super_admin`: sees and manages every agent's Spotlights from the
-- app. Not `is_admin`, which every staff agent holds for the web admin.
alter table public.agent_films
  add column if not exists portrait boolean not null default false;
alter table public.tour_assemblies
  add column if not exists portrait boolean not null default false;
alter table public.agents
  add column if not exists super_admin boolean not null default false;

comment on column public.agent_films.portrait is
  'The agent''s photo speaks the narration in the film''s corner (paid feature; off until the agent chooses it).';
comment on column public.tour_assemblies.portrait is
  'For a Spotlight cut: whether it carries the talking portrait.';
comment on column public.agents.super_admin is
  'Sees and manages every agent''s Spotlights from the app. Set by hand.';
