-- Every fact found about a community, kept whole (phase1294).
--
-- Owner 2026-12-25: 「先存最完整的版本 怎么删除和过滤是后话」. Until now a page's
-- facts were made from the newest research answer each time it was built, and
-- a fact left off the page was kept nowhere in the words a buyer reads. Here
-- each answer is kept as it came, with the plain words written for every fact
-- and, where one is off the page, why. What the page prints is a choice made
-- when it is built (`community:profile`), and can change without asking again.
--
-- One row a fact an answer. `answer` stands for the answer it came in, so a
-- run copied for a new film does not store its research twice.
--
-- Service-role only, like film_boards: RLS on, no policies.

create table public.community_facts (
  community_id uuid not null references public.communities(id) on delete cascade,
  answer       text not null,
  -- What asked: 'films-2026-12-23' (the pass over films made before research was
  -- asked), 'research', 'facts' (asked for alone).
  asked_by     text not null,
  found_at     timestamptz not null,
  side         text not null check (side in ('good', 'watch')),
  -- Its place in that list, the most telling first.
  place        smallint not null,
  -- As it was found.
  line         text not null,
  why          text not null,
  source       text not null,
  -- As a buyer reads it; null until it is written.
  plain_side   text check (plain_side in ('good', 'watch')),
  plain_line   text,
  plain_why    text,
  -- Why it is off the page: 'everywhere', 'means nothing', 'unclear', 'rule'
  -- (`own-lines.ts`: a portal for a source, crime, a price). Null: it may be printed.
  left_out     text check (left_out in ('everywhere', 'means nothing', 'unclear', 'rule')),
  worded_at    timestamptz,
  primary key (community_id, answer, side, place)
);

create index community_facts_newest on public.community_facts (community_id, found_at desc);

alter table public.community_facts enable row level security;
