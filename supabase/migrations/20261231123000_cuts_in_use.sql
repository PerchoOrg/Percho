-- The cut each film plays, and no other (phase1590).
--
-- Every phone's feed read every ready cut there is to find the newest of each
-- community: 3,187 rows on 2026-12-31 for 889 films, a page of a thousand
-- after another, and 392 cuts of 88 cities with their whole shot lists. A
-- replaced cut stays `ready` until it is pruned, so a batch of retellings made
-- the feed slower though no film was added.
--
-- ADDITIVE. Two views; no table, column, policy or row is changed. `drop view`
-- reverses each.
--
-- security_invoker: a view runs as its owner by default and would hand the
-- cuts to anyone. Run as the caller, the tables' own policies hold.

-- Percho's own film of a community: its newest ready cut. Every ready cut of
-- an agent's Spotlight besides: which of those plays is the Spotlight's own
-- pointer (`playingCuts`), not its date.
create view public.community_cuts_in_use with (security_invoker = true) as
select id, community_id, cf_stream_uid, body_stream_uid, created_at, agent_film_id, portrait
from (
  select distinct on (community_id)
    id, community_id, cf_stream_uid, body_stream_uid, created_at, agent_film_id, portrait
  from public.tour_assemblies
  where status = 'ready'
    and agent_film_id is null
    and community_id is not null
    and cf_stream_uid is not null
  order by community_id, created_at desc, id
) own
union all
select id, community_id, cf_stream_uid, body_stream_uid, created_at, agent_film_id, portrait
from public.tour_assemblies
where status = 'ready'
  and agent_film_id is not null
  and community_id is not null
  and cf_stream_uid is not null;

-- A city's film: its newest ready cut. The shot lists are joined to the cuts
-- already chosen, so the replaced ones' are never unpacked.
create view public.city_cuts_in_use with (security_invoker = true) as
select
  a.city_id,
  c.geo_unit_id,
  a.cf_stream_uid,
  a.body_stream_uid,
  a.ordered_clips,
  a.narration -> 'cues' as cues
from (
  select distinct on (city_id) id
  from public.city_tour_assemblies
  where status = 'ready'
    and cf_stream_uid is not null
  order by city_id, created_at desc, id
) newest
join public.city_tour_assemblies a on a.id = newest.id
join public.cities c on c.id = a.city_id;

-- The server reads them with the service role alone.
revoke all on public.community_cuts_in_use from anon, authenticated;
revoke all on public.city_cuts_in_use from anon, authenticated;
