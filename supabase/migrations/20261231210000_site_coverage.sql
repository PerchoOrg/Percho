-- What Percho covers, as the site's Agents page prints it (phase1623; owner,
-- 2026-12-31: 「地图和数字都需要」).
--
-- One row, counted and drawn every night by `scripts/admin/build-site-coverage.ts`:
--   neighborhoods  each once (`oneACommunity`), with a tour or a photo card
--   tours          neighborhoods and cities with a tour on show
--   facts          the lines on their Facts, all neighborhoods together
--   cities, areas  with a tour or a photo card
--   map            Greater Atlanta as an SVG: a dot for each of them
--
-- Which places have a photo card is closed to everyone but the service role
-- (`basic_card_places`), and a page anyone may open must not read with it. So
-- the Mac counts, and what is kept here is what the page shows: public to read.
--
-- RLS: enabled; anyone may read, nobody but the service role may write.

create table public.site_coverage (
  id            boolean primary key default true check (id),
  neighborhoods integer not null,
  tours         integer not null,
  facts         integer not null,
  cities        integer not null,
  areas         integer not null,
  map           text not null,
  made_at       timestamptz not null default now()
);

alter table public.site_coverage enable row level security;

create policy "anyone reads site coverage" on public.site_coverage
  for select to anon, authenticated using (true);

grant select on public.site_coverage to anon, authenticated;
