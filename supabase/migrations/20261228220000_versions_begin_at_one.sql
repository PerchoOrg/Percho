-- Every version begins again at 1 (phase1390).
--
-- Owner 2026-12-28, before anybody is invited in: 「所有版本都变成v1 都是在正式
-- 推广前」. A track's version 1 is what it asked that day
-- (`apps/web/lib/content/versions.ts`); what it was numbered before are drafts,
-- and what was made by one stands on 0, as a community's and a city's facts
-- have since `20261227064500` and `20261228060000`.
--
-- The number a stamp had is kept (`was`): which films an old research made is
-- still a question one may ask. What the old numbers were is in
-- `docs/pipelines/versions-before-launch.md`.
--
-- Records only: nothing of a place's content is touched. The number a kept
-- photo reading carries (`poi_photos.curator_version`) is not one of these and
-- stays: readings are used again by it.

alter table public.content_stamps add column was integer;

comment on column public.content_stamps.was is
  'The number this stamp had before every track began again at 1 (phase1390); null for one written since, or whose track had one version.';

with newest(track, v) as (
  values
    ('research', 8),
    ('around.notes', 2),
    ('place.facts', 6),
    ('lines.told', 10),
    ('lines.retell', 9),
    ('plan.rules', 5),
    ('curate', 3),
    ('city.research', 2),
    ('city.profile', 2),
    ('city.section', 2),
    ('city.film.rules', 4),
    ('area.research', 3),
    ('area.script', 4),
    ('area.film.rules', 3)
)
update public.content_stamps s
   set was = s.version,
       version = case when s.version >= n.v then 1 else 0 end
  from newest n
 where s.track = n.track;
