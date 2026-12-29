/**
 * A new city for the film pipeline (phase843) — the row every city step
 * starts from. The first eight were inserted by hand.
 *
 * The city must be an incorporated place the Census Bureau lists (the profile
 * step reads its figures by that id). Its centre is its city hall, as Google
 * places it — the film's centre is the town centre, not the polygon's
 * (`cities.lat`); the Bureau's interior point stands in when no city hall is
 * found. It is created `inactive`: nothing shows a city until its film is put
 * on show (`putOnShow`).
 */
import { locateText } from '@/lib/poi/google-places';
import type { TourDb } from '@/lib/poi/tour-steps/shared';
import type { Json } from '@/lib/supabase/database.types';
import { censusName } from './census';

const TIGER =
  'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_Current/MapServer';

async function tiger(layer: number, query: string) {
  const res = await fetch(`${TIGER}/${layer}/query?${query}&returnGeometry=false&f=json`, {
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`TIGERweb returned ${res.status}`);
  const body = (await res.json()) as {
    features?: Array<{ attributes: Record<string, string | number | null> }>;
  };
  return body.features ?? [];
}

/** "GA" → "Georgia", as the Census Bureau names the state. Null for no such state. */
export async function stateName(state: string): Promise<string | null> {
  const [st] = await tiger(
    80,
    `where=${encodeURIComponent(`STUSAB='${state}'`)}&outFields=BASENAME`,
  );
  return st ? String(st.attributes.BASENAME) : null;
}

/**
 * The city's limits, as the Census Bureau draws them: a GeoJSON Polygon or
 * MultiPolygon, or null when the Bureau lists no such place.
 */
export async function fetchCityLimits(name: string, state: string): Promise<unknown> {
  const [st] = await tiger(80, `where=${encodeURIComponent(`STUSAB='${state}'`)}&outFields=GEOID`);
  if (!st) return null;
  const where = encodeURIComponent(
    `BASENAME='${censusName(name, state).replace(/'/g, "''")}' AND STATE='${st.attributes.GEOID}'`,
  );
  const res = await fetch(
    `${TIGER}/28/query?where=${where}&outFields=BASENAME&returnGeometry=true&outSR=4326&geometryPrecision=5&f=geojson`,
    { signal: AbortSignal.timeout(30_000) },
  );
  if (!res.ok) throw new Error(`TIGERweb returned ${res.status}`);
  const body = (await res.json()) as { features?: Array<{ geometry?: unknown }> };
  return body.features?.[0]?.geometry ?? null;
}

/**
 * The limits a city's row holds, read from the Bureau and stored the first
 * time they are needed (phase849): `resolve` keeps a city's highlights inside
 * them. Null when they cannot be had — the caller then keeps what it has.
 */
export async function cityLimits(sb: TourDb, cityId: string): Promise<unknown> {
  const { data: city } = (await sb
    .from('cities')
    .select('name, state, boundary')
    .eq('id', cityId)
    .maybeSingle()) as { data: { name: string; state: string; boundary: unknown } | null };
  if (!city) return null;
  if (city.boundary) return city.boundary;
  const limits = await fetchCityLimits(city.name, city.state).catch(() => null);
  if (limits)
    await sb
      .from('cities')
      .update({ boundary: limits as Json })
      .eq('id', cityId);
  return limits;
}

export const citySlug = (name: string, state: string) =>
  `${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}-${state.toLowerCase()}`;

export async function addCity(
  sb: TourDb,
  input: { name: string; state: string },
): Promise<{ id: string; slug: string } | { error: string; message: string }> {
  const name = input.name.trim();
  const state = input.state.trim().toUpperCase();
  if (!name || !/^[A-Z]{2}$/.test(state)) {
    return { error: 'bad_input', message: 'A city name and a two-letter state.' };
  }
  const slug = citySlug(name, state);
  const { data: existing } = await sb.from('cities').select('id').eq('slug', slug).maybeSingle();
  if (existing) return { error: 'exists', message: `${slug} is already a city.` };

  // Layer 80 is States, 28 Incorporated Places, 82 Counties.
  const [st] = await tiger(80, `where=${encodeURIComponent(`STUSAB='${state}'`)}&outFields=GEOID`);
  if (!st) return { error: 'no_state', message: `No state ${state}.` };
  const [place] = await tiger(
    28,
    `where=${encodeURIComponent(`BASENAME='${censusName(name, state).replace(/'/g, "''")}' AND STATE='${st.attributes.GEOID}'`)}&outFields=INTPTLAT,INTPTLON`,
  );
  if (!place) {
    return {
      error: 'not_a_city',
      message: `The Census Bureau lists no incorporated place named ${name} in ${state}.`,
    };
  }
  const interior = {
    lat: Number(place.attributes.INTPTLAT),
    lng: Number(place.attributes.INTPTLON),
  };
  const hall = await locateText(`${name} City Hall, ${name}, ${state}`, {
    low: { lat: interior.lat - 0.15, lng: interior.lng - 0.15 },
    high: { lat: interior.lat + 0.15, lng: interior.lng + 0.15 },
  }).catch(() => null);
  const centre = hall ?? interior;
  const [county] = await tiger(
    82,
    `geometry=${centre.lng},${centre.lat}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=BASENAME`,
  ).catch(() => []);

  const { data, error } = (await sb
    .from('cities')
    .insert({
      slug,
      name,
      state,
      county: county ? String(county.attributes.BASENAME) : null,
      lat: centre.lat,
      lng: centre.lng,
      geo_unit_id: `city:${slug}`,
      boundary: ((await fetchCityLimits(name, state).catch(() => null)) ?? null) as Json,
      status: 'inactive',
    })
    .select('id, slug')
    .single()) as { data: { id: string; slug: string } | null; error: { message: string } | null };
  if (error || !data) return { error: 'insert_failed', message: error?.message ?? 'no row' };
  return data;
}

