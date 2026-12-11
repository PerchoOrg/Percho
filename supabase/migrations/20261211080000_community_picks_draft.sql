-- A list made but not yet shared is a draft (phase921). Owner, 2026-12-11:
-- 「状态很乱 open 不open是对clients说的 agent自己管理就三种状态 active closed
-- draft 再加delete」. Send picks makes a client's list at Create picks (phase911)
-- and shares it after; until the share sheet has closed, the list is the
-- agent's draft. Lists already there were all shared: false, no backfill.

alter table public.community_picks
  add column draft boolean not null default false;
