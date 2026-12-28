-- All research is version 1 (phase1420).
--
-- Owner 2026-12-28, of the 1,861 communities whose research read as "older":
-- 「如果片子里的地方基本没啥变化 你从系统里应该不区分旧版和新版 都是v1」, and of
-- a city's the same day: 「调研全部归成v1」. Until now a community's stood on 0
-- when it was asked by any wording before the last, and ten cities' when it was
-- made before the track's first.
--
-- Records only: nothing of a place's content is touched. The number each had is
-- kept (`was`): which films an old research made can still be asked.

update public.content_stamps
   set version = 1
 where track in ('research', 'city.research', 'area.research')
   and version = 0;
