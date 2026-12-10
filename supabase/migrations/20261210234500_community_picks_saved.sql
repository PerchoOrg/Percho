-- Community Picks v3 (phase893). Owner, 2026-12-10, on `/demos/client-picks-v3`:
-- a list of communities is named and kept so it can go to other clients
-- (「可以给当前的picks起一个名字 可以给别的clients reuse」, and 「不要用set 就用
-- picks」), at most ten communities (「一次最多可以选10个分享」), each with an
-- optional line on why the agent picked it.
--
-- `agent_saved_picks` is what the agent names and reuses; each client still
-- gets their own `community_picks` row and link (so likes stay per person),
-- pointing back at the saved picks it came from and carrying its own copy of
-- the reasons as sent. Server-only, as the tables of 20261210230000.

create table public.agent_saved_picks (
  id             uuid primary key default gen_random_uuid(),
  agent_id       uuid not null references public.agents (id) on delete cascade,
  name           text not null,
  filters        jsonb not null,
  kind           text not null default 'all',
  community_ids  uuid[] not null check (cardinality(community_ids) between 1 and 10),
  -- { "<community id>": "Walk to the farm and the trail — great with kids." }
  reasons        jsonb not null default '{}',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index agent_saved_picks_agent_idx on public.agent_saved_picks (agent_id, updated_at desc);

alter table public.agent_saved_picks enable row level security;

alter table public.community_picks
  add column saved_id uuid references public.agent_saved_picks (id) on delete set null,
  add column reasons  jsonb not null default '{}';
