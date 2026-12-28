-- Two wordings of a community's research are one version (phase1416).
--
-- Owner 2026-12-28, of the research numbered 7 and 8 until phase1390 began
-- every track again at 1: 「如果片子里的地方基本没啥变化 你从系统里应该不区分旧版和
-- 新版 都是v1」. On eight communities the later wording gave back 57% of the
-- places on file and the earlier one, asked a second time, 53%: the same
-- research. Version 1 takes in both (`apps/web/lib/ai/research-versions.ts`).
-- What was asked by 1 to 6 stays on 0: those let chains into a film.
--
-- Records only: nothing of a place's content is touched, and `was` is kept.

update public.content_stamps
   set version = 1
 where level = 'community'
   and track = 'research'
   and was = 7
   and version = 0;
