-- ─── app_feedback (phase665) ──────────────────────────────────────────
--
-- Owner 2026-12-04, on `/demos/feedback-v1`: an in-app feedback form, a
-- "Something wrong on this page?" line at the foot of community and city
-- pages (「要做」), and each message both emailed to him and listed in
-- /admin (「邮件和后台」).
--
-- One row per message. Anyone may send, signed in or not — a sign-up wall
-- in front of a bug report loses the report.
--   kind          idea | problem | question
--   email         where a reply goes: the one typed, else the account's;
--                 null when the sender gave none
--   community_id / city_id  the page a "Something wrong on this page?"
--                 came from; both null from the You tab
--   screen        which entry it came from: you | community | city
--   app_version / app_build / os   what the phone was running
--   screenshot_paths  up to three, in the private `agent-uploads` bucket
--                 under `feedback/<id>/`; the PUTs follow the insert, so a
--                 path may name a file that never arrived
--   handled_at    set from /admin/feedback
--   emailed_at    set by `app_feedback_notify()` once the email is sent
--
-- RLS: enabled, NO policies — only the service role behind
-- /api/mobile/feedback and /admin reads or writes these rows.
-- ─────────────────────────────────────────────────────────────────────

create table public.app_feedback (
  id               uuid primary key default gen_random_uuid(),
  kind             text not null check (kind in ('idea', 'problem', 'question')),
  body             text not null check (char_length(body) between 1 and 4000),
  email            text check (email is null or char_length(email) <= 254),
  user_id          uuid references auth.users(id) on delete set null,
  install_id       uuid not null,
  community_id     uuid references public.communities(id) on delete set null,
  city_id          uuid references public.cities(id) on delete set null,
  screen           text not null check (screen in ('you', 'community', 'city')),
  app_version      text check (app_version is null or char_length(app_version) <= 40),
  app_build        text check (app_build is null or char_length(app_build) <= 40),
  os               text check (os is null or char_length(os) <= 40),
  screenshot_paths text[] not null default '{}',
  handled_at       timestamptz,
  emailed_at       timestamptz,
  created_at       timestamptz not null default now()
);

create index app_feedback_created_idx on public.app_feedback (created_at desc);
create index app_feedback_install_idx on public.app_feedback (install_id, created_at desc);

alter table public.app_feedback enable row level security;

-- ─── the email ───────────────────────────────────────────────────────
--
-- One email per message, to the address the Mac mini's alerts go to, with
-- Reply-To the sender — a reply from his inbox reaches them. Sent through
-- Resend with pg_net, with the key, sender and recipient the host watcher
-- already reads from Vault (`resend_api_key`, `host_alert_from`,
-- `host_alert_to`); with any missing nothing is sent and the rows wait.
--
-- A message waits one minute before it is written about, so the
-- screenshots its sender is still uploading are counted. At most twenty
-- emails an hour, whatever arrives; the rest wait for the next hour.

create function public.app_feedback_notify()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  api_key   text;
  mail_from text;
  mail_to   text;
  budget    integer;
  f         record;
  place     text;
  label     text;
begin
  select 20 - count(*) into budget
    from public.app_feedback
   where emailed_at > now() - interval '1 hour';
  if budget <= 0 then
    return;
  end if;

  select decrypted_secret into api_key   from vault.decrypted_secrets where name = 'resend_api_key';
  select decrypted_secret into mail_from from vault.decrypted_secrets where name = 'host_alert_from';
  select decrypted_secret into mail_to   from vault.decrypted_secrets where name = 'host_alert_to';
  if api_key is null or mail_from is null or mail_to is null then
    return;
  end if;

  for f in
    select a.*, c.name as community_name, c.city as community_city, t.name as city_name
      from public.app_feedback a
      left join public.communities c on c.id = a.community_id
      left join public.cities t on t.id = a.city_id
     where a.emailed_at is null
       and a.created_at < now() - interval '1 minute'
     order by a.created_at
     limit budget
  loop
    place := coalesce(
      f.community_name || coalesce(', ' || f.community_city, ''),
      f.city_name || ' (city page)');
    label := initcap(f.kind) || coalesce(' · ' || place, '');

    perform net.http_post(
      url := 'https://api.resend.com/emails',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || api_key,
        'Content-Type', 'application/json'),
      body := jsonb_strip_nulls(jsonb_build_object(
        'from', mail_from,
        'to', jsonb_build_array(mail_to),
        'reply_to', f.email,
        'subject', '[Percho feedback] ' || label || ': ' || left(regexp_replace(f.body, '\s+', ' ', 'g'), 60),
        'text',
          f.body || E'\n\n'
          || '— ' || coalesce(f.email, 'no email given')
          || case when f.user_id is null then ' · not signed in' else ' · signed in' end || E'\n'
          || 'From: ' || f.screen || coalesce(' · ' || place, '') || E'\n'
          || 'Percho ' || coalesce(f.app_version, '?') || coalesce(' (' || f.app_build || ')', '')
          || coalesce(' · ' || f.os, '') || E'\n'
          || case when cardinality(f.screenshot_paths) > 0
               then cardinality(f.screenshot_paths) || ' screenshot(s) on the admin page' || E'\n'
               else '' end
          || E'\nhttps://www.percho.co/admin/feedback'
          || case when f.email is null then E'\n\nNo email was given, so this one cannot be answered.' else '' end)));

    update public.app_feedback set emailed_at = now() where id = f.id;
  end loop;
end;
$$;

-- Callable through the API by default; it sends email, so only the
-- scheduler runs it.
revoke all on function public.app_feedback_notify() from public, anon, authenticated;

select cron.schedule('app-feedback-notify', '* * * * *', 'select public.app_feedback_notify()');
