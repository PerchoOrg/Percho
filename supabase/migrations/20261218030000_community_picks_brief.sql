-- A buyer's own page on Community Picks (phase1063). Owner, 2026-12-18, on
-- five of an agent's live buyers whose asks the Search finder cannot be set
-- to (a named school's zone, four bedrooms, new or redone): build it on Picks
-- 「好」, and learn from what each buyer does with their page in 72 hours.
--
-- `brief` is what the buyer asked for, in the terms a home can answer
-- (`pickBriefSchema`), with what the FMLS feed said of each community when the
-- page was made. A list that has one shows the homes that fit the brief, not
-- the homes in a price band. Null on every list made in the app.
--
-- `answered_at` is the client pressing "Send my shortlist"; `answer_told_at`
-- is the notifier having told the agent of it.

alter table public.community_picks
  add column brief jsonb,
  add column answered_at timestamptz,
  add column answer_told_at timestamptz;

-- A third answer between the heart and the pass, and why a place was passed.
alter table public.community_pick_reactions
  drop constraint community_pick_reactions_verdict_check,
  add constraint community_pick_reactions_verdict_check
    check (verdict in ('like', 'maybe', 'pass')),
  add column pass_reason text;

alter table public.community_pick_city_reactions
  drop constraint community_pick_city_reactions_verdict_check,
  add constraint community_pick_city_reactions_verdict_check
    check (verdict in ('like', 'maybe', 'pass')),
  add column pass_reason text;

-- What a client did on their page, as it happened: the reaction rows hold
-- where each place stands now, this holds the order and the return visits.
-- Server-only, as the other picks tables: RLS on, no policies.
create table public.community_pick_events (
  id        bigint generated always as identity primary key,
  pick_id   uuid not null references public.community_picks (id) on delete cascade,
  at        timestamptz not null default now(),
  kind      text not null check (
    kind in ('open', 'play', 'watch', 'map', 'homes', 'home', 'verdict', 'note', 'send')
  ),
  -- A community's uuid or a city's id; null for the page's own events.
  place_id  text,
  detail    jsonb
);

create index community_pick_events_pick_idx on public.community_pick_events (pick_id, at);

alter table public.community_pick_events enable row level security;
