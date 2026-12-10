-- Community Picks (phase888): an agent's list of filmed communities for one
-- client, found by the Search finder's conditions and shared as one link,
-- `percho.co/p/<code>`. Owner, 2026-12-10, on `/demos/client-picks-v2`:
-- 「可以」, name 「a」 (Community Picks); new homes go to the agent first and
-- the client may follow the list themselves, free.
--
-- Three tables, all written by the server alone: the agent's routes after
-- `requireAgent`, the link's routes after reading the row its code names. RLS
-- is on with no policies, so neither the anon nor the signed-in role reads or
-- writes them directly.

create table public.community_picks (
  id              uuid primary key default gen_random_uuid(),
  -- The link's last part. Unguessable: whoever holds it sees and reacts.
  code            text not null unique,
  agent_id        uuid not null references public.agents (id) on delete cascade,
  client_name     text not null,
  title           text not null,
  note            text,
  -- The finder's conditions (`FinderFilters`) and kind, as the agent set them.
  filters         jsonb not null,
  kind            text not null default 'all',
  -- In the agent's order.
  community_ids   uuid[] not null,
  -- The agent follows the list: new homes in budget are told to them first.
  watch_new       boolean not null default true,
  -- Homes the client has been sent (the list when it was shared, then each
  -- batch the agent sent), and homes the agent chose not to send. A home in
  -- budget that is in neither is new.
  homes_sent      uuid[] not null default '{}',
  homes_skipped   uuid[] not null default '{}',
  -- The last batch sent: the client's page marks these NEW.
  homes_new       uuid[] not null default '{}',
  -- New homes the agent has already been emailed about.
  agent_told      uuid[] not null default '{}',
  sent_at         timestamptz not null default now(),
  opened_at       timestamptz,
  closed_at       timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index community_picks_agent_idx on public.community_picks (agent_id, created_at desc);

alter table public.community_picks enable row level security;

-- The client's answer to one community of a list: a heart or a pass, a note,
-- whether they watched its tour and which of its homes they opened.
create table public.community_pick_reactions (
  pick_id       uuid not null references public.community_picks (id) on delete cascade,
  community_id  uuid not null references public.communities (id) on delete cascade,
  verdict       text check (verdict in ('like', 'pass')),
  note          text,
  watched_at    timestamptz,
  opened_homes  uuid[] not null default '{}',
  updated_at    timestamptz not null default now(),
  primary key (pick_id, community_id)
);

alter table public.community_pick_reactions enable row level security;

-- A client following a list by email: new homes in budget are mailed to them,
-- at most once a day, each home once. `token` is the unsubscribe link's.
create table public.community_pick_follows (
  id          uuid primary key default gen_random_uuid(),
  pick_id     uuid not null references public.community_picks (id) on delete cascade,
  email       text not null,
  token       uuid not null unique default gen_random_uuid(),
  -- Homes already mailed, or there when they followed.
  told        uuid[] not null default '{}',
  mailed_at   timestamptz,
  stopped_at  timestamptz,
  created_at  timestamptz not null default now(),
  unique (pick_id, email)
);

alter table public.community_pick_follows enable row level security;
