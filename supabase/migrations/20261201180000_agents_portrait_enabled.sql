-- ─── The talking portrait is switched on per agent ───
--
-- Owner 2026-12-01, the day 1.1.2 reached the store: 「live portrait很贵
-- 暂时不能让所有人用」. A Spotlight's "Live portrait" switch queues a HeyGen
-- cut (~$4) by itself, for any agent with a live Spotlight and a photo.
--
-- `agents.portrait_enabled`: this agent may switch it on. Off for everyone
-- until set by hand; the super admin starts with it.
alter table public.agents
  add column if not exists portrait_enabled boolean not null default false;

comment on column public.agents.portrait_enabled is
  'May switch on a Spotlight''s talking portrait (a paid HeyGen cut). Set by hand.';

update public.agents set portrait_enabled = true where super_admin;
