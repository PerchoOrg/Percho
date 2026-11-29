-- ─── An agent turns a Spotlight off and on, or deletes it ───
--
-- Owner 2026-11-29: 「状态管理 可以activate deactivate delete...」.
--
-- `active`: a live Spotlight the agent has switched off stays theirs, with
-- its cut, but plays nowhere — not in the feed, not on its share link — until
-- they switch it on. Every existing Spotlight is on.
alter table public.agent_films
  add column if not exists active boolean not null default true;

comment on column public.agent_films.active is
  'False: the agent switched this Spotlight off; its cuts play nowhere until it is on again.';

-- A deleted Spotlight takes its cuts with it. Until now the link was
-- `on delete set null`, which would have turned a deleted agent's cut into
-- an un-credited film of Percho's own — and the feed prefers those.
alter table public.tour_assemblies
  drop constraint if exists tour_assemblies_agent_film_id_fkey;
alter table public.tour_assemblies
  add constraint tour_assemblies_agent_film_id_fkey
  foreign key (agent_film_id) references public.agent_films(id) on delete cascade;
