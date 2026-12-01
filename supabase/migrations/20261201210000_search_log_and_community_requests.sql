-- ─── search_log + community_requests (phase507) ──────────────────────
--
-- Owner 2026-12-01: 「帮我看看log里有没有人搜索community 名字」 — and
-- nothing could answer it: GET /api/mobile/search wrote no log line, the
-- app queued no search event, and Vercel keeps about an hour of runtime
-- logs. Then: when a search comes back empty, offer "Request this
-- community" and "Make a Spotlight", for every user alike.
--
-- search_log        one row per answered search, written by the search
--                   route itself — so every app version is counted, not
--                   only builds that receive an OTA. The app searches as
--                   the buyer types (350 ms debounce), so one search is a
--                   few rows of growing prefixes; collapse at read time.
-- community_requests one row per (install, query) — a second tap on the
--                   same words is the same request.
--
-- `q` is the query AFTER `lib/zod/mobile-search.ts` folds it (lower-case,
-- [a-z0-9 -], 2–40 chars); the check repeats that bound in the database.
--
-- RLS: enabled, NO policies — the same posture as `mobile_events`: only
-- the service role behind the validated routes writes, and nothing reads
-- from a client.
-- ─────────────────────────────────────────────────────────────────────

create table public.search_log (
  id           bigint generated always as identity primary key,
  q            text not null check (char_length(q) between 2 and 40),
  cities       integer not null default 0,
  communities  integer not null default 0,
  listings     integer not null default 0,
  schools      integer not null default 0,
  created_at   timestamptz not null default now()
);

create index search_log_created_idx on public.search_log (created_at desc);

alter table public.search_log enable row level security;

create table public.community_requests (
  id           bigint generated always as identity primary key,
  q            text not null check (char_length(q) between 2 and 40),
  install_id   uuid not null,
  user_id      uuid,                         -- signed-in sender, when known
  created_at   timestamptz not null default now()
);

create unique index community_requests_install_q_key
  on public.community_requests (install_id, q);
create index community_requests_created_idx
  on public.community_requests (created_at desc);

alter table public.community_requests enable row level security;
