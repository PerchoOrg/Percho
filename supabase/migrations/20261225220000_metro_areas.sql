-- ─── metro areas + the area film pipeline (phase1303) ────────────────────────
--
-- Owner 2026-12-25: 「都会区要有自己的表」. An area — "Greater Atlanta", the level
-- above a city — was a row of `cities` told apart by its geo unit
-- (`area:<slug>`, phase1262). It gets a set of its own, as cities did in
-- phase318 (「单独建一套城市表」) and for the same reason: an area is not a kind
-- of city. It has a Census code, several states and a list of counties, and
-- none of a city's limits, county or feed unit.
--
-- The film pipeline is mirrored table-for-table from the city one as it
-- stands today (the later alters folded in):
--
--   city_tour_runs        → metro_area_tour_runs
--   city_pois             → metro_area_pois
--   city_poi_photos       → metro_area_poi_photos
--   city_tour_assemblies  → metro_area_tour_assemblies
--
-- `metro_areas` carries every column of `cities` the borrowed steps read
-- (all but `geo_unit_id`), so a step written for a city's row reads an area's
-- by its table's name alone. "area" by itself is taken: `area_metrics` is
-- about counties and districts.
--
-- `pois`, `poi_photos` and `photo_clips` stay shared.
--
-- Nothing is moved here. `scripts/admin/move-areas-to-own-tables.ts` copies
-- the two areas there are; `pnpm area:seed` writes the national list.

begin;

