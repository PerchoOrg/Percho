-- ─── A share cut for everyone, and one per agent whose card is on it ───
--
-- Owner 2026-12-03: sharing a film as a file is open to every agent; what is
-- paid for is the agent's own contact on the closing card. So a film keeps
-- one cut that names nobody (`agent_id` null), and has one more for each
-- agent whose card goes on it.
--
-- `details` is what the cut is drawn from besides the film — the place, the
-- seconds of the film's own closing card to take off, the sharer's card —
-- written by the route that asks, read by the job that cuts. `card` holds the
-- design version and those details, so a new phone or photo asks again.
--
-- `agents.video_share_enabled` keeps its name and now means the card: every
-- agent may share the file.
alter table public.share_cuts
  add column if not exists agent_id uuid references public.agents (id) on delete cascade,
  add column if not exists details jsonb;

alter table public.share_cuts drop constraint if exists share_cuts_film_uid_key;

alter table public.share_cuts
  add constraint share_cuts_film_agent_key unique nulls not distinct (film_uid, agent_id);

comment on table public.share_cuts is
  'A film re-cut for sharing as a file: mark + closing card. One per film (agent_id null), one per film and agent whose card is on it. Service role only.';

comment on column public.agents.video_share_enabled is
  'The agent''s own card on the closing page of a film they share as a file (paid). Sharing the file itself is open to every agent.';
