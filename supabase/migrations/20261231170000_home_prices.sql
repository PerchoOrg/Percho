-- ─── home_prices (phase1596) ──────────────────────────────────────────
--
-- Owner 2026-12-31, of the small picture of a place's home values in Explore's
-- Price section: 「价格走势截图不好看也不好用 能不能做成可以拖拽的看历史的动态的
-- 价格走势？」, then 「3a」 on `/demos/price-section-v2`: a line a finger is
-- drawn along, beside its metro area's, with the community's own sales first.
--
-- One row per line: a price a month, unbroken from `first_month` on. Written
-- whole by `scripts/admin/build-home-prices.ts`, once a week.
--   place        whose line it is: 'zip:30005', 'city:ga:alpharetta',
--                'area:greater-atlanta-ga', 'us', 'community:<id>'
--   name         as the page names it: "ZIP 30005", "Alpharetta", "U.S."
--   base         the larger place it is drawn beside; null for the country's
--                and for a community's own, which takes its ZIP's or city's
--   source       'zillow': its home value index, by the month.
--                'fmls': the middle of what sold in the community in the twelve
--                months up to and with that month
--   sales        for 'fmls', how many homes that was, month by month
--
-- Medians and counts, never a sale: the rows they are counted from stay on the
-- Mac that counts them.
--
-- RLS: enabled, NO policies — read by the server with the service role, for the
-- page of a community, a city and a metro area.
-- ─────────────────────────────────────────────────────────────────────

create table public.home_prices (
  place        text primary key,
  name         text not null,
  base         text references public.home_prices(place) on delete set null,
  source       text not null check (source in ('zillow', 'fmls')),
  first_month  date not null check (extract(day from first_month) = 1),
  prices       integer[] not null check (cardinality(prices) >= 2),
  sales        integer[] check (sales is null or cardinality(sales) = cardinality(prices)),
  computed_at  timestamptz not null default now()
);

alter table public.home_prices enable row level security;

-- A line with the one it is drawn beside, in one read.
create view public.home_price_lines with (security_invoker = true) as
select
  p.place, p.name, p.source, p.first_month, p.prices, p.sales,
  b.name as base_name, b.first_month as base_first_month, b.prices as base_prices
from public.home_prices p
left join public.home_prices b on b.place = p.base;

revoke all on public.home_price_lines from anon, authenticated;
