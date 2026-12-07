-- ─── community_home_facts (phase740) ──────────────────────────────────
--
-- Owner 2026-12-06: 「把fmls sold and active home的数据转化到community层面
-- 比如这个小区的built year 平均大小 hoa」 — so communities can be found the
-- way homes are (docs/design/community-finder.md). One row per community
-- with five or more sales in the window, written whole by
-- `scripts/admin/build-community-facts.ts` from two years of FMLS closed
-- sales; `community:profile` reads it and writes the public `homeFacts`
-- block of `communities.profile`.
--   fmls_names     the feed's subdivision names the sales were found under
--   sales / active closed sales in the window; homes for sale at the build
--   kind_share     {house, townhome, condo}, shares of the sales
--   built, sqft, lot_acres   {lo, mid, hi}: the 10th, middle and 90th sale
--   dues_monthly   the same for the association's dues by the month, with
--                  `sales`, how many sales carried a fee
--   amenity_share  {pool, clubhouse, tennis, …}: the share of the sales
--                  whose listing named it
--
-- RLS: enabled, NO policies — the working figures stay with the service
-- role (admin scripts). What buyers read is the block in `profile`.
-- ─────────────────────────────────────────────────────────────────────

create table public.community_home_facts (
  community_id  uuid primary key references public.communities(id) on delete cascade,
  fmls_names    text[] not null,
  sales         integer not null check (sales >= 1),
  active        integer not null default 0,
  kind_share    jsonb not null,
  built         jsonb,
  sqft          jsonb,
  lot_acres     jsonb,
  dues_monthly  jsonb,
  amenity_share jsonb not null,
  window_from   date not null,
  window_to     date not null,
  computed_at   timestamptz not null default now()
);

alter table public.community_home_facts enable row level security;
