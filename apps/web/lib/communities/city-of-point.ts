/**
 * The city a community is in, by city limits (phase1034).
 *
 * A community's row carries the city Nextdoor or the county gave it — often
 * the postal city. "Alpharetta" is the mail for much of Johns Creek and
 * Milton: batch 1's Country Club of the South, The Falls of Autry Mill,
 * Rivermont and Seven Oaks sit inside Johns Creek's limits, The Manor and
 * Crooked Creek inside Milton's, and Avalon ("Atlanta") inside Sandy
 * Springs'. St. Ives went out as "Duluth" the same way and the owner had it
 * made again (2026-11-29). The checklist's first step was to check this by
 * hand; the `explore` step now does it.
 *
 * Only a point inside a city's limits moves a row. Outside every limit the
 * community is unincorporated and its postal city is what people call it
 * (Hamilton Mill, Dacula). PURE.
 */

import { type GeoJsonPolygonLike, pointInPolygon } from '@/lib/geo/point-in-polygon';

export interface CityLimits {
  name: string;
  boundary: GeoJsonPolygonLike | null;
}

/** The name of the city whose limits hold the point, or null. */
export function cityOfPoint(lng: number, lat: number, cities: CityLimits[]): string | null {
  for (const c of cities) {
    if (c.boundary && pointInPolygon(lng, lat, c.boundary)) return c.name;
  }
  return null;
}

/** The city a row should carry: the one it is inside, else the one it has. */
export function cityToCarry(
  row: { city: string | null; lat: number | null; lng: number | null },
  cities: CityLimits[],
): string | null {
  if (row.lat === null || row.lng === null) return row.city;
  return cityOfPoint(row.lng, row.lat, cities) ?? row.city;
}
