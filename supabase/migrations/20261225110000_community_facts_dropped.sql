-- A community's facts judged with its photos (phase1288).
--
-- Owner 2026-12-25, of /review: 「admin review的时候也可以加上facts」, and that a
-- fact marked there leaves the community's page: 「1可以」. A page's facts are
-- built from research (`community:profile`), so taking one out of
-- `communities.profile` alone would bring it back with the next build. This is
-- the list each build leaves out.
--
-- One row a fact, as the reviewer read it. The side, the sentence and the
-- source are kept so that one dropped by mistake can be put back.
--
-- Service-role only, like film_boards: RLS on, no policies. The /review route
-- checks the caller (`requireReviewer`) before it writes with the service key.

create table public.community_facts_dropped (
  community_id uuid not null references public.communities(id) on delete cascade,
  line         text not null,
  side         text not null check (side in ('good', 'watch')),
  why          text not null,
  source       text not null,
  dropped_by   uuid references public.agents(id) on delete set null,
  dropped_at   timestamptz not null default now(),
  primary key (community_id, line)
);

alter table public.community_facts_dropped enable row level security;
