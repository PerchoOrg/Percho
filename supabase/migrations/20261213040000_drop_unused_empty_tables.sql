-- phase1026: five tables nothing reads or writes, all empty in production
-- (counted 2026-12-13): the July agent waitlist, the v1 `photos` table that
-- `listing_photos` replaced, and three tables the POI and school pipelines
-- created for plans that were never built (drive-time cache, review training
-- log, GreatSchools reviews). No code, script, function or policy outside
-- each table's own migration names any of them.
--
-- Owner 2026-12-13, on the review's list: 「可 先查清楚」. Checked first; the
-- guard below checks again at apply time and stops if a row has appeared.
-- No CASCADE: an object this file does not know about should fail the drop.

do $$
declare
  t text;
  n bigint;
begin
  foreach t in array array[
    'agent_waitlist_signups', 'photos', 'k12_school_reviews', 'poi_traffic', 'review_events'
  ] loop
    execute format('select count(*) from public.%I', t) into n;
    if n > 0 then
      raise exception 'public.% holds % row(s) — not dropped', t, n;
    end if;
  end loop;
end $$;

drop table public.agent_waitlist_signups;
drop table public.photos;
drop table public.k12_school_reviews;
drop table public.poi_traffic;
drop table public.review_events;
