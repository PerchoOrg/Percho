import { appendFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
/**
 * Google Places API (New) client — server-side only.
 *
 * Docs: https://developers.google.com/maps/documentation/places/web-service/
 *
 * v0 covers `places:searchNearby`, `places:searchText`, and photo media
 * fetching. Directions and Street View live in sibling modules so each API's
 * quota/billing surface stays isolated.
 *
 * All calls use POST + X-Goog-FieldMask to keep the response tight (Google
 * bills per field-mask category). Never call without a mask — omitting it
 * returns *every* field and jumps the cost bracket.
 */

const PLACES_BASE = 'https://places.googleapis.com/v1';

/**
 * Google Places `type` values for each buyer-persona bucket. Used by
 * `discoverPoisForListing` to fan out one nearbySearch per type and to
 * assign a POI to a bucket based on its `primaryType`.
 *
 * Photo-tier notes (see chat 2026-07-15 for scoring):
 *  - S+A: bucket has enough Places photos to auto-compose videos
 *  - B  : bucket needs sub-type filtering (e.g. daily_errands = grocery only)
 *  - C  : bucket uses alternate data source (info card / Mapbox); we still
 *         index POIs so we can render distance/name, we just don't try to
 *         make a photo video for them
 *
 * `asian_community` and `work_hubs` don't map cleanly to Places types — they
 * need Text Search ("chinese school", "wework"), not yet wired up.
 * For now `BUCKET_PLACES_TYPES[bucket] = []` means the discover fanout
 * skips that bucket automatically.
 */
const BUCKET_PLACES_TYPES: Record<string, readonly string[]> = {
  schools: ['school', 'primary_school', 'secondary_school'],
  dining: ['restaurant', 'cafe', 'bakery'],
  nightlife: ['bar', 'night_club', 'movie_theater'],
  shopping: ['shopping_mall', 'department_store', 'clothing_store'],
  outdoor: ['park', 'campground', 'tourist_attraction'],
  fitness: ['gym', 'spa'],
  kids: ['amusement_park', 'aquarium', 'zoo', 'library'],
  asian_community: [], // Text Search follow-up
  daily_errands: ['supermarket', 'grocery_store', 'pharmacy'],
  // Empty on purpose, not "not yet wired up". Places of worship are excluded
  // from every generated tour (fair-housing policy, owner 2026-08-19 — see
  // religious-content.ts). Leaving the types here would have the discover
  // fanout keep returning them for the resolve firewall to throw away, one
  // paid Places call at a time.
  faith: [],
  work_hubs: [], // Text Search follow-up (WeWork / Regus / office parks)
  healthcare: ['hospital', 'doctor'],
  pets: ['veterinary_care', 'pet_store'],
  transit: ['subway_station', 'train_station', 'transit_station', 'airport'],
};

/**
 * Reverse index: Google `type` -> bucket. First bucket wins if a type maps
 * to more than one (Places returns types[] with the most specific first).
 */
export const PLACES_TYPE_TO_BUCKET: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const [bucket, types] of Object.entries(BUCKET_PLACES_TYPES)) {
    for (const t of types) if (!map[t]) map[t] = bucket;
  }
  return map;
})();

/** Union of every Places type across every bucket — the default fanout. */
export const DEFAULT_INCLUDED_TYPES = Object.values(BUCKET_PLACES_TYPES)
  .flat()
  .filter((t, i, a) => a.indexOf(t) === i);

export type NearbySearchInput = {
  center: { lat: number; lng: number };
  /** meters, max 50000 per Google. */
  radius: number;
  includedTypes?: readonly string[];
  /** Max 20 per API call. */
  maxResultCount?: number;
};

export type PlaceResult = {
  id: string;
  displayName: { text: string; languageCode?: string };
  formattedAddress?: string;
  primaryType?: string;
  types?: string[];
  rating?: number;
  userRatingCount?: number;
  businessStatus?: string;
  location?: { latitude: number; longitude: number };
  photos?: Array<{
    name: string; // "places/{place_id}/photos/{photo_ref}"
    widthPx?: number;
    heightPx?: number;
    authorAttributions?: Array<{
      displayName?: string;
      uri?: string;
      photoUri?: string;
    }>;
  }>;
};

