-- phase1093: bedrooms and what a home has, per community.
-- Owner, 2026-12-21, on the Search filters that were drawn as waiting on data
-- (bedrooms, a bedroom on the main level, a basement, a three-car garage, 55+):
-- 「需要补数据就补数据」. `beds` is the 10th / middle / 90th sale, like `built`;
-- `feature_share` is the share of the sales with each ({mainBedroom, basement,
-- garage3, senior}, 0–1). Both null under five sales, as the other figures are.
-- The three new amenity words (fitness, trails, dogpark) are keys of the
-- existing `amenity_share`. Written by scripts/admin/build-community-facts.ts.
alter table public.community_home_facts add column beds jsonb;
alter table public.community_home_facts add column feature_share jsonb;
