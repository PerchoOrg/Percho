-- ─── An agent asks for a new version of a live Spotlight ───
--
-- Owner 2026-11-29: photos added to a live Spotlight sit there until the
-- film is cut again, and the agent decides when — a "Make a new version"
-- button under the photos, shown only when there are photos the current cut
-- does not have (「如果没有新的照片 就说已经都加进去了」).
--
-- Set when the agent taps it; a request is open while it is newer than the
-- Spotlight's current cut (`tour_assemblies.created_at` of `assembly_id`).
-- Nothing is dropped or backfilled.
alter table public.agent_films
  add column if not exists remake_requested_at timestamptz;

comment on column public.agent_films.remake_requested_at is
  'When the agent last asked for a new version; open while newer than the current cut.';
