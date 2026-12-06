/**
 * Where a city sits (phase714): its limits, the places its page already times
 * a drive to, and the cities next to it — the Region level of the map on the
 * page after a city's film.
 *
 * Owner 2026-12-06, on taking the community's page to a city: 「highlights应该
 * 是在城市范围」 and 「地图上也应该显示和临近重要地方的地理关系」. A community's
 * map answers "what is within a few miles"; a city's has to say first where
 * the city is — how far downtown, the airport and the job centres are — and
 * only then what is in it.
 *
 * Nothing here is researched anew: the drive times are the page's own
 * (`cities.profile.gettingAround`), and the limits are the row's `boundary`.
 * Pure, so it is tested without a database.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RegionAnchor extends LatLng {
  name: string;
  miles?: number;
  /** Clear roads to rush hour, as the page prints them. */
  minutes?: { min: number; max: number };
}

export interface CityRegion {
  /** The city limits, one ring. Absent when the row holds none. */
  limits?: LatLng[];
  anchors: RegionAnchor[];
  neighbours: Array<LatLng & { name: string }>;
}

/**
 * Where the places `gettingAround` names are. A row whose name is not here —
 * a road ("Georgia 400", "I-85 · Lawrenceville-Suwanee Rd") — has no point and
 * is not drawn; the page still lists it.
 */
const ANCHOR_POINTS: Record<string, LatLng> = {
  'downtown atlanta': { lat: 33.749, lng: -84.388 },
  'hartsfield-jackson': { lat: 33.6407, lng: -84.4277 },
  buckhead: { lat: 33.8487, lng: -84.3733 },
  'perimeter center': { lat: 33.9235, lng: -84.3414 },
  'marta doraville': { lat: 33.9026, lng: -84.2803 },
  'marta north springs': { lat: 33.9447, lng: -84.3571 },
  'mall of georgia': { lat: 34.0656, lng: -83.9843 },
  gainesville: { lat: 34.2979, lng: -83.8241 },
  alpharetta: { lat: 34.0754, lng: -84.2941 },
  'alpharetta (avalon)': { lat: 34.0705, lng: -84.2747 },
  'peachtree corners': { lat: 33.9699, lng: -84.2215 },
};

/** "Downtown Atlanta · 33 mi" with its minutes → a point on the map. PURE. */
export function regionAnchors(gettingAround: unknown): RegionAnchor[] {
  if (!Array.isArray(gettingAround)) return [];
  const out: RegionAnchor[] = [];
  for (const row of gettingAround as Array<{ label?: unknown; minutes?: unknown } | null>) {
    if (typeof row?.label !== 'string') continue;
    const [name, rest] = row.label.split(' · ');
    const at = ANCHOR_POINTS[(name ?? '').trim().toLowerCase()];
    if (!name || !at) continue;
    const miles = Number(/^(\d+(?:\.\d+)?) mi$/.exec((rest ?? '').trim())?.[1]);
    const m = row.minutes as { min?: unknown; max?: unknown } | null | undefined;
    out.push({
      name: name.trim(),
      ...at,
      ...(Number.isFinite(miles) ? { miles } : {}),
      ...(typeof m?.min === 'number' && typeof m.max === 'number'
        ? { minutes: { min: m.min, max: m.max } }
        : {}),
    });
  }
  return out;
}

/** The outer rings of a GeoJSON Polygon / MultiPolygon as [lng, lat] pairs. PURE. */
function outerRings(boundary: unknown): number[][][] {
  const g = boundary as { type?: unknown; coordinates?: unknown } | null | undefined;
  const ok = (ring: unknown): ring is number[][] =>
    Array.isArray(ring) &&
    ring.length >= 4 &&
    ring.every((p) => Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number');
  if (g?.type === 'Polygon' && Array.isArray(g.coordinates)) {
    return ok(g.coordinates[0]) ? [g.coordinates[0]] : [];
  }
  if (g?.type === 'MultiPolygon' && Array.isArray(g.coordinates)) {
    return g.coordinates.flatMap((poly) => (Array.isArray(poly) && ok(poly[0]) ? [poly[0]] : []));
  }
  return [];
}

function inRing(at: LatLng, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i] as [number, number];
    const [xj, yj] = ring[j] as [number, number];
    if (yi > at.lat !== yj > at.lat && at.lng < ((xj - xi) * (at.lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Is the point inside the city? Null when the row holds no limits — the
 * caller then keeps what it has rather than dropping everything. Holes (an
 * unincorporated island) are not read: a place in one is listed. PURE.
 */
export function insideLimits(boundary: unknown, at: LatLng): boolean | null {
  const rings = outerRings(boundary);
  if (rings.length === 0) return null;
  return rings.some((ring) => inRing(at, ring));
}

/** A ring a phone can draw: the largest one, thinned to about `max` points. PURE. */
export function limitsRing(boundary: unknown, max = 240): LatLng[] | undefined {
  const rings = outerRings(boundary);
  const ring = rings.sort((a, b) => b.length - a.length)[0];
  if (!ring) return undefined;
  const step = Math.max(1, Math.ceil(ring.length / max));
  return ring
    .filter((_, i) => i % step === 0 || i === ring.length - 1)
    .map(([lng, lat]) => ({ lat: lat as number, lng: lng as number }));
}

const MILE_M = 1609.344;
/** A city farther than this is not "next to" this one. */
const NEIGHBOUR_MAX_M = 20 * MILE_M;
const NEIGHBOUR_MAX = 8;

function metres(a: LatLng, b: LatLng): number {
  const dy = (a.lat - b.lat) * 110_540;
  const dx = (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
}

/** The other cities near this one, nearest first. PURE. */
export function neighbourCities(
  home: LatLng,
  cities: ReadonlyArray<{ name: string; lat: number | null; lng: number | null }>,
): CityRegion['neighbours'] {
  return cities
    .flatMap((c) =>
      c.lat != null && c.lng != null ? [{ name: c.name, lat: c.lat, lng: c.lng }] : [],
    )
    .map((c) => ({ c, d: metres(home, c) }))
    .filter(({ d }) => d > 500 && d <= NEIGHBOUR_MAX_M)
    .sort((a, b) => a.d - b.d)
    .slice(0, NEIGHBOUR_MAX)
    .map(({ c }) => c);
}
