-- Is the site up, and how fast (phase1051).
--
-- Owner 2026-12-16, after a day of stalls (statement timeouts, a database
-- restart, a feed that would not load): 「需要加一个关于availability和latency
-- 的monitoring 加在admin dashboard里」.
--
-- Every minute the database asks percho.co/api/health, which reads one row
-- and builds the phone's feed in-process and answers with how long each took.
-- The next minute's run files that answer. The check lives here, like
-- host_watch (20261203090000): the Vercel project's cron runs once a day, and
-- the Mac is not where buyers are. A minute with no row is a minute this job
-- did not run — the database itself was down — and the Dashboard counts it
-- as down.

create table public.site_checks (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default clock_timestamp(),
  request_id bigint,
  -- null until the answer is filed.
  ok         boolean,
  status     int,
  -- Asked → answered, as the database saw it; the wait for pg_net's worker is in it.
  total_ms   int,
  db_ms      int,
  feed_ms    int,
  error      text
);
create index site_checks_at_idx on public.site_checks (at desc);
alter table public.site_checks enable row level security;
-- No policies: the Dashboard reads through the service role.

create or replace function public.site_check() returns void
language plpgsql security definer set search_path = public, net, pg_temp as $$
begin
  -- `body` is the answer when it is the health route's JSON; a 404 page, a
  -- checkpoint page or no answer at all is null, and never cast.
  update public.site_checks c set
    status   = r.status_code,
    total_ms = greatest(0, (extract(epoch from (r.created - c.at)) * 1000)::int),
    ok       = coalesce(r.status_code = 200 and (r.body ->> 'ok') = 'true', false),
    db_ms    = case when r.body ->> 'dbMs' ~ '^[0-9]+$' then (r.body ->> 'dbMs')::int end,
    feed_ms  = case when r.body ->> 'feedMs' ~ '^[0-9]+$' then (r.body ->> 'feedMs')::int end,
    error    = case
                 when r.timed_out then 'timed out'
                 when r.error_msg is not null then left(r.error_msg, 200)
                 when r.body is not null then left(r.body ->> 'error', 200)
                 else 'not the health answer'
               end
  from (
    select id, status_code, timed_out, error_msg, created,
      case when content is json object then content::jsonb end as body
    from net._http_response
  ) r
  where c.ok is null and r.id = c.request_id;

  update public.site_checks set ok = false, error = 'no answer'
  where ok is null and at < now() - interval '3 minutes';

  insert into public.site_checks (request_id)
  values (net.http_get('https://www.percho.co/api/health', timeout_milliseconds := 45000));

  delete from public.site_checks where at < now() - interval '30 days';
end $$;
revoke all on function public.site_check() from public, anon, authenticated;

-- The checks in buckets of `p_minutes`, for the last `p_hours`. `expected` is
-- the minutes of the bucket inside the checked stretch, so a minute the job
-- missed counts against it.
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
    greatest(0, round(extract(epoch from (least(b.bucket + s, hi) - greatest(b.bucket, lo))) / 60))::int,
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
revoke all on function public.site_check_buckets(int, int) from public, anon, authenticated;
grant execute on function public.site_check_buckets(int, int) to service_role;

select cron.schedule('site-check', '* * * * *', 'select public.site_check()');
