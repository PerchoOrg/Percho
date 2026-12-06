-- ─── film_targets (phase729) ──────────────────────────────────────────
--
-- Owner 2026-12-06: 「把这些city和community标记为我们第一阶段需要target的
-- 视频卡片」 — the cities and communities that get a film card first, chosen
-- from five years of FMLS closed sales (top twenty cities by what their
-- communities sell; a community sells ten homes a year or more).
--
-- One row per target, written by `scripts/admin/build-film-targets.ts`,
-- which replaces a phase's rows whole. A list is a decision: nothing
-- rewrites it on a schedule.
--   phase            1 for the first list
--   kind             city | community
--   fmls_key         the normalised subdivision name the feed's rows match
--                    on (with county); a city's lower-cased name
--   county           '' for a city
--   city             the FMLS mailing city a community's sales are mostly
--                    filed under; a city row's own name
--   form             community only: amenity | new | plain | building
--   rank             within the phase and kind, by yearly sales volume
--   community_id / city_id  the Percho row, once there is one
--
-- Whether a target has its film is not stored: /admin/fmls reads that from
-- the films themselves.
--
-- RLS: enabled, NO policies — derived from licensed FMLS data, read only by
-- the service role behind /admin.
-- ─────────────────────────────────────────────────────────────────────

create table public.film_targets (
  id              uuid primary key default gen_random_uuid(),
  phase           smallint not null check (phase >= 1),
  kind            text not null check (kind in ('city', 'community')),
  fmls_key        text not null,
  name            text not null,
  county          text not null default '',
  city            text not null,
  form            text check (form is null or form in ('amenity', 'new', 'plain', 'building')),
  rank            integer not null check (rank >= 1),
  sales_per_year  numeric not null,
  volume_per_year bigint not null,
  lat             double precision,
  lng             double precision,
  community_id    uuid references public.communities(id) on delete set null,
  city_id         uuid references public.cities(id) on delete set null,
  created_at      timestamptz not null default now(),
  unique (phase, kind, fmls_key, county)
);

alter table public.film_targets enable row level security;