/**
 * Add an AREA by hand — a metro area's row, "Greater Atlanta" (phase1262): the
 * level above a city, told in a film of its own (`AREA_FILM_SECTIONS`). A row
 * of `metro_areas`, its own table since phase1303 (owner 2026-12-25: 「都会区
 * 要有自己的表」), with working tables mirrored from the city's so every later
 * step — photos, plan, clips, the cut, the board — is the city film's
 * (`filmedAsCity`). On no card until its film is put on show (phase1461). No limits and no
 * county: an area is not an administrative thing. Its centre is its core
 * city's, from the Census Bureau.
 *
 * The country's list is seeded whole (`pnpm area:seed`, `metro-areas.ts`);
 * this is for one that is not on it.
 */
export async function addArea(
  sb: TourDb,
  input: { name: string; state: string; core: string },
): Promise<{ id: string; slug: string } | { error: string; message: string }> {
  const name = input.name.trim();
  const core = input.core.trim();
  const state = input.state.trim().toUpperCase();
  if (!name || !core || !/^[A-Z]{2}$/.test(state)) {
    return { error: 'bad_input', message: "An area's name, a two-letter state and its core city." };
  }
  const slug = citySlug(name, state);
  const { data: existing } = await sb
    .from('metro_areas')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();
  if (existing) return { error: 'exists', message: `${slug} is already there.` };
  const [st] = await tiger(80, `where=${encodeURIComponent(`STUSAB='${state}'`)}&outFields=GEOID`);
  if (!st) return { error: 'no_state', message: `No state ${state}.` };
  const [place] = await tiger(
    28,
    `where=${encodeURIComponent(`BASENAME='${core.replace(/'/g, "''")}' AND STATE='${st.attributes.GEOID}'`)}&outFields=INTPTLAT,INTPTLON`,
  );
  if (!place) {
    return {
      error: 'not_a_city',
      message: `The Census Bureau lists no incorporated place named ${core} in ${state}.`,
    };
  }
  const { data, error } = (await sb
    .from('metro_areas')
    .insert({
      slug,
      name,
      state,
      states: [state],
      core_city: core,
      lat: Number(place.attributes.INTPTLAT),
      lng: Number(place.attributes.INTPTLON),
      status: 'inactive',
    })
    .select('id, slug')
    .single()) as { data: { id: string; slug: string } | null; error: { message: string } | null };
  if (error || !data) return { error: 'insert_failed', message: error?.message ?? 'no row' };
  return data;
}
