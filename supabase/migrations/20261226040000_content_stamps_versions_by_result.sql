-- The stamps renumbered to what a version now is (phase1315).
--
-- Owner 2026-12-26, of five rows in the research's history that only changed
-- how the facts were asked inside its prompt: 「这些都是关于facts的 不是关于
-- research本身 对research来讲是同一个版本？」, and of the facts' two tracks:
-- 「facts怎么问 和白话改写本质一回事 应该合并一起 然后track版本」.
--
-- A version is a change that makes the part come out otherwise
-- (`apps/web/lib/content/versions.ts`). A wording that asks the same of the
-- part is kept under the version it belongs to and is no number of its own;
-- how a level's facts are asked for and worded is one track. The rows already
-- written say the old numbers and the old track names; this puts them right.
--
-- The rows worked out from history (`basis` 'read' and 'date') are written
-- again whole by `scripts/admin/backfill-content-stamps.ts --apply` straight
-- after this; what matters here is the rows the steps wrote (`basis` 'step').
-- Records only: nothing of a place's content is touched.

-- A community's research: wordings 8 to 12 ask the same of the film's places as 7.
update public.content_stamps set version = 7 where track = 'research' and version > 7;

-- The sentence under a place around: one version, twice reworded.
update public.content_stamps set version = 1 where track = 'around.notes' and version > 1;

-- The curator: its fourth wording reads as the third (`CURATOR_READS_FROM`).
update public.content_stamps set version = 3 where track = 'curate' and version > 3;

-- A city's own figures: 2 was 1 asked in two calls; what was 3 is the second version.
update public.content_stamps
   set version = case when version >= 3 then 2 else 1 end
 where track = 'city.profile' and version >= 2;

-- Facts: one track a level. The ask's stamp is the record of the making; the
-- wording that followed it was the same making.
delete from public.content_stamps
 where track in ('facts.words', 'city.facts.words', 'area.facts.words');

-- A community's: asked for alone (3) is version 4 of the one track; asked
-- inside a research by the list (2) is 3, the first way 1.
update public.content_stamps
   set track = 'facts',
       version = case when version >= 3 then 4 when version = 2 then 3 else 1 end
 where track = 'facts.ask';

update public.content_stamps set track = 'city.facts' where track = 'city.facts.ask';
update public.content_stamps set track = 'area.facts' where track = 'area.facts.ask';
