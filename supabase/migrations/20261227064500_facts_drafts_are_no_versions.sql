-- A community's facts made before the first production ask stand on no version
-- (phase1342).
--
-- Owner 2026-12-27, of the ask he ordered every community asked again by:
-- 「这是正式上线的第一版」, 「把这个facts的prompt 的版本作为v1」. The five ways the
-- facts were made before it were numbered 1 to 5 on the track `facts`
-- (`apps/web/lib/content/versions.ts`); they were drafts, and the track now
-- begins with this ask as its version 1. The stamps already written say the
-- old numbers; this puts them on 0, "before the first", so that no draft reads
-- as the first version or later.
--
-- Records only: nothing of a place's content is touched. A city's and a metro
-- area's facts are tracks of their own and are left as they are.

-- Every stamp of a draft: one that says a number above 1, whenever it was made,
-- and one that says 1 from before this ask was first asked with ("asked inside
-- the research, three a side"). A stamp of 1 made since is the new ask's own.
update public.content_stamps
   set version = 0
 where level = 'community'
   and track = 'facts'
   and (version > 1 or made_at < '2026-12-27T06:45:00Z');
