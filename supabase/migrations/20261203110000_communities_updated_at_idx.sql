-- The admin's Community tab lists the 500 most recently touched communities
-- (`order by updated_at desc limit 500`). With no index on that column the
-- database read all 22,734 rows — 97 MB — to find them: 1.8 s on a quiet
-- night, and past the 8 s statement timeout when it was busy, which the tab
-- showed as a 500 (seen twice on 2026-12-03, once after the count was already
-- made an estimate). With the index the same query takes 3 ms.

create index communities_updated_at_idx on public.communities (updated_at desc);
