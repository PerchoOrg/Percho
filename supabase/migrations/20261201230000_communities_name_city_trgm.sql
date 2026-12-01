-- ─── communities: trigram indexes on name and city (phase508.1) ───────
--
-- phase508's place read (`lib/listings/search-place.ts`) runs
-- `city ilike q` and `name ilike '%q%'` over all 22,731 active
-- communities. With no index both are sequential scans, and in
-- production the city read hit the anon role's statement timeout (four
-- times in the first 15 minutes) — the search then fell back to "Request
-- this community" for a city. A pg_trgm GIN index serves ILIKE with or
-- without wildcards, so the queries stay as they are.
--
-- The operator class is looked up rather than schema-qualified by hand:
-- `create extension if not exists` is a no-op when pg_trgm is already
-- installed, possibly in a different schema than `extensions`.
-- ─────────────────────────────────────────────────────────────────────

create extension if not exists pg_trgm with schema extensions;

do $$
declare
  ops_schema text;
begin
  select n.nspname into ops_schema
  from pg_opclass o
  join pg_namespace n on n.oid = o.opcnamespace
  where o.opcname = 'gin_trgm_ops'
  limit 1;

  execute format(
    'create index if not exists communities_name_trgm_idx on public.communities using gin (name %I.gin_trgm_ops)',
    ops_schema);
  execute format(
    'create index if not exists communities_city_trgm_idx on public.communities using gin (city %I.gin_trgm_ops)',
    ops_schema);
end
$$;
