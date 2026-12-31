-- phase1614: one spelling for a city, and no stray spaces in a name.
--
-- 25 communities made from FMLS sales on 2026-12-24 carry the feed's own
-- "Mcdonough" beside 300 that say McDonough, so Search's Where offered the
-- city twice. New rows have been spelled as most rows spell it since
-- (`lib/basic-cards/missing-rows.ts`). 24 names from an older import end in a
-- space or hold two. The basic cards copy both. Slugs stay as they are.
update public.communities set city = 'McDonough' where city = 'Mcdonough';
update public.communities
   set name = regexp_replace(btrim(name), '\s+', ' ', 'g')
 where name <> regexp_replace(btrim(name), '\s+', ' ', 'g');

update public.basic_card_places set city = 'McDonough' where city = 'Mcdonough';
update public.basic_card_places
   set name = regexp_replace(btrim(name), '\s+', ' ', 'g')
 where name <> regexp_replace(btrim(name), '\s+', ' ', 'g');
