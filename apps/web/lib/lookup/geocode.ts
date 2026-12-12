/**
 * An address as a point (phase977) — Google's Geocoding API, the same Google
 * Maps Platform account and key the Places and Routes calls use
 * (`GOOGLE_PLACES_API_KEY`), about $5 per 1,000 answers.
 *
 * Only a house is an answer. A street, a ZIP or a city's centre would match
 * whatever community sits there, which is the wrong data the 250 m rule of
 * `match_community` exists to avoid — so anything coarser than an address
 * reads as "not found". Answers are held per instance for a day: a client's
 * link is looked up again when they ask about it again.
 */

const TIMEOUT_MS = 8_000;
const HOLD_MS = 24 * 60 * 60 * 1000;
const HOLD_MAX = 2_000;

/** Atlanta metro: where an address with no city or state is looked for first (a bias, not a limit). */
const BIAS_BOUNDS = '33.40,-85.00|34.60,-83.60';

export type GeocodedAddress = {
  /** "850 Lake Medlock Dr" */
  line: string;
  /** "850" and "Lake Medlock Dr" — the FMLS feed is asked by these. */
  number: string;
  route: string;
  zip: string | null;
  /** "Alpharetta, GA 30022" */
  place: string;
  /** The postal city Google names, "Alpharetta" — not always the legal one. */
  locality: string | null;
  state: string | null;
  lat: number;
  lng: number;
};

type GeocodeComponent = { long_name?: string; short_name?: string; types?: string[] };
type GeocodeResult = {
  types?: string[];
  address_components?: GeocodeComponent[];
  geometry?: { location?: { lat?: number; lng?: number }; location_type?: string };
};

/** The kinds of answer that are one house or one building. */
const HOUSE_TYPES = ['street_address', 'premise', 'subpremise'];

/** Google's JSON as an address; null for no answer or one coarser than a house. */
export function readGeocode(body: unknown): GeocodedAddress | null {
  if (typeof body !== 'object' || body === null) return null;
  const { status, results } = body as { status?: string; results?: GeocodeResult[] };
  if (status !== 'OK' || !Array.isArray(results)) return null;
  const r = results.find((x) => x.types?.some((t) => HOUSE_TYPES.includes(t)));
  const lat = r?.geometry?.location?.lat;
  const lng = r?.geometry?.location?.lng;
  if (!r || typeof lat !== 'number' || typeof lng !== 'number') return null;
  const part = (type: string, short = false) => {
    const c = r.address_components?.find((x) => x.types?.includes(type));
    return (short ? c?.short_name : c?.long_name) ?? null;
  };
  const number = part('street_number');
  const route = part('route', true);
  if (!number || !route) return null;
  const locality = part('locality') ?? part('sublocality') ?? part('neighborhood');
  const state = part('administrative_area_level_1', true);
  const zip = part('postal_code');
  const place = [locality, [state, zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return { line: `${number} ${route}`, number, route, zip, place, locality, state, lat, lng };
}

const held = new Map<string, { at: number; answer: GeocodedAddress | null }>();

export async function geocodeAddress(address: string): Promise<GeocodedAddress | null> {
  const key = address
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const hit = held.get(key);
  if (hit && Date.now() - hit.at < HOLD_MS) return hit.answer;

  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) throw new Error('GOOGLE_PLACES_API_KEY not set');
  const q = new URLSearchParams({
    address,
    components: 'country:US',
    bounds: BIAS_BOUNDS,
    key: apiKey,
  });
  const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${q.toString()}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`geocode: HTTP ${res.status}`);
  const body: unknown = await res.json();
  const status = (body as { status?: string }).status;
  if (status !== 'OK' && status !== 'ZERO_RESULTS') throw new Error(`geocode: ${status}`);
  const answer = readGeocode(body);
  if (held.size >= HOLD_MAX) held.clear();
  held.set(key, { at: Date.now(), answer });
  return answer;
}
