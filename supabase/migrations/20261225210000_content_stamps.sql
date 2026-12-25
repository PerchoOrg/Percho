-- Which version of its prompt or rules made each part of a place's content
-- (phase1302).
--
-- Owner 2026-12-25, of the audit: 「版本管理只看到research 没有facts和其他的需要
-- 控制的步骤」. Until now only a community's research could say which wording had
-- made it, read off the prompt its run kept. Every other part — the facts, how
-- they are worded, the photo readings, the rules a board is planned by, the
-- lines, a city's script — had a date at most, so "which places are behind
-- version N" had no answer and a change meant doing everything again.
--
-- One row each time a part is made for a place. The newest row of a place and
-- a track is what it stands on; the rows before it are its history. `track`
-- is a key of `apps/web/lib/content/versions.ts`, which holds what each
-- version changed. `level` and `place_id` name a community, a city or a metro
-- area: three tables, so no foreign key.
--
-- `basis` says how the row is known: 'step' — written by the step as it made
-- the part; 'read' — worked out afterwards from a prompt the run had kept;
-- 'date' — from when the part was made, against the days the versions began.
--
-- Service-role only, like film_boards: RLS on, no policies.

create table public.content_stamps (
  id        bigint generated always as identity primary key,
  level     text not null check (level in ('community', 'city', 'area')),
  place_id  uuid not null,
  track     text not null,
  version   integer not null check (version >= 0),
  -- The model that answered, where the step knows it.
  model     text,
  -- The run it was made on (community_tour_runs / city_tour_runs / …), when it
  -- was made on one: a film on show is told by its cut's run.
  run_id    uuid,
  made_at   timestamptz not null default now(),
  basis     text not null default 'step' check (basis in ('step', 'read', 'date'))
);

create index content_stamps_newest
  on public.content_stamps (level, track, place_id, made_at desc);
create index content_stamps_run on public.content_stamps (run_id) where run_id is not null;

alter table public.content_stamps enable row level security;
