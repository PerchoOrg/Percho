-- The places in each film that are the community's own (phase1593).
--
-- The score reads a neighbourhood's golf course, lake or trail off its film: a
-- place there named after the neighbourhood ("White Columns Golf Course").
-- The feed no longer sends the app every film's places, so it asks for these
-- names alone, without the shot lists they are in: 889 films, 7 MB.
--
-- ADDITIVE. A view; no table, column, policy or row is changed. `drop view`
-- reverses it. security_invoker, as the cuts' own view is.
create view public.community_own_places with (security_invoker = true) as
select c.id, c.community_id, c.cf_stream_uid, own.names
from public.community_cuts_in_use c
join public.communities m on m.id = c.community_id
join public.tour_assemblies a on a.id = c.id
cross join lateral (
  select array_agg(distinct shot.clip ->> 'poi_name') as names
  from jsonb_array_elements(a.ordered_clips) as shot(clip)
  where starts_with(shot.clip ->> 'poi_name', m.name)
    and shot.clip -> 'skipped' is distinct from 'true'::jsonb
) own
where own.names is not null;

-- The server reads it with the service role alone.
revoke all on public.community_own_places from anon, authenticated;
