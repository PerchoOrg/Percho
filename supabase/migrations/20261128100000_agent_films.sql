-- ─── agent_films: an agent's own film of a neighbourhood, made in the app ──
--
-- Owner 2026-11-27/28 (docs/design/agent-films.md, phase406–423): agents
-- upload their own photos and video of a community from the iOS app and get
-- their own version of its film. Where the community has no film yet, the
-- agent's film, once Percho has watched it, is the community's film in the
-- app. 「全部管理操作都应该在手机上完成」 — every write below comes from the
-- `/api/mobile/agent/*` routes, which authenticate the app's session token
-- and write with the service role. There are no insert/update/delete
-- policies on purpose: the client cannot move a film to `live`, or attach
-- material to another agent's film.
--
-- The tables are named for what they hold (an agent's film), not for the
-- word the app shows it under, which the owner may still change.
--
-- Status, as the agent reads it:
--   draft      adding material                      → "Needs more photos"
--   submitted  the agent asked for the film;         → "Percho is checking it"
--              Percho makes it and watches it
--   live       approved; `assembly_id` is the cut    → "Live"
--   rejected   not published; `rejection_reason`    → the reason, in words
-- ─────────────────────────────────────────────────────────────────────

create table public.agent_films (
  id                uuid primary key default gen_random_uuid(),
  agent_id          uuid not null references public.agents(id) on delete cascade,
  community_id      uuid not null references public.communities(id) on delete cascade,
  status            text not null default 'draft'
                      check (status in ('draft', 'submitted', 'live', 'rejected')),
  rejection_reason  text,
  -- The cut that is this agent's film. Null until one is approved.
  assembly_id       uuid references public.tour_assemblies(id) on delete set null,
  submitted_at      timestamptz,
  live_at           timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  -- One film per agent per community (owner 2026-11-27).
  unique (agent_id, community_id)
);
create trigger agent_films_touch before update on public.agent_films
  for each row execute function public.touch_updated_at();

create index agent_films_status_idx on public.agent_films (status, submitted_at);
create index agent_films_community_idx on public.agent_films (community_id);

alter table public.agent_films enable row level security;

create policy "agent reads own films" on public.agent_films
  for select to authenticated
  using (agent_id in (select a.id from public.agents a where a.user_id = auth.uid()));

grant select on public.agent_films to authenticated;

-- ─── the material ────────────────────────────────────────────────────
--
-- A photo lands in the private `agent-uploads` bucket; a video in
-- Cloudflare Stream (the same direct-upload path the dashboard uses), so the
-- render worker can later cut moments from its mp4. Where and when it was
-- taken comes from the phone's photo library, not from the file: it is what
-- tells us which community the material is of.

create table public.agent_film_media (
  id                   uuid primary key default gen_random_uuid(),
  film_id              uuid not null references public.agent_films(id) on delete cascade,
  kind                 text not null check (kind in ('photo', 'video')),
  storage_path         text,
  cf_video_id          text,
  --   uploading  the row exists, the bytes are on their way
  --   uploaded   the app says the upload finished
  --   ready      checked and usable in a film
  --   not_used   checked and refused; `reason` says why, in plain words
  status               text not null default 'uploading'
                         check (status in ('uploading', 'uploaded', 'ready', 'not_used')),
  reason               text,
  taken_at             timestamptz,
  lat                  double precision,
  lng                  double precision,
  -- Taken inside the film's community (its boundary, or near its point when
  -- it has none). A film needs one such item; set when the item is added.
  in_community         boolean not null default false,
  width                integer,
  height               integer,
  duration_s           numeric,
  bytes                bigint,
  -- The pipeline photo this item became once ingested into the film
  -- pipeline (a video's keyframe, for a video).
  poi_photo_id         uuid references public.poi_photos(id) on delete set null,
  -- The rights box the agent ticked for this batch: "I took these or have
  -- the right to use them. They are not MLS listing photos."
  rights_confirmed_at  timestamptz not null,
  created_at           timestamptz not null default now(),
  check ((kind = 'photo') = (storage_path is not null)),
  check ((kind = 'video') = (cf_video_id is not null))
);

create index agent_film_media_film_idx on public.agent_film_media (film_id, created_at);

alter table public.agent_film_media enable row level security;

create policy "agent reads own film media" on public.agent_film_media
  for select to authenticated
  using (film_id in (
    select f.id from public.agent_films f
      join public.agents a on a.id = f.agent_id
     where a.user_id = auth.uid()
  ));

grant select on public.agent_film_media to authenticated;

-- Private: the material is the agent's until it is in a film. Writes are
-- signed upload URLs minted by the media route; reads are the service role
-- (ingest) and signed URLs. 30 MB is a full-resolution iPhone photo with
-- room to spare. HEIC is allowed so an untouched original is not refused.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('agent-uploads', 'agent-uploads', false, 31457280,
        array['image/jpeg', 'image/png', 'image/heic', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

comment on table public.agent_films is
  'An agent''s own film of a community, made from the iOS app (phase426). See the migration header and docs/design/agent-films.md.';
comment on table public.agent_film_media is
  'The photos and videos an agent uploaded for one agent_films row.';
