-- The simulators on our own Mac are not people (phase1606; owner 2026-12-31:
-- 「把simulator做的测试不要算进去」).
--
-- Every walk of the app in a simulator talks to production and files events,
-- nobody signed in: 35 of the 75 "new installs" the Dashboard showed that day.
--
-- What gives one away: the app put in a simulator has its updates turned off
-- (`EXUpdatesEnabled` false in Expo.plist, or the store's update would replace
-- the bundle under test), and expo-updates then says the runtime is ''. A
-- store build, TestFlight and a dev client all have updates on and name one.
--
-- simulator_installs  one row per simulator, by the name `mobile_installs`
--                     gives a person. `lib/usage/people-read.ts` leaves them
--                     out with the team.
-- phone_timings       as in 20261216230000, without them: a quarter of the
--                     last day's waits were a simulator's, on the Mac's own
--                     network.
--
-- RLS: as `mobile_installs` — security_invoker, so `mobile_events`' own
-- (enabled, no policies) holds for whoever reads it, and no grants to
-- anon/authenticated.

create view public.simulator_installs
with (security_invoker = true) as
select distinct person_id as install_id
from public.mobile_events
where type = 'app_open' and payload ->> 'runtime' = '';

revoke all on public.simulator_installs from anon, authenticated;

create or replace function public.phone_timings(p_hours int)
returns table (
  what text, route text, phones int, waits int, failed int, p50 int, p95 int, slowest int
)
language sql stable security definer set search_path = public, pg_temp as $$
  with t as (
    select install_id,
      payload ->> 'what' as what,
      coalesce(payload ->> 'route', '') as route,
      (payload ->> 'ms')::numeric as ms,
      (payload ->> 'status')::int as status
    from public.mobile_events
    where type = 'timing' and at >= now() - make_interval(hours => p_hours)
      and jsonb_typeof(payload -> 'ms') = 'number'
      and (payload -> 'status' is null or jsonb_typeof(payload -> 'status') = 'number')
      and person_id not in (select s.install_id from public.simulator_installs s)
  )
  select t.what, t.route, count(distinct t.install_id)::int, count(*)::int,
    (count(*) filter (where t.status = 0 or t.status >= 500))::int,
    (percentile_cont(0.5)  within group (order by t.ms))::int,
    (percentile_cont(0.95) within group (order by t.ms))::int,
    max(t.ms)::int
  from t
  group by t.what, t.route
  order by count(*) desc, t.route
$$;
