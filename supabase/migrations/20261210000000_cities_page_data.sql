-- A city page's computed facts on the city's own row (phase863): its scored
-- schools, its natural-hazard ratings, the everyday places around its centre
-- and the schools' websites. They lived in apps/web/lib/cities/city-*.json,
-- which only a commit and a deploy could change, so a city made by the
-- pipeline (`pnpm tour <slug> --city --steps film`) had none until somebody
-- ran three scripts and pushed. The `page` step writes this; the page reads
-- it first and the JSON files only for the cities already in them.
-- Owner 2026-12-09: 「要补 然后做成规则」.

alter table public.cities add column if not exists page_data jsonb;

comment on column public.cities.page_data is
  'Computed city-page facts: {schools, hazards, places:{everyday, schoolSites}, as_of} (phase863).';
