-- How long the phone's real requests take (phase1053).
--
-- Owner 2026-12-16, on the Site health card (a check of one route a minute):
-- 「不止是health api 我要看实际请求的latency」. Every /api/mobile handler writes
-- one row here when it has answered (`lib/site-health/timed.ts`): the route as
-- its folder names it, never the URL — no id, no query, nothing of a person.
-- The time is the handler's on the server. Kept 14 days.

create table public.request_timings (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  route  text not null check (char_length(route) <= 120),
  method text not null check (char_length(method) <= 8),
  status int  not null,
  ms     int  not null check (ms >= 0)
);
create index request_timings_at_idx on public.request_timings (at desc);
alter table public.request_timings enable row level security;
-- No policies: written and read through the service role only.

-- Each route over the last `p_hours`, the most asked-for first.
create or replace function public.request_timing_routes(p_hours int)
returns table (route text, method text, requests int, failed int, p50 int, p95 int, slowest int)
language sql stable security definer set search_path = public, pg_temp as $$
  select t.route, t.method, count(*)::int,
    (count(*) filter (where t.status >= 500))::int,
    (percentile_cont(0.5)  within group (order by t.ms))::int,
    (percentile_cont(0.95) within group (order by t.ms))::int,
    max(t.ms)
  from public.request_timings t
  where t.at >= now() - make_interval(hours => p_hours)
  group by t.route, t.method
  order by count(*) desc, t.route
$$;

-- Every request together, in buckets of `p_minutes`; a bucket with none has nulls.
create or replace function public.request_timing_buckets(p_hours int, p_minutes int)
returns table (bucket timestamptz, requests int, failed int, p50 int, p95 int)
language sql stable security definer set search_path = public, pg_temp as $$
  with step as (select make_interval(mins => p_minutes) as s)
  select g,
    count(t.id)::int,
    (count(t.id) filter (where t.status >= 500))::int,
    (percentile_cont(0.5)  within group (order by t.ms))::int,
    (percentile_cont(0.95) within group (order by t.ms))::int
  from step cross join generate_series(
      date_bin(s, now() - make_interval(hours => p_hours), timestamptz '2026-01-01'), now(), s) g
  left join public.request_timings t on t.at >= g and t.at < g + s
  group by g
  order by g
$$;

revoke all on function public.request_timing_routes(int) from public, anon, authenticated;
revoke all on function public.request_timing_buckets(int, int) from public, anon, authenticated;
grant execute on function public.request_timing_routes(int) to service_role;
grant execute on function public.request_timing_buckets(int, int) to service_role;

select cron.schedule('request-timings-trim', '23 6 * * *',
  $$delete from public.request_timings where at < now() - interval '14 days'$$);
