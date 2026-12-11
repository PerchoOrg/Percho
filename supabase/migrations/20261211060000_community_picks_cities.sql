-- Community Picks carry cities too (phase916). Owner, 2026-12-11: a city's own
-- film can be a pick (「city 选1」), with the same heart / pass / note as a
-- community (「城市也要有反映」), and a list may be cities alone (「有可能只推动
-- 了几个城市」).
--
-- A city is its `city_geo_units` row — the id ("city:suwanee-ga", text) the
-- feed's city cards and the city films already use. A list or saved picks holds up to ten places in all,
-- communities and cities together, at least one. Existing rows get no cities.

alter table public.community_picks
  add column city_ids text[] not null default '{}';

alter table public.agent_saved_picks
  add column city_ids text[] not null default '{}';

alter table public.agent_saved_picks
  drop constraint agent_saved_picks_community_ids_check;

alter table public.agent_saved_picks
  add constraint agent_saved_picks_places_check
  check (cardinality(community_ids) + cardinality(city_ids) between 1 and 10);

-- The client's answer to one city of a list, as `community_pick_reactions`
-- holds it for a community: a heart or a pass, a note, whether they watched
-- its film. Server-only, as the other picks tables.
create table public.community_pick_city_reactions (
  pick_id     uuid not null references public.community_picks (id) on delete cascade,
  city_id     text not null references public.city_geo_units (id) on delete cascade,
  verdict     text check (verdict in ('like', 'pass')),
  note        text,
  watched_at  timestamptz,
  updated_at  timestamptz not null default now(),
  primary key (pick_id, city_id)
);

alter table public.community_pick_city_reactions enable row level security;