create table if not exists public.metro_areas (
  id                 uuid primary key default gen_random_uuid(),
  slug               text not null unique,
  -- What a buyer reads: "Greater Atlanta".
  name               text not null,
  -- The Census Bureau's: the CBSA code ("12060") and its own name
  -- ("Atlanta-Sandy Springs-Roswell, GA"). Null on a row made by hand.
  cbsa_code          text unique,
  census_name        text,
  -- The core city's state, which the borrowed steps read as a city's `state`;
  -- every state the area lies in is in `states`.
  state              text not null,
  states             text[] not null default '{}',
  -- Its counties' five-digit FIPS codes.
  counties           text[] not null default '{}',
  core_city          text,
  population         integer,
  -- Its place among the country's metro areas by population, 1 the largest.
  population_rank    integer,
  -- As a city's row: never read for an area, kept so a city's step can select it.
  county             text,
  -- The film's centre: the core city's.
  lat                double precision,
  lng                double precision,
  website            text,
  description        text,
  highlights         jsonb not null default '[]',
  cover_storage_path text,
  -- `profile.film` is the area's script, as a city's is.
  profile            jsonb,
  page_data          jsonb,
  boundary           jsonb,
  -- An area is on no card and no page yet: `inactive` until that is built.
  status             text not null default 'inactive'
                       check (status in ('active', 'inactive')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists metro_areas_rank_idx on public.metro_areas (population_rank);

create table if not exists public.metro_area_tour_runs (
  id            uuid primary key default gen_random_uuid(),
  metro_area_id uuid not null references public.metro_areas(id) on delete cascade,
  status        text not null default 'researching'
                  check (status in (
                    'researching','resolving','fetching_photos','tagging',
                    'review','generating','assembled','failed'
                  )),
  step_results  jsonb not null default '{}',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists metro_area_tour_runs_area_idx
  on public.metro_area_tour_runs (metro_area_id, created_at desc);

create table if not exists public.metro_area_pois (
  metro_area_id uuid not null references public.metro_areas(id) on delete cascade,
  poi_id        uuid not null references public.pois(id) on delete cascade,
  intent_bucket text not null
                  check (intent_bucket in (
                    'amenities',
                    'schools','dining','nightlife','shopping','outdoor','fitness','kids',
                    'asian_community','daily_errands','faith','work_hubs','healthcare',
                    'pets','transit',
                    'civic','waterfront','other'
                  )),
  distance_m    integer,
  status        text not null default 'candidate'
                  check (status in ('candidate','approved','rejected','archived')),
  ai_score      numeric(3,2),
  discovered_at timestamptz not null default now(),
  reviewed_at   timestamptz,
  primary key (metro_area_id, poi_id)
);
create index if not exists metro_area_pois_status_idx
  on public.metro_area_pois (metro_area_id, status);

create table if not exists public.metro_area_poi_photos (
  metro_area_id    uuid not null references public.metro_areas(id) on delete cascade,
  poi_photo_id     uuid not null references public.poi_photos(id) on delete cascade,
  status           text not null default 'pending'
                     check (status in ('pending','approved','rejected')),
  reviewed_at      timestamptz,
  rejection_reason text,
  reviewed_by      uuid references public.agents(id) on delete set null,
  primary key (metro_area_id, poi_photo_id)
);
create index if not exists metro_area_poi_photos_status_idx
  on public.metro_area_poi_photos (metro_area_id, status);

create table if not exists public.metro_area_tour_assemblies (
  id              uuid primary key default gen_random_uuid(),
  metro_area_id   uuid not null references public.metro_areas(id) on delete cascade,
  run_id          uuid not null references public.metro_area_tour_runs(id) on delete cascade,
  status          text not null default 'pending'
                    check (status in ('pending','processing','ready','failed','held')),
  ordered_clips   jsonb not null default '[]',
  photos_dropped  jsonb not null default '[]',
  narration       jsonb,
  bgm             jsonb,
  cf_stream_uid   text,
  body_stream_uid text,
  video_url       text,
  audio_from      text,
  picture_from    text,
  error           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists metro_area_tour_assemblies_area_idx
  on public.metro_area_tour_assemblies (metro_area_id, created_at desc);

-- ─── RLS: the city tables' policies, name for name ───────────────────────────

alter table public.metro_areas enable row level security;
alter table public.metro_area_tour_runs enable row level security;
alter table public.metro_area_pois enable row level security;
alter table public.metro_area_poi_photos enable row level security;
alter table public.metro_area_tour_assemblies enable row level security;

create policy "public reads active metro_areas" on public.metro_areas
  for select using (status = 'active');
create policy "admin manages metro_areas" on public.metro_areas
  for all
  using (exists (select 1 from public.agents a where a.user_id = auth.uid() and a.is_admin))
  with check (exists (select 1 from public.agents a where a.user_id = auth.uid() and a.is_admin));

create policy "public reads metro_area_pois of active metro_areas" on public.metro_area_pois
  for select using (
    exists (select 1 from public.metro_areas m where m.id = metro_area_id and m.status = 'active')
  );
create policy "admin manages metro_area_pois" on public.metro_area_pois
  for all
  using (exists (select 1 from public.agents a where a.user_id = auth.uid() and a.is_admin))
  with check (exists (select 1 from public.agents a where a.user_id = auth.uid() and a.is_admin));

create policy "admin manages metro_area_poi_photos" on public.metro_area_poi_photos
  for all
  using (exists (select 1 from public.agents a where a.user_id = auth.uid() and a.is_admin))
  with check (exists (select 1 from public.agents a where a.user_id = auth.uid() and a.is_admin));

create policy "admin reads metro_area_tour_runs" on public.metro_area_tour_runs
  for select
  using (exists (select 1 from public.agents a where a.user_id = auth.uid() and a.is_admin));

create policy "admin reads metro_area_tour_assemblies" on public.metro_area_tour_assemblies
  for select
  using (exists (select 1 from public.agents a where a.user_id = auth.uid() and a.is_admin));

-- ─── boards ──────────────────────────────────────────────────────────────────
--
-- An area's board is its own kind. The two paired checks there are
-- (`kind = 'community'` ⇔ `community_id`, `kind = 'city'` ⇔ `city_id`) hold for
-- an area's row as they stand: it has neither.

alter table public.film_boards
  add column if not exists metro_area_id uuid references public.metro_areas(id) on delete cascade;

alter table public.film_boards
  drop constraint if exists film_boards_kind_check;
alter table public.film_boards
  add constraint film_boards_kind_check check (kind in ('community', 'city', 'area'));
alter table public.film_boards
  add constraint film_boards_area_check check ((kind = 'area') = (metro_area_id is not null));

create index if not exists film_boards_area_idx
  on public.film_boards (metro_area_id, version desc);
create unique index if not exists film_boards_one_open_area
  on public.film_boards (metro_area_id) where state <> 'closed' and metro_area_id is not null;

commit;
