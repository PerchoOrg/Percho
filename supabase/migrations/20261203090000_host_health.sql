-- The Mac mini's health, where the deployed admin can read it (phase605).
--
-- Every film is cut on one Mac mini by launchd agents (fourteen of them on
-- 2026-12-03). The admin's worker page read their state with `launchctl` and
-- `ps`, which exist on the Mac and nowhere else — on percho.co the page said
-- "Not the worker host" where the machine should have been. Owner 2026-12-03:
-- "rename it to mac mini, all service health metrics are needed", and yes to
-- an email when the Mac goes quiet or a service is down.
--
-- `scripts/admin/mac-report.ts` runs on the Mac twice a minute and writes:
--   host_status    one row per machine — the latest full reading
--   host_samples   one small row per report — the history (kept eight days)
-- and reads:
--   host_commands  a restart asked for from the page, run by the Mac itself.
--                  The Mac polls; nothing reaches in from outside.
-- `host_watch()` runs in the database every five minutes (pg_cron), because
-- the one thing a Mac cannot report is that it is off:
--   host_alerts    what is wrong now and what was — one row per problem,
--                  one email when it opens and one when it clears.
--
-- All four are service-role only: RLS on, no policies. The page reads them
-- behind requireAdmin(); the Mac writes with the service key it already has.

create table public.host_status (
  host         text primary key,
  reported_at  timestamptz not null default now(),
  payload      jsonb not null
);
alter table public.host_status enable row level security;

create table public.host_samples (
  id             bigint generated always as identity primary key,
  host           text not null,
  at             timestamptz not null default now(),
  load_per_core  real not null,
  mem_pct        real not null,
  disk_pct       real,
  agents_up      integer not null,
  agents_total   integer not null
);
create index host_samples_host_at_idx on public.host_samples (host, at desc);
alter table public.host_samples enable row level security;

