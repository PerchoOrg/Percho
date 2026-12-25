/**
 * The move of the areas that were rows of `cities` into their own tables
 * (phase1303). PURE — a `cities` row and its working rows in, the rows of
 * `metro_areas` and its mirrors out; `scripts/admin/move-areas-to-own-tables.ts`
 * reads and writes.
 *
 * Every row keeps its id, so a board's run, a cut's run and a board's cut
 * still name each other after the move. Nothing here deletes: the old rows
 * are left where they are, for the owner's word.
 */
import { isAreaUnit } from './area-research';

/** A `cities` row, as much of it as an area's had. */
export interface CityRowOfArea {
  id: string;
  slug: string;
  name: string;
  state: string;
  county: string | null;
  lat: number | null;
  lng: number | null;
  geo_unit_id: string | null;
  website: string | null;
  description: string | null;
  highlights: unknown;
  cover_storage_path: string | null;
  profile: unknown;
  page_data: unknown;
  boundary: unknown;
  status: string;
  created_at: string;
  updated_at: string;
}

/** The rows of `cities` that are areas: told by their geo unit, as they were until now. */
export const areasAmong = <T extends { geo_unit_id: string | null }>(cities: readonly T[]): T[] =>
  cities.filter((c) => isAreaUnit(c.geo_unit_id));

/**
 * The area's row in `metro_areas`: the city row's, its id kept, without the
 * geo unit that marked it. Its Census code and counties come with the seed
 * (`seedChanges` finds it by its slug).
 */
export function areaRowOf(city: CityRowOfArea) {
  const { geo_unit_id: _marked, ...rest } = city;
  return { ...rest, states: [city.state] };
}

/** A working row of the city's — a run, a place, a photo ruling, a cut — as the area's own. */
export function asAreaRow<T extends { city_id: string }>(row: T) {
  const { city_id, ...rest } = row;
  return { ...rest, metro_area_id: city_id };
}

/** What turns a board of the area's from a city's into its own kind. */
export const boardAsArea = (areaId: string) => ({
  kind: 'area' as const,
  city_id: null,
  metro_area_id: areaId,
});
