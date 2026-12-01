-- ─── community_contributions (phase515) ───────────────────────────────
--
-- Owner 2026-12-01: 「一般用户可以并且鼓励给community上传视频和照片素材 但是
-- 不做成平台的spotlight agent上传的会最终变成spotlight」, and 「用户的 自己
-- 可以选择署不署名」. Any signed-in user may send photos and videos of a
-- community. They are material for Percho's own video of that community —
-- never a Spotlight (agents' uploads stay in `agent_films`).
--
-- community_contributions  one send: who, which community, credit.
--   community_id  the community the app named (from a search that settled
--                 on one), else the one most located items fall in; null
--                 when neither — `q` then says what the user searched.
--   credit_name   the name to show with the material; null = no name, the
--                 user's choice.
-- community_contribution_media  one row per photo / video, the same shape
--   and upload path as `agent_film_media`: photos PUT to the private
--   `agent-uploads` bucket under `contributions/<id>/`, videos to a one-shot
--   Cloudflare Stream upload (five-minute cap, CLAUDE.md §7).
--
-- RLS: enabled, NO policies — only the service role behind
-- /api/mobile/contributions, after it has checked the session, reads or
-- writes these rows.
-- ─────────────────────────────────────────────────────────────────────

create table public.community_contributions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  community_id  uuid references public.communities(id) on delete set null,
  q             text check (q is null or char_length(q) between 2 and 40),
  credit_name   text check (credit_name is null or char_length(credit_name) between 2 and 60),
  --   submitted  sent, not yet looked at
  --   used       some of it went into the community's video
  --   declined   looked at, none of it used
  status        text not null default 'submitted'
                  check (status in ('submitted', 'used', 'declined')),
  created_at    timestamptz not null default now()
);

create index community_contributions_user_idx
  on public.community_contributions (user_id, created_at desc);
create index community_contributions_community_idx
  on public.community_contributions (community_id, created_at desc);

alter table public.community_contributions enable row level security;

create table public.community_contribution_media (
  id                   uuid primary key default gen_random_uuid(),
  contribution_id      uuid not null references public.community_contributions(id) on delete cascade,
  kind                 text not null check (kind in ('photo', 'video')),
  storage_path         text,
  cf_video_id          text,
  status               text not null default 'uploading'
                         check (status in ('uploading', 'uploaded')),
  taken_at             timestamptz,
  lat                  double precision,
  lng                  double precision,
  width                integer,
  height               integer,
  duration_s           numeric,
  bytes                bigint,
  -- "I took these or have the right to use them. They are not MLS listing
  -- photos." — the same line an agent agrees to.
  rights_confirmed_at  timestamptz not null,
  created_at           timestamptz not null default now(),
  check ((kind = 'photo') = (storage_path is not null)),
  check ((kind = 'video') = (cf_video_id is not null))
);

create index community_contribution_media_contribution_idx
  on public.community_contribution_media (contribution_id);

alter table public.community_contribution_media enable row level security;
