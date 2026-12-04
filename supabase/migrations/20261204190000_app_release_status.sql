-- ─── app_release_status (phase671) ────────────────────────────────────
--
-- Owner 2026-12-04, asked whether the dev build and the store build + OTA
-- are the same, chose 「做2」: a Dashboard line saying what main has that
-- the store app does not.
--
-- One row per live runtime (a store build's native fingerprint), written by
-- `scripts/admin/ota-status.ts` on the Mac every fifteen minutes:
--   build_label     the store build the newest OTA was published for ("25")
--   update_group    that OTA; update_message / published_at as EAS has them
--   base_commit     the source it was published from: the `ota/<group>` tag's
--                   commit when the publisher tagged it, else the commit EAS
--                   recorded
--   exact           true when tagged — a narrow OTA records only its base,
--                   so without a tag the gap may list changes it carried
--   main_commit     origin/main when checked
--   files_behind    app files that differ between the two
--   behind          [{ sha, subject, at }] main's commits since the base that
--                   touch those files, newest first
--
-- RLS: enabled, NO policies — the Mac writes with the service role and the
-- admin Dashboard reads with it.
-- ─────────────────────────────────────────────────────────────────────

create table public.app_release_status (
  runtime         text primary key,
  build_label     text,
  update_group    uuid not null,
  update_message  text,
  published_at    timestamptz not null,
  base_commit     text not null,
  exact           boolean not null,
  main_commit     text not null,
  files_behind    integer not null,
  behind          jsonb not null default '[]'::jsonb,
  checked_at      timestamptz not null default now()
);

alter table public.app_release_status enable row level security;
