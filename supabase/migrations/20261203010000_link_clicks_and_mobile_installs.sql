-- ─── link_clicks + mobile_installs (phase586) ────────────────────────
--
-- Owner 2026-12-02: 「这两天开始小范围推广 需要track用户的行为 形成feedback
-- loop」. Two things the launch could not answer from `mobile_events`
-- alone: which handed-out link people came through, and which installs
-- are new.
--
-- link_clicks      one row per visit to `percho.co/app` (the address on
--                  every flyer and message), with the `?s=<source>` it
--                  carried — one source per agent or channel. Written by
--                  the route before it redirects to the App Store. Link
--                  previews and crawlers are left out by the route. No
--                  IP, no user agent, no visitor id: a count per source
--                  is all it is for.
-- mobile_installs  a view over `mobile_events`: each install's first and
--                  last event. "New today" needs the first event EVER,
--                  which a windowed read of the table cannot give.
--
-- RLS: `link_clicks` enabled with NO policies, as `mobile_events` and
-- `search_log` — only the service role writes and reads. The view is
-- `security_invoker`, so `mobile_events`' RLS applies to whoever reads
-- it; the default grants to anon/authenticated are revoked as well.
-- ─────────────────────────────────────────────────────────────────────

create table public.link_clicks (
  id          bigint generated always as identity primary key,
  source      text check (source ~ '^[a-z0-9][a-z0-9-]{0,39}$'),  -- null: a bare /app
  created_at  timestamptz not null default now()
);

create index link_clicks_created_idx on public.link_clicks (created_at desc);

alter table public.link_clicks enable row level security;

create view public.mobile_installs
with (security_invoker = true) as
select
  install_id,
  min(at)                         as first_at,
  max(at)                         as last_at,
  count(*)                        as events,
  bool_or(user_id is not null)    as signed_in
from public.mobile_events
group by install_id;

revoke all on public.mobile_installs from anon, authenticated;
