/**
 * Which kind of place a tour run films — the only thing that differs between
 * a community film and a city film (phase318).
 *
 * Cities have their own tables (owner 2026-11-14: "单独建一套城市表"), mirrored
 * from the community ones, so every step reads its table names from here
 * instead of naming `community_*` itself. `pois`, `poi_photos` and
 * `photo_clips` are shared and stay hard-coded.
 *
 * A metro area has its own too (phase1303; owner 2026-12-25: 「都会区要有自己的
 * 表」), mirrored from the city's. Its film is made the city film's way
 * (`filmedAsCity`), so a city's step that names a city table asks
 * `cityTablesOf` for it and serves both.
 *
 * The same pattern as `PoiEntityScope` (`lib/poi/entity-scope.ts`), which the
 * photo fetch already uses — `poiScope` is that object for this kind.
 */
import {
  AREA_SCOPE,
  CITY_SCOPE,
  COMMUNITY_SCOPE,
  type PoiPlaceScope,
} from '@/lib/poi/entity-scope';

/** What a film is of. Also a board's kind (`film_boards.kind`) and its level on /review. */
export type TourKind = 'community' | 'city' | 'area';

export interface TourScope {
  readonly kind: TourKind;
  readonly entityTable: 'communities' | 'cities' | 'metro_areas';
  /** The owning FK on every per-kind table below. */
  readonly idColumn: 'community_id' | 'city_id' | 'metro_area_id';
  readonly runsTable: 'community_tour_runs' | 'city_tour_runs' | 'metro_area_tour_runs';
  readonly poisTable: 'community_pois' | 'city_pois' | 'metro_area_pois';
  readonly assembliesTable:
    | 'tour_assemblies'
    | 'city_tour_assemblies'
    | 'metro_area_tour_assemblies';
  readonly poiScope: PoiPlaceScope;
  /** Log prefix. */
  readonly logPrefix: string;
}

export const COMMUNITY_TOUR: TourScope = {
  kind: 'community',
  entityTable: 'communities',
  idColumn: 'community_id',
  runsTable: 'community_tour_runs',
  poisTable: 'community_pois',
  assembliesTable: 'tour_assemblies',
  poiScope: COMMUNITY_SCOPE,
  logPrefix: '[community-tour]',
};

export const CITY_TOUR: TourScope = {
  kind: 'city',
  entityTable: 'cities',
  idColumn: 'city_id',
  runsTable: 'city_tour_runs',
  poisTable: 'city_pois',
  assembliesTable: 'city_tour_assemblies',
  poiScope: CITY_SCOPE,
  logPrefix: '[city-tour]',
};

export const AREA_TOUR: TourScope = {
  kind: 'area',
  entityTable: 'metro_areas',
  idColumn: 'metro_area_id',
  runsTable: 'metro_area_tour_runs',
  poisTable: 'metro_area_pois',
  assembliesTable: 'metro_area_tour_assemblies',
  poiScope: AREA_SCOPE,
  logPrefix: '[area-tour]',
};

const TOUR_SCOPES: Readonly<Record<TourKind, TourScope>> = {
  community: COMMUNITY_TOUR,
  city: CITY_TOUR,
  area: AREA_TOUR,
};
/** The scope of a kind of film. */
export const tourScopeOf = (kind: TourKind): TourScope => TOUR_SCOPES[kind];

/**
 * Whether this film is made the city film's way: a script of lines that name
 * their photographs, cut by `planCityFilm`, its photo rulings its own. A
 * city's is, and an area's (phase1262) — the one question to ask wherever a
 * step used to ask "is this a city?" and an area was a row of `cities`.
 * What only a city has (limits, a profile, a page, going on show) still asks
 * for `kind === 'city'`.
 */
export const filmedAsCity = (s: Pick<TourScope, 'kind'>): boolean => s.kind !== 'community';

// ─── typing the mirrored tables ─────────────────────────────────────────────
//
// supabase-js types a query from ONE table name; over a union
// ('community_pois' | 'city_pois') it keeps only what the two have in common
// by name, which drops the owning FK — the one column every per-kind query
// filters on. The city tables are column-for-column mirrors of the community
// ones (migration 20261114230000) with a different FK, so the community
// table's types stand in for both. These are the only casts; every query
// still sends the scope's real table and column names.

/** The scope's join table, typed as its community mirror. */
export const poisTableOf = (s: TourScope) => s.poisTable as 'community_pois';
/** The scope's runs table, typed as its community mirror. */
export const runsTableOf = (s: TourScope) => s.runsTable as 'community_tour_runs';
/** The scope's assemblies table, typed as its community mirror. */
export const assembliesTableOf = (s: TourScope) => s.assembliesTable as 'tour_assemblies';
/** The scope's owning FK column, typed as its community mirror. */
export const idColumnOf = (s: TourScope) => s.idColumn as 'community_id';
/** `{ <owning FK>: id }` for an insert, typed as its community mirror. */
export const ownerOf = (s: TourScope, id: string) =>
  ({ [s.idColumn]: id }) as { community_id: string };

/**
 * The tables of a film made the city film's way — a city's or an area's —
 * typed as the city's, whose mirrors the area's are (migration
 * 20261225220000; `metro_areas` holds every column of `cities` these steps
 * read). A community's scope has none of them: asking is a bug.
 */
export function cityTablesOf(s: TourScope) {
  if (!filmedAsCity(s)) throw new Error("a community's film has no city tables");
  return {
    /** `cities` / `metro_areas`. */
    place: s.entityTable as 'cities',
    /** `city_pois` / `metro_area_pois`. */
    pois: s.poisTable as 'city_pois',
    /** `city_poi_photos` / `metro_area_poi_photos`: the place's own photo rulings. */
    rulings: s.poiScope.photoJoinTable as 'city_poi_photos',
    /** `city_tour_runs` / `metro_area_tour_runs`. */
    runs: s.runsTable as 'city_tour_runs',
    /** `city_tour_assemblies` / `metro_area_tour_assemblies`. */
    cuts: s.assembliesTable as 'city_tour_assemblies',
    /** `city_id` / `metro_area_id`. */
    id: s.idColumn as 'city_id',
  };
}