function apiKey(): string {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) throw new Error('GOOGLE_PLACES_API_KEY not set');
  return key;
}

/**
 * Every call here is made from inside a serial loop — the tour's photos step
 * walks its POIs one at a time — and none of them had a deadline, so one
 * connection that never answers stops the whole run with no error, no failed
 * status and nothing in the log. Apremont - Highcroft sat in `fetching_photos`
 * for four hours that way, twice (owner 2026-08-23).
 *
 * A slow answer is worth waiting for; a dead one is not. 20s for the JSON
 * calls, 60s for a photo binary — a 2400px JPEG is ~1.7 MB, well inside that
 * on any working connection.
 */
/**
 * One line per Google Maps call in a JSONL ledger on the Mac (phase1022.15 —
 * owner on Dec 11–13's $134.58 of Places, $75 of it Text Search: 「都做」).
 * Which step and which place made it: `PERCHO_STEP` / `PERCHO_PLACE`, set by
 * the tour runner. Never throws; nothing on Vercel or under tests.
 */
const PLACES_LEDGER =
  process.env.PERCHO_PLACES_LEDGER ?? join(homedir(), '.config', 'percho', 'places-ledger.jsonl');

export function recordPlaces(method: string): void {
  if (process.env.VERCEL || process.env.VITEST) return;
  try {
    mkdirSync(dirname(PLACES_LEDGER), { recursive: true });
    appendFileSync(
      PLACES_LEDGER,
      `${JSON.stringify({
        at: new Date().toISOString(),
        method,
        step: process.env.PERCHO_STEP ?? null,
        place: process.env.PERCHO_PLACE ?? null,
      })}\n`,
    );
  } catch {
    // no ledger on this machine
  }
}

const JSON_TIMEOUT_MS = 20_000;
const MEDIA_TIMEOUT_MS = 60_000;
/** Between the tries of a photo Google refuses for now: 75 s or more in all. */
const PHOTO_WAITS_S = [5, 10, 20, 40];

const NEARBY_FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.primaryType',
  'places.types',
  'places.rating',
  'places.userRatingCount',
  'places.businessStatus',
  'places.location',
  'places.photos',
].join(',');

export async function searchNearby(input: NearbySearchInput): Promise<PlaceResult[]> {
  const body = {
    includedTypes: [...(input.includedTypes ?? DEFAULT_INCLUDED_TYPES)],
    maxResultCount: Math.min(input.maxResultCount ?? 20, 20),
    locationRestriction: {
      circle: {
        center: { latitude: input.center.lat, longitude: input.center.lng },
        radius: input.radius,
      },
    },
  };

  recordPlaces('SearchNearby');
  const res = await fetch(`${PLACES_BASE}/places:searchNearby`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey(),
      'X-Goog-FieldMask': NEARBY_FIELD_MASK,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(JSON_TIMEOUT_MS),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Places searchNearby failed: ${res.status} ${err}`);
  }

  const data = (await res.json()) as { places?: PlaceResult[] };
  return data.places ?? [];
}

/**
 * Text-based place lookup. Used when we only have an address string and need
 * a Place ID for the listing itself (to seed the search center + build the
 * commute-anchor list).
 *
 * `bias` restricts the search to a circle around the community. It is a
 * stronger disambiguator than anything that can be put in the query string —
 * "Aberdeen" the subdivision and "Aberdeen" the Scottish city are the same
 * text, not the same place — and it lets a caller search a bare name instead
 * of guessing at a street address (owner 2026-08-17).
 */
export async function searchText(query: string, bias?: TextBias): Promise<PlaceResult[]> {
  recordPlaces('SearchText');
  // Same mask as nearby search. It used to request id / name / address /
  // location only, which quietly disabled two things that read the result:
  // `photo_count` fed scorePoi, so every agent-resolved POI scored 0 and
  // the ranking was meaningless; and the "not operational" firewall tested
  // a businessStatus that was never returned (owner 2026-08-17).
  return textSearch(query, NEARBY_FIELD_MASK, bias);
}

/**
 * The numbers alone of what `searchText` would answer, in its order. A mask of
 * `places.id` and nothing else is Text Search Essentials (IDs Only), which
 * Google lists as free without limit; one more field makes it 3.2¢ or 3.5¢.
 * Read by `findPlaces`.
 */
export async function searchTextIds(query: string, bias?: TextBias): Promise<string[]> {
  recordPlaces('SearchText (ids only)');
  return (await textSearch(query, 'places.id', bias)).map((p) => p.id);
}

export type TextBias = { center: { lat: number; lng: number }; radiusMeters: number };

async function textSearch(query: string, mask: string, bias?: TextBias): Promise<PlaceResult[]> {
  const res = await fetch(`${PLACES_BASE}/places:searchText`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey(),
      'X-Goog-FieldMask': mask,
    },
    body: JSON.stringify({
      textQuery: query,
      maxResultCount: 5,
      ...(bias
        ? {
            locationBias: {
              circle: {
                center: { latitude: bias.center.lat, longitude: bias.center.lng },
                // Places caps the bias radius at 50 km.
                radius: Math.min(bias.radiusMeters, 50_000),
              },
            },
          }
        : {}),
    }),
    signal: AbortSignal.timeout(JSON_TIMEOUT_MS),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Places searchText failed: ${res.status} ${err}`);
  }
  const data = (await res.json()) as { places?: PlaceResult[] };
  return data.places ?? [];
}

