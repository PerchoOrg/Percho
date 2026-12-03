-- ─── A city film's re-cut may wait for its clips too ───
--
-- phase611 gave a community's film one Re-cut that is written at once and
-- held until its re-framed clips are rendered. Owner 2026-12-03: 「city也一样」.
alter table public.city_tour_assemblies
  drop constraint if exists city_tour_assemblies_status_check;
alter table public.city_tour_assemblies
  add constraint city_tour_assemblies_status_check
    check (status in ('pending', 'processing', 'ready', 'failed', 'held'));
