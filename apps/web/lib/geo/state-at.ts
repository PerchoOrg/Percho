/**
 * Which state a point is in, "TX" (phase1614): an agent's Spotlight may be of
 * a neighbourhood anywhere in the country, and the place added for it was
 * written down as Georgia's whatever its pin said.
 *
 * Asked of the Census Bureau's own map of the states, which needs no key.
 * Throws when it does not answer; null for a point in no state.
 */

/** Metro Atlanta, roughly Cartersville to Griffin, Carrollton to Monroe: Georgia, with nothing to ask. */
export const METRO_ATLANTA = { low: { lat: 33.25, lng: -85.1 }, high: { lat: 34.6, lng: -83.6 } };

const STATES =
  'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_Current/MapServer/80/query';

export async function stateAt(lat: number, lng: number): Promise<string | null> {
  const { low, high } = METRO_ATLANTA;
  if (lat >= low.lat && lat <= high.lat && lng >= low.lng && lng <= high.lng) return 'GA';
  const query = new URLSearchParams({
    geometry: `${lng},${lat}`,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'STUSAB',
    returnGeometry: 'false',
    f: 'json',
  });
  const res = await fetch(`${STATES}?${query}`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`TIGERweb returned ${res.status}`);
  const body = (await res.json()) as {
    error?: { message?: string };
    features?: { attributes: { STUSAB?: string } }[];
  };
  // It says what is wrong with a 200.
  if (body.error) throw new Error(`TIGERweb: ${body.error.message}`);
  return body.features?.[0]?.attributes.STUSAB ?? null;
}
