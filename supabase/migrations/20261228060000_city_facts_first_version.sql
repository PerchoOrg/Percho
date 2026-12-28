-- A city's facts made before the first production ask stand on no version
-- (phase1384), as a community's do (`20261227064500`).
--
-- Owner 2026-12-28, of the ask he settled over six rounds on ten cities: 「好
-- 这个记为v1」. The ask of 2026-12-25 before it was numbered 1 on the track
-- `city.facts` (`apps/web/lib/content/versions.ts`); he had refused what it
-- brought back, it was a draft, and the track now begins with the new ask as
-- its version 1. The stamps already written say 1; this puts them on 0,
-- "before the first", so that no draft reads as the first version.
--
-- Records only: nothing of a city's content is touched. A metro area's facts
-- are a track of their own and are left as they are.

update public.content_stamps
   set version = 0
 where level = 'city'
   and track = 'city.facts'
   and made_at < '2026-12-28T06:15:00Z';