/**
 * Where a typed place name is, for an agent's Spotlight (phase448): the first
 * Text Search hit's point inside a rectangle. The mask asks for the location
 * and name only — the cheapest tier that carries a location — because nothing
 * else of the place is used.
 */
export async function locateText(
  query: string,
  within: { low: { lat: number; lng: number }; high: { lat: number; lng: number } },
): Promise<{ lat: number; lng: number; label: string } | null> {
  recordPlaces('SearchText (location only)');
  const res = await fetch(`${PLACES_BASE}/places:searchText`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey(),
      'X-Goog-FieldMask': 'places.location,places.displayName',
    },
    body: JSON.stringify({
      textQuery: query,
      maxResultCount: 1,
      // A hard limit, not a bias: biased to Atlanta, "Brookstone" still
      // answered with the one in Columbus (phase448.1).
      locationRestriction: {
        rectangle: {
          low: { latitude: within.low.lat, longitude: within.low.lng },
          high: { latitude: within.high.lat, longitude: within.high.lng },
        },
      },
    }),
    signal: AbortSignal.timeout(JSON_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Places searchText failed: ${res.status}`);
  const data = (await res.json()) as {
    places?: {
      location?: { latitude: number; longitude: number };
      displayName?: { text?: string };
    }[];
  };
  const hit = data.places?.[0];
  if (!hit?.location) return null;
  return {
    lat: hit.location.latitude,
    lng: hit.location.longitude,
    label: hit.displayName?.text ?? query,
  };
}

export type PhotoBlob = {
  bytes: Buffer;
  contentType: string;
};

/**
 * Fetch a single Place photo. Google returns a 302 to a signed googleusercontent
 * URL; `fetch` follows redirects by default, so we end up with the JPEG bytes.
 *
 * @param photoName e.g. "places/xxx/photos/yyy"
 * @param maxHeightPx clamp for cost (10..4800)
 */
/**
 * A place's own website, or null (phase837). Not in `NEARBY_FIELD_MASK`: it is
 * a pricier field and only the `schools` step needs it, for a school Google has
 * no photo of.
 */
export async function getPlaceWebsite(placeId: string): Promise<string | null> {
  recordPlaces('GetPlace (website)');
  const res = await fetch(`${PLACES_BASE}/places/${placeId}`, {
    headers: { 'X-Goog-Api-Key': apiKey(), 'X-Goog-FieldMask': 'websiteUri' },
    signal: AbortSignal.timeout(JSON_TIMEOUT_MS),
  });
  if (!res.ok) {
    console.error(
      `[places] website ${placeId} failed: ${res.status} ${(await res.text()).slice(0, 200)}`,
    );
    return null;
  }
  const body = (await res.json()) as { websiteUri?: string };
  return body.websiteUri ?? null;
}

/**
 * One place by id. Used to backfill `pois.raw_place` for rows created before
 * the resolve step carried it — the photo fetch reads its references out of
 * that column, so a row without it silently yields zero photos.
 */
export async function getPlaceDetails(placeId: string): Promise<PlaceResult | null> {
  // `/places/{id}` — PLACES_BASE stops at /v1, which is why the search calls
  // spell out `/places:searchText`. Without the `places/` segment this 404s,
  // and the old bare `return null` turned that into "this POI has no photos"
  // (2026-08-17: every backfilled POI came back empty and nothing said why).
  recordPlaces('GetPlace');
  const res = await fetch(`${PLACES_BASE}/places/${placeId}`, {
    headers: {
      'X-Goog-Api-Key': apiKey(),
      // Single-place mask: the same fields, without the `places.` prefix.
      'X-Goog-FieldMask': NEARBY_FIELD_MASK.replaceAll('places.', ''),
    },
    signal: AbortSignal.timeout(JSON_TIMEOUT_MS),
  });
  if (!res.ok) {
    // Loud: a silent null is indistinguishable from a real POI with no photos,
    // and the caller stores the result either way.
    console.error(
      `[places] details ${placeId} failed: ${res.status} ${(await res.text()).slice(0, 200)}`,
    );
    return null;
  }
  return (await res.json()) as PlaceResult;
}

export async function fetchPhotoBinary(
  photoName: string,
  opts: { maxHeightPx?: number; maxWidthPx?: number } = {},
): Promise<PhotoBlob> {
  const params = new URLSearchParams();
  if (opts.maxHeightPx) params.set('maxHeightPx', String(opts.maxHeightPx));
  if (opts.maxWidthPx) params.set('maxWidthPx', String(opts.maxWidthPx));
  // 2026-08-03: was 1200. Google returns ~1600x1200 at that clamp, but the
  // 1080 square feed card + ken-burns 4x SMOOTH upscale needs far more: the
  // pipeline was upscaling 1200px sources and producing visibly mushy bark /
  // foliage / signage. Source photos are typically 3000-4800px tall, so 2400
  // gets us a real 3200x2400 (~1.7MB) — sharp at 1080 with pan headroom, at
  // half the bytes of the 4800 clamp.
  if (!opts.maxHeightPx && !opts.maxWidthPx) params.set('maxHeightPx', '2400');

  const url = `${PLACES_BASE}/${photoName}/media?${params.toString()}`;
  recordPlaces('GetPhotoMedia');
  const ask = () =>
    fetch(url, {
      headers: { 'X-Goog-Api-Key': apiKey() },
      signal: AbortSignal.timeout(MEDIA_TIMEOUT_MS),
    });
  let res = await ask();
  // Its limit is by the minute, and a photo refused was never fetched again:
  // two area films at once lost fourteen (2026-12-28). Asked again until the
  // minute has turned (phase1474).
  for (const seconds of PHOTO_WAITS_S) {
    if (res.status !== 429) break;
    await new Promise((r) => setTimeout(r, seconds * (1000 + Math.random() * 500)));
    res = await ask();
  }

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Places photo fetch failed: ${res.status} ${err}`);
  }

  const bytes = Buffer.from(await res.arrayBuffer());
  return { bytes, contentType: res.headers.get('content-type') ?? 'image/jpeg' };
}

/**
 * Assign an intent bucket to a place by matching its `primaryType` (and
 * fallback `types[]`) against `BUCKET_PLACES_TYPES`. Returns `null` when
 * nothing matches — caller decides whether to drop the POI or bucket it as
 * "other".
 */
export function bucketByPlaceType(
  primaryType: string | null | undefined,
  types: string[] | null | undefined,
): string | null {
  if (primaryType && PLACES_TYPE_TO_BUCKET[primaryType]) {
    return PLACES_TYPE_TO_BUCKET[primaryType];
  }
  for (const t of types ?? []) {
    if (PLACES_TYPE_TO_BUCKET[t]) return PLACES_TYPE_TO_BUCKET[t];
  }
  return null;
}
