-- Two film steps the admin page can ask the Mac to run (phase614).
--
-- `listings` (FMLS galleries when a community has no footage of its own) and
-- `explore` (the community's page: values, highway, safety, profile, cover,
-- audit) existed only as `pnpm tour <slug> --steps …` on the Mac: `explore`
-- runs for ten minutes and writes data files in the checkout, neither of
-- which a Vercel function can do. Owner 2026-12-03: 「listing explore 做！」.
--
-- They go through the queue the Mac already polls (`host_commands`, phase605)
-- rather than a route of their own: the page leaves a row, the Mac runs the
-- same command a person would. `args` carries which community and run;
-- `started_at` is the Mac saying it has begun, since these take minutes where
-- a restart takes none.

alter table public.host_commands
  drop constraint host_commands_action_check,
  add constraint host_commands_action_check check (action in ('restart', 'tour-step')),
  add column args jsonb,
  add column started_at timestamptz;
