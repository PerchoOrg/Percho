-- ─── community_home_facts.price (phase776) ────────────────────────────
--
-- Owner 2026-12-07, on the Search and Saved tiles' one figure:
-- 「价格应该是个区间」, then 「有成交价用成交价 没有就用挂牌」.
--   price   {lo, mid, hi, basis, count}: the 10th, middle and 90th closed
--           sale (basis 'sold') where five or more sales carry a price,
--           otherwise the same of today's list prices (basis 'asking');
--           `count` is how many it is read from. Null when neither.
--
-- A community under five sales that has homes for sale now gets a row for
-- its price alone, so `sales` may be under five (and zero): `community:profile`
-- reads the other figures only from five sales up.
-- ─────────────────────────────────────────────────────────────────────

alter table public.community_home_facts add column price jsonb;

alter table public.community_home_facts drop constraint community_home_facts_sales_check;
alter table public.community_home_facts add constraint community_home_facts_sales_check check (sales >= 0);
