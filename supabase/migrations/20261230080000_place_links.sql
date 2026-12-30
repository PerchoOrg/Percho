-- The pages a place links out to, as the pipeline found them (phase1499).
--
-- Owner 2026-12-29, of Oakwood's film held off show ("Tools lack Redfin,
-- Trulia, Homes.com"): 「是管线里缺少的步骤吗 如果是记得在管线里改好」. It was. A
-- city's page on Redfin is addressed by a number only Redfin assigns, and a
-- county's site, its property records and its school district each have an
-- address of their own. They stood in tables in the code
-- (`apps/web/lib/communities/local-links.ts`), a row added by hand whenever a
-- film was made somewhere new, so the first city film there was made whole and
-- then held, and a community's page went on show without them. Now the
-- pipeline looks up what those tables lack and keeps it here
-- (`lib/communities/find-links.ts`); the tables stay and are read first.
--
-- One row a place. `place` is the key the tables use (`placeKey`): the name in
-- lower case, and outside Georgia its state after it ("tacoma, wa"). `links`:
--
--   city     redfin, site, district    its page on Redfin, its government's
--                                      site, its own school district
--   county   site, assessor, district  its government's site, its property
--                                      records, its own school district
--
-- each an address or null: null is an answer, looked for and not there.
--
-- Service-role only, like content_stamps: RLS on, no policies.

create table public.place_links (
  kind      text not null check (kind in ('city', 'county')),
  place     text not null check (place <> ''),
  links     jsonb not null,
  found_at  timestamptz not null default now(),
  primary key (kind, place)
);

alter table public.place_links enable row level security;