create table public.host_commands (
  id            bigint generated always as identity primary key,
  host          text not null,
  action        text not null check (action in ('restart')),
  -- An agent id (`render-worker-3`), never a label or a path. The Mac checks
  -- it against its own LaunchAgents before it runs anything.
  target        text not null check (target ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  requested_by  uuid references auth.users(id) on delete set null,
  requested_at  timestamptz not null default now(),
  done_at       timestamptz,
  ok            boolean,
  message       text
);
create index host_commands_waiting_idx on public.host_commands (host, id) where done_at is null;
alter table public.host_commands enable row level security;

create table public.host_alerts (
  id               bigint generated always as identity primary key,
  host             text not null,
  key              text not null,
  title            text not null,
  detail           text not null default '',
  opened_at        timestamptz not null default now(),
  closed_at        timestamptz,
  opened_email_at  timestamptz,
  closed_email_at  timestamptz
);
-- One open alert per problem.
create unique index host_alerts_open_idx on public.host_alerts (host, key) where closed_at is null;
create index host_alerts_opened_idx on public.host_alerts (opened_at desc);
alter table public.host_alerts enable row level security;

-- ─── the watcher ─────────────────────────────────────────────────────
--
-- What is wrong, per machine: if it has not reported for five minutes, that
-- and nothing else (its last reading is no longer news); otherwise the
-- problems its last report carried, once each has lasted two minutes — a
-- worker being restarted is down for a few seconds and is not an incident.
--
-- The email goes through Resend with pg_net. Its key, sender and recipient
-- are read from Vault at run time (`resend_api_key`, `host_alert_from`,
-- `host_alert_to`, set by `scripts/admin/set-host-alert-secrets.ts`), so no
-- secret is in this file; with any of them missing the alerts are still kept
-- and no email is sent. At most six emails an hour, whatever happens.

create extension if not exists pg_cron;

create function public.host_watch()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  api_key  text;
  mail_from text;
  mail_to  text;
  opened   text;
  closed   text;
  subject  text;
  n_open   integer;
  n_closed integer;
  recent   integer;
begin
  drop table if exists pg_temp.wanted;
  create temporary table wanted on commit drop as
    select s.host,
           'offline'::text as key,
           'Mac mini has not reported for '
             || greatest(1, floor(extract(epoch from now() - s.reported_at) / 60))::int || ' min' as title,
           'It reports twice a minute. It is off, asleep, offline, or its reporter is down. Nothing renders until it is back.'::text as detail
      from public.host_status s
     where s.reported_at < now() - interval '5 minutes'
    union all
    select s.host, p ->> 'key', p ->> 'title', coalesce(p ->> 'detail', '')
      from public.host_status s
      cross join lateral jsonb_array_elements(coalesce(s.payload -> 'problems', '[]'::jsonb)) p
     where s.reported_at >= now() - interval '5 minutes'
       and (p ->> 'since')::timestamptz < now() - interval '2 minutes';

  insert into public.host_alerts (host, key, title, detail)
    select w.host, w.key, w.title, w.detail
      from wanted w
     where not exists (
       select 1 from public.host_alerts a
        where a.host = w.host and a.key = w.key and a.closed_at is null);

  update public.host_alerts a
     set closed_at = now()
   where a.closed_at is null
     and not exists (select 1 from wanted w where w.host = a.host and w.key = a.key);

  select count(*), string_agg('- ' || a.title || E'\n  ' || a.detail, E'\n' order by a.opened_at)
    into n_open, opened
    from public.host_alerts a
   where a.closed_at is null and a.opened_email_at is null;

  -- A problem that opened and cleared between two emails is not written about.
  select count(*), string_agg('- ' || a.title, E'\n' order by a.closed_at)
    into n_closed, closed
    from public.host_alerts a
   where a.closed_at is not null and a.closed_email_at is null and a.opened_email_at is not null;

  if n_open = 0 and n_closed = 0 then
    return;
  end if;

  select count(*) into recent
    from public.host_alerts a
   where greatest(a.opened_email_at, a.closed_email_at) > now() - interval '1 hour';
  if recent >= 6 then
    return;
  end if;

  select decrypted_secret into api_key   from vault.decrypted_secrets where name = 'resend_api_key';
  select decrypted_secret into mail_from from vault.decrypted_secrets where name = 'host_alert_from';
  select decrypted_secret into mail_to   from vault.decrypted_secrets where name = 'host_alert_to';
  if api_key is null or mail_from is null or mail_to is null then
    return;
  end if;

  subject := case
    when n_open = 1 then 'Percho: '
      || (select a.title from public.host_alerts a where a.closed_at is null and a.opened_email_at is null limit 1)
    when n_open > 1 then 'Percho Mac mini: ' || n_open || ' problems'
    else 'Percho Mac mini: back to normal'
  end;

  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || api_key,
      'Content-Type', 'application/json'),
    body := jsonb_build_object(
      'from', mail_from,
      'to', jsonb_build_array(mail_to),
      'subject', subject,
      'text',
        coalesce(E'Wrong now:\n' || opened || E'\n\n', '')
        || coalesce(E'Cleared:\n' || closed || E'\n\n', '')
        || 'https://www.percho.co/admin/pipeline/worker-health'));

  update public.host_alerts set opened_email_at = now()
   where closed_at is null and opened_email_at is null;
  update public.host_alerts set closed_email_at = now()
   where closed_at is not null and closed_email_at is null and opened_email_at is not null;
end;
$$;

-- Functions in `public` are callable through the API by default. This one
-- sends email; only the scheduler runs it.
revoke all on function public.host_watch() from public, anon, authenticated;

-- The three Vault entries the watcher reads, set from the Mac with the service
-- role (`scripts/admin/set-host-alert-secrets.ts`). Vault itself is not
-- reachable through the API, so this is the one door, and it opens for three
-- names only.
create function public.host_alert_secret_set(secret_name text, secret_value text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing uuid;
begin
  if secret_name not in ('resend_api_key', 'host_alert_from', 'host_alert_to') then
    raise exception 'unknown secret name';
  end if;
  select id into existing from vault.secrets where name = secret_name;
  if existing is null then
    perform vault.create_secret(secret_value, secret_name);
  else
    perform vault.update_secret(existing, secret_value);
  end if;
end;
$$;

revoke all on function public.host_alert_secret_set(text, text) from public, anon, authenticated;
grant execute on function public.host_alert_secret_set(text, text) to service_role;

select cron.schedule('host-watch', '*/5 * * * *', 'select public.host_watch()');
