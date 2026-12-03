-- ─── community requests: which one, or where (phase625) ───────────────
--
-- A request used to be the typed words and nothing else. "rivewalk"
-- (2026-12-02) matched no community — one letter short — and several
-- communities around Atlanta are called River Walk; the row could not be
-- acted on. Owner, 2026-12-03: the app now asks which community is meant
-- before it sends, and when none is, where it is on the map.
--
--   community_name_candidates  the active communities whose name is close
--     to the words: a substring match (as `search-place.ts` reads) or a
--     trigram match, so a dropped letter still finds its name. Both are
--     served by `communities_name_trgm_idx`.
--   community_requests.lat/lng  the point the requester put the pin on.
--   community_requests.pin_near the community nearest that point, as
--     "Name, City" — what the admin page reads.
--
-- `p_q` is `mobileSearchQuerySchema`'s output (`[a-z0-9 -]`), so it holds
-- no ILIKE wildcard. pg_trgm may live in `extensions` or in `public`
-- (see 20261201230000), hence the search path.
-- ─────────────────────────────────────────────────────────────────────

create or replace function public.community_name_candidates(p_q text, p_limit integer default 6)
returns table (
  id uuid,
  name text,
  city text,
  lat double precision,
  lng double precision
)
language sql
stable
set search_path = public, extensions
as $$
  select c.id, c.name, c.city, c.lat::double precision, c.lng::double precision
  from public.communities c
  where c.status = 'active'
    and (c.name % p_q or c.name ilike '%' || replace(p_q, ' ', '%') || '%')
  order by similarity(c.name, p_q) desc, c.name asc
  limit least(greatest(p_limit, 1), 20)
$$;

grant execute on function public.community_name_candidates(text, integer) to anon, authenticated;

alter table public.community_requests
  add column lat double precision,
  add column lng double precision,
  add column pin_near text,
  add constraint community_requests_pin_whole check ((lat is null) = (lng is null));
