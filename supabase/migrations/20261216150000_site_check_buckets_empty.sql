-- Before the first check has answered, nothing was due (phase1051.1).
--
-- `least` / `greatest` skip nulls, so with no answered check every bucket of
-- the stretch read as 15 checks due and none up: a day of red and 0.00% on a
-- Dashboard that had not been checked at all yet.

create or replace function public.site_check_buckets(p_hours int, p_minutes int)
returns table (
  bucket timestamptz, expected int, up int,
  feed_p50 int, feed_p95 int, db_p50 int, db_p95 int, total_p50 int, total_p95 int
)
language sql stable security definer set search_path = public, pg_temp as $$
  with step as (select make_interval(mins => p_minutes) as s),
  bounds as (
    select min(at) as lo, max(at) filter (where ok is not null) as hi from public.site_checks
  ),
  buckets as (
    select g as bucket from step, generate_series(
      date_bin(s, now() - make_interval(hours => p_hours), timestamptz '2026-01-01'),
      now(), s) g
  )
  select b.bucket,
    case when lo is null or hi is null then 0 else
      greatest(0, round(extract(epoch from (least(b.bucket + s, hi) - greatest(b.bucket, lo))) / 60))::int end,
    (count(c.id) filter (where c.ok))::int,
    (percentile_cont(0.5)  within group (order by c.feed_ms))::int,
    (percentile_cont(0.95) within group (order by c.feed_ms))::int,
    (percentile_cont(0.5)  within group (order by c.db_ms))::int,
    (percentile_cont(0.95) within group (order by c.db_ms))::int,
    (percentile_cont(0.5)  within group (order by c.total_ms))::int,
    (percentile_cont(0.95) within group (order by c.total_ms))::int
  from buckets b cross join step cross join bounds
  left join public.site_checks c
    on c.at >= b.bucket and c.at < b.bucket + s and c.ok is not null
  group by b.bucket, s, lo, hi
  order by b.bucket
$$;
