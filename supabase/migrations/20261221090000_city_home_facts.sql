-- ─── city_home_facts (phase1101) ──────────────────────────────────────
--
-- Owner 2026-12-21, of a city card's census "median home value" beside a
-- community card's "median sale": 「一会儿median sale 一会儿median home price
-- 太乱了」, then 「好」 to every card's price being the middle of the homes
-- sold there, and 「那9个如果没有就用城市的median home price」 for a
-- community with too few sales of its own.
--
-- One row per city with five or more FMLS closed sales under its name (the
-- address's city) in the window, written whole by
-- `scripts/admin/build-community-facts.ts`, weekly beside the communities'.
--   sales   closed sales in the window
--   price   {lo, mid, hi}: the 10th, middle and 90th sale
--
-- RLS: enabled, NO policies — read by the server with the service role (a
-- city film's card) and by `community:profile` (a community's fallback).
-- ─────────────────────────────────────────────────────────────────────

create table public.city_home_facts (
  city_id      uuid primary key references public.cities(id) on delete cascade,
  sales        integer not null check (sales >= 1),
  price        jsonb not null,
  window_from  date not null,
  window_to    date not null,
  computed_at  timestamptz not null default now()
);

alter table public.city_home_facts enable row level security;
