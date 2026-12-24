-- Pushes to Android phones. `push_devices` took iPhones alone
-- (20261211120000_push_devices.sql: `check (platform in ('ios'))`); an Android
-- phone registers its native FCM registration token the same way, through
-- `/api/mobile/push-device`, and Percho sends to Google itself
-- (`apps/web/lib/push/fcm.ts`), as it sends to Apple for an iPhone.
--
-- A check cannot be altered, so the one on `platform` is replaced by a wider
-- one under the name Postgres gave it. Every row there is says 'ios' and still
-- passes: nothing is rewritten, no column changes, RLS stays on with no
-- policies.
--
-- An Android row's `environment` is 'production': FCM has one host and no
-- sandbox. The route's zod schema is what holds a row to that.
alter table public.push_devices
  drop constraint push_devices_platform_check,
  add constraint push_devices_platform_check check (platform in ('ios', 'android'));
