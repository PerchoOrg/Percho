-- Photos an agent uploaded for a Neighborhood Spotlight (phase435).
--
-- An agent's material (agent_film_media, phase426) enters the film pipeline
-- the way a community's own site photos do — a place per Spotlight, linked to
-- the community as its amenities, every photo `pending` until Tag & Filter —
-- and needs its own provenance: `attribution` carries the agent, the
-- Spotlight, the media row and when the agent confirmed the right to use it.
-- Written by scripts/admin/ingest-agent-film.ts.

alter table public.poi_photos
  drop constraint if exists poi_photos_source_check;
alter table public.poi_photos
  add constraint poi_photos_source_check
  check (source in ('google_places', 'google_streetview', 'community_site', 'wikimedia_commons', 'agent_upload'));
