-- A phone that reinstalls the app is still one phone (phase1079; owner
-- 2026-12-20: 「我需要重装后还能认出是同一台手机」).
--
-- `install_id` lives in the app's own storage, so deleting the app deletes
-- it and a reinstall is counted as a new person — the owner's test iPhone
-- read as four active people on Dec 20. It stays what it is: the key the
-- ingest route dedupes on with `seq`, which restarts at 1 on a reinstall.
--
-- device_id  the id the app keeps in the iOS keychain, which outlives the
--            app. Sent from the first store build after 1.2.0 that carries
--            `expo-secure-store` (branch `phase1079/device-id-app`); seeded
--            there with the install's own id, so a phone already counted
--            keeps its history. Null from every older build.
-- person_id  who an event counts as: the device where there is one, else
--            the install. Generated, as `card_id` (20260915100000): the
--            route cannot forget it and the readers alias it.
--
-- `mobile_installs` becomes one row per person under its old column name:
-- the Dashboard's new-install and retention counts read it, and a reinstall
-- is not a new install.
--
-- RLS: enabled with no policies on `mobile_events` (service role only);
-- adding columns changes nothing there.

alter table public.mobile_events
  add column if not exists device_id uuid,
  add column if not exists person_id uuid not null
    generated always as (coalesce(device_id, install_id)) stored;

create index if not exists mobile_events_person_idx
  on public.mobile_events (person_id, at desc);

create or replace view public.mobile_installs
with (security_invoker = true) as
select
  person_id                       as install_id,
  min(at)                         as first_at,
  max(at)                         as last_at,
  count(*)                        as events,
  bool_or(user_id is not null)    as signed_in
from public.mobile_events
group by person_id;

revoke all on public.mobile_installs from anon, authenticated;
