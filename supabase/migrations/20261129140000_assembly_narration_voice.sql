-- ─── A Spotlight keeps a cut in each voice ───
--
-- Owner 2026-11-29, after switching St. Ives back to Percho's voice and seeing
-- nothing change: 「应该保持两个版本 随时切换」. A Spotlight is now cut once
-- per voice — Percho's, and the agent's when they have one — and switching
-- its narration points `agent_films.assembly_id` at the cut in that voice.
--
-- `narration_voice` records which voice a cut speaks in. Null for Percho's
-- own films and for cuts made before this, which the worker reads as
-- "whatever the Spotlight was set to".
alter table public.tour_assemblies
  add column if not exists narration_voice text
    check (narration_voice in ('percho', 'agent'));

comment on column public.tour_assemblies.narration_voice is
  'For a Spotlight cut (agent_film_id set): the voice it is narrated in. Null: Percho films, and cuts from before phase471.';
