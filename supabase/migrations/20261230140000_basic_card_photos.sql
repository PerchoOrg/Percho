-- The photographs of a basic card: a community, a city or a metro area that
-- has no film of its own (phase1542).
--
-- Owner 2026-12-30: 「照片就是一个 placeholder … 先试 FMLS … 从概率大的开始找，控制
-- 成本很重要，然后再找 Google 地标」, and 「覆盖率是最最重要的 … 保证有成交的地方都有这个
-- 卡片，包括 community、city，还有这个 metro area」. Three to five a place, in the
-- order the card shows them:
--
--   fmls     the community's own, out of a listing's gallery: a copy of the
--            file, the office that took it in `credit`
--   library  a landmark near by, a photograph the film pipeline already holds
--            (`poi_photo_id`)
--   google   a landmark of a city or a metro area the library has none of
--
-- `asked` is the wording that chose them (`ASKED`, lib/basic-cards/photos.ts).
-- A place's rows are written together: a place with any is done.
--
-- Service-role only, like place_links: RLS on, no policies.

create table public.basic_card_photos (
  id             uuid primary key default gen_random_uuid(),
  community_id   uuid references public.communities(id) on delete cascade,
  city_id        uuid references public.cities(id) on delete cascade,
  metro_area_id  uuid references public.metro_areas(id) on delete cascade,
  position       smallint not null check (position >= 0),
  source         text not null check (source in ('fmls', 'library', 'google')),
  kind           text not null,
  -- A landmark's name, and how far from the place it stands.
  name           text,
  miles          numeric(6, 2),
  poi_photo_id   uuid references public.poi_photos(id) on delete cascade,
  storage_path   text,
  credit         text,
  detail         jsonb not null default '{}'::jsonb,
  asked          smallint not null,
  made_at        timestamptz not null default now(),
  check (num_nonnulls(community_id, city_id, metro_area_id) = 1),
  check (num_nonnulls(poi_photo_id, storage_path) = 1)
);

create unique index basic_card_photos_community on public.basic_card_photos (community_id, position) where community_id is not null;
create unique index basic_card_photos_city on public.basic_card_photos (city_id, position) where city_id is not null;
create unique index basic_card_photos_metro_area on public.basic_card_photos (metro_area_id, position) where metro_area_id is not null;
create index basic_card_photos_poi_photo on public.basic_card_photos (poi_photo_id) where poi_photo_id is not null;

alter table public.basic_card_photos enable row level security;
