-- A city's and a metro area's facts, kept whole (phase1307).
--
-- Owner 2026-12-25: 「facts需要加到所有层级」. A community's Good to know and
-- Trade-off have been kept in `community_facts` since phase1294; a city and a
-- metro area had none. These two are that table again, one for each level,
-- with the level's own column for the place — as `city_*` and `metro_area_*`
-- mirror the community's film tables.
--
-- One row a fact an answer: as it was found, as a buyer reads it, and, where
-- it is off the page, why (`apps/web/lib/communities/facts-store.ts`). They
-- are asked alone, by the `facts` step of a film's run
-- (`apps/web/lib/poi/tour-steps/facts.ts`), so `asked_by` is 'facts'.
--
-- A reviewer's mark is on the row: `dropped_at`, `dropped_by`. A fact marked
-- on /review is off every page built from these rows, and one found again in
-- the same words stays off (`droppedLines`). A community's marks are a table
-- of their own (`community_facts_dropped`), written before these existed.
--
-- Nothing reads these for a buyer yet: no page prints a city's or an area's
-- facts until the owner has seen what comes back.
--
-- Service-role only, like community_facts: RLS on, no policies.

create table public.city_facts (
  city_id     uuid not null references public.cities(id) on delete cascade,
  answer      text not null,
  asked_by    text not null,
  found_at    timestamptz not null,
  side        text not null check (side in ('good', 'watch')),
  -- Its place in that list, the most telling first.
  place       smallint not null,
  -- As it was found.
  line        text not null,
  why         text not null,
  source      text not null,
  -- As a buyer reads it; null until it is written.
  plain_side  text check (plain_side in ('good', 'watch')),
  plain_line  text,
  plain_why   text,
  -- Why it is off the page; null: it may be printed.
  left_out    text check (left_out in ('everywhere', 'means nothing', 'unclear', 'rule')),
  worded_at   timestamptz,
  -- Marked by a reviewer on /review.
  dropped_at  timestamptz,
  dropped_by  uuid references public.agents(id) on delete set null,
  primary key (city_id, answer, side, place)
);

create index city_facts_newest on public.city_facts (city_id, found_at desc);

alter table public.city_facts enable row level security;

create table public.metro_area_facts (
  metro_area_id uuid not null references public.metro_areas(id) on delete cascade,
  answer        text not null,
  asked_by      text not null,
  found_at      timestamptz not null,
  side          text not null check (side in ('good', 'watch')),
  place         smallint not null,
  line          text not null,
  why           text not null,
  source        text not null,
  plain_side    text check (plain_side in ('good', 'watch')),
  plain_line    text,
  plain_why     text,
  left_out      text check (left_out in ('everywhere', 'means nothing', 'unclear', 'rule')),
  worded_at     timestamptz,
  dropped_at    timestamptz,
  dropped_by    uuid references public.agents(id) on delete set null,
  primary key (metro_area_id, answer, side, place)
);

create index metro_area_facts_newest on public.metro_area_facts (metro_area_id, found_at desc);

alter table public.metro_area_facts enable row level security;
