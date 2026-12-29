-- Reviews of a metro area, and "Something wrong on this page?" from its page
-- (phase1467).
--
-- Owner 2026-12-29, on what a city's page has and an area's lacks: 「都做」.
-- Both follow what was done for a city (`20261122230000_city_reviews.sql`,
-- `20261204170000_app_feedback.sql`): the same tables, one more place a row
-- may be about. No new table, so no new policies.
--
-- ─── community_reviews ───────────────────────────────────────────────
--
-- A review of an area is the same thing as a community's or a city's — a
-- signed-in person's rating, four scores and a paragraph, held as `pending`
-- until someone reads it (`community_reviews_hold`) — so it is a row of the
-- same table: one moderation queue, one write path that can approve.
--
-- A row is about exactly one place. `metro_area_id` joins `community_id` and
-- `city_id`, and the check that kept a row from naming both or neither now
-- counts three. Every existing row names one of the first two and no area, so
-- it already passes.
--
-- RLS stays enabled and its policies are untouched: they are about WHO (a
-- user's own row; `approved` for everyone) and say nothing of the place, so
-- they cover an area's rows as they stand. Only the column grants need the
-- new column — anon may read it, a signed-in person may set it on insert, and
-- nobody may change it afterwards (there is no update grant on any place
-- column).

alter table public.community_reviews
  add column metro_area_id uuid references public.metro_areas(id) on delete cascade,
  drop constraint community_reviews_one_place,
  add constraint community_reviews_one_place
    check (num_nonnulls(community_id, city_id, metro_area_id) = 1);

-- One review per person per area. The table's own unique (community_id,
-- user_id) does not reach these rows: their community_id is null.
create unique index community_reviews_metro_area_user_idx
  on public.community_reviews (metro_area_id, user_id)
  where metro_area_id is not null;

create index community_reviews_metro_area_status_idx
  on public.community_reviews (metro_area_id, status, created_at desc)
  where metro_area_id is not null;

grant select (metro_area_id) on public.community_reviews to anon;
grant insert (metro_area_id) on public.community_reviews to authenticated;

-- ─── app_feedback ────────────────────────────────────────────────────
--
-- `metro_area_id` is the area whose page a "Something wrong on this page?"
-- came from, and `area` the screen it is sent from. RLS: still enabled with
-- no policies — only the service role behind /api/mobile/feedback and /admin
-- reads or writes these rows.

alter table public.app_feedback
  add column metro_area_id uuid references public.metro_areas(id) on delete set null;

alter table public.app_feedback drop constraint app_feedback_screen_check;
alter table public.app_feedback
  add constraint app_feedback_screen_check
  check (screen in ('you', 'community', 'city', 'area', 'site', 'messages'));

-- The email names the area too. The function is as
-- `20261204170000_app_feedback.sql` wrote it, with the area joined and named
-- where a message came from an area's page.

create or replace function public.app_feedback_notify()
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
    select a.*, c.name as community_name, c.city as community_city, t.name as city_name,
           m.name as area_name
      from public.app_feedback a
      left join public.communities c on c.id = a.community_id
      left join public.cities t on t.id = a.city_id
      left join public.metro_areas m on m.id = a.metro_area_id
     where a.emailed_at is null
       and a.created_at < now() - interval '1 minute'
     order by a.created_at
     limit budget
  loop
    place := coalesce(
      f.community_name || coalesce(', ' || f.community_city, ''),
      f.city_name || ' (city page)',
      f.area_name || ' (metro area page)');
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

-- `create or replace` keeps the function's privileges; said again so that the
-- file reads whole: it sends email, so only the scheduler runs it.
revoke all on function public.app_feedback_notify() from public, anon, authenticated;
