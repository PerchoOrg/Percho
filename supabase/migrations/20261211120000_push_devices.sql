-- Push notifications (phaseXXX). Owner, 2026-12-10: 「watch for new home 可以有
-- app提示」, then 「做…之前的一个n 关于notification」 — new homes in a Community
-- Picks list come to the phone: the agent who follows the list, and a buyer
-- who follows it or opened it in the app.
--
-- Both tables are written by the server alone: `/api/mobile/push-device` after
-- reading the caller's session, and `scripts/admin/notify-community-picks.ts`
-- with the service role. RLS is on with no policies, so neither the anon nor
-- the signed-in role reads or writes them directly.

-- A phone that may be pushed to, for the account signed in on it. `token` is
-- the native APNs device token (Percho sends to Apple itself, not through
-- Expo's service); a token moves to whoever signs in on that phone next.
-- `environment` is the APNs host its build answers on: a build signed for
-- development gets sandbox tokens, an ad hoc, TestFlight or App Store build
-- production ones.
create table public.push_devices (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  token        text not null unique,
  environment  text not null check (environment in ('sandbox', 'production')),
  platform     text not null default 'ios' check (platform in ('ios')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index push_devices_user_idx on public.push_devices (user_id);

alter table public.push_devices enable row level security;

-- New homes already pushed to a buyer, per list. The agent's pushes are kept
-- in `community_picks.agent_told` with their email; a follower's email in
-- `community_pick_follows.told`, which a push reads but does not write, so
-- the daily email still lists what the phone said first.
create table public.push_pick_told (
  pick_id    uuid not null references public.community_picks (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  told       uuid[] not null default '{}',
  pushed_at  timestamptz,
  primary key (pick_id, user_id)
);

alter table public.push_pick_told enable row level security;
