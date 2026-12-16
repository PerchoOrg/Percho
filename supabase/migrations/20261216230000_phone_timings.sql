-- What people wait for, as their phones timed it (phase1054).
--
-- Owner 2026-12-16: 「要检测端到端 用户体验的延迟」. The app files `timing`
-- usage events into mobile_events (`apps/mobile/lib/usage/timing.ts`): every
-- API request from asked to received, a cold start to the first card, a card
-- coming to the front to its film's first frame. This is the Dashboard's
-- reading of them; `status` 0 is a request that got no answer.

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
revoke all on function public.phone_timings(int) from public, anon, authenticated;
grant execute on function public.phone_timings(int) to service_role;

create index if not exists mobile_events_timing_at_idx
  on public.mobile_events (at desc) where type = 'timing';
