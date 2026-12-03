-- ─── Share cuts: a film re-cut for posting as a file ───
--
-- Owner 2026-12-03, on the first film shared as a video file (phase592):
-- 「share video是个裸video 有没有办法加上percho的logo和名字」. The file an
-- agent posts now carries the app's mark for its whole length and ends on a
-- card — the vision line, how to get the app, the agent's own card.
--
-- One row per film (its Stream uid) and agent. The app's route writes
-- `requested`; `scripts/admin/run-share-cuts.ts` on the render Mac makes the
-- cut, uploads it and writes `ready` with its address. `card` is the agent's
-- card as it was drawn, so a changed phone or photo asks for a new cut. A
-- re-cut film has a new uid and so a new row.
--
-- Service role only: no client reads or writes this.
create table if not exists public.share_cuts (
  id uuid primary key default gen_random_uuid(),
  film_uid text not null,
  agent_id uuid not null references public.agents (id) on delete cascade,
  status text not null default 'requested' check (status in ('requested', 'ready', 'failed')),
  card text not null,
  url text,
  error text,
  requested_at timestamptz not null default now(),
  ready_at timestamptz,
  unique (film_uid, agent_id)
);

alter table public.share_cuts enable row level security;

comment on table public.share_cuts is
  'A film re-cut for sharing as a file: mark + closing card, one per film and agent. Service role only.';
