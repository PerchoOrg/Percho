-- ─── agent_signups ───────────────────────────────────────────────────
--
-- Owner 2026-12-29, on the Agents page's demo (`/demos/agents-landing-v1`):
-- 「做」. An agent who is not ready for the app, or has an Android phone,
-- leaves an email address at percho.co.
--
-- One row per address and thing asked for.
--   wants    updates: news for agents · android: word when the Android app is out
--   place    the neighborhood or city they would like a tour of, if they said
--   source   the `?s=` of the link that brought them, as on `site_views`
--
-- Nothing is sent from here: the list is read and exported at
-- /admin/people/signups.
--
-- RLS: enabled, NO policies — only the service role behind
-- /api/site/agent-signup and /admin reads or writes these rows.
-- ─────────────────────────────────────────────────────────────────────

create table public.agent_signups (
  id          uuid primary key default gen_random_uuid(),
  email       text not null check (char_length(email) between 3 and 254 and email = lower(email)),
  wants       text not null check (wants in ('updates', 'android')),
  place       text check (char_length(place) between 1 and 160),
  source      text check (source ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  created_at  timestamptz not null default now(),
  unique (email, wants)
);

create index agent_signups_created_idx on public.agent_signups (created_at desc);

alter table public.agent_signups enable row level security;
