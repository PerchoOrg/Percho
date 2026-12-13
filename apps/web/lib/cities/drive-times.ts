/**
 * A city's drive to a place, off-peak and at rush hour, from Google's Routes
 * service (phase865). Owner 2026-12-09, on Roswell's card printing two
 * figures where the hand-made cities print three: 「c」 — measure the traffic,
 * neither print the free-flow minutes nor scale them by the other cities'.
 *
 * Off-peak is a Tuesday leaving at 10:00, rush the same Tuesday at 08:00, both
 * the city's own time and Google's typical traffic for that hour. Tried on
 * the hand-made cities first: 10:00 read 44 / 48 / 34 min where their pages
 * say 45 / 48 / 39, and 08:00 read 66 / 53 where they say 65 / 53.
 *
 * Two calls a place, four places a Georgia city: at the traffic-aware price,
 * at most about twelve cents a city.
 */
import { recordPlaces } from '@/lib/poi/google-places';

const ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const TIMEOUT_MS = 20_000;
const TUESDAY = 2;
const OFF_PEAK_HOUR = 10;
const RUSH_HOUR = 8;

export interface DriveTimes {
  /** Minutes leaving at the off-peak hour. */
  min: number;
  /** Minutes leaving at the rush hour. */
  max: number;
  miles: number;
}

type LatLng = { lat: number; lng: number };

/** Minutes `zone` is ahead of UTC at `at` (negative west of Greenwich). PURE. */
function zoneOffsetMinutes(at: Date, zone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(at);
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'));
  return Math.round((local - at.getTime()) / 60_000);
}

/**
 * The next `weekday` (0 = Sunday) at `hour` o'clock in `zone`, at least a day
 * after `now` — the service answers only for a time still to come. PURE.
 */
export function nextWeekdayAt(now: Date, zone: string, weekday: number, hour: number): Date {
  const earliest = now.getTime() + 24 * 3600_000;
  const local = new Date(now.getTime() + zoneOffsetMinutes(now, zone) * 60_000);
  let ahead = (weekday - local.getUTCDay() + 7) % 7;
  for (;;) {
    const wall = Date.UTC(
      local.getUTCFullYear(),
      local.getUTCMonth(),
      local.getUTCDate() + ahead,
      hour,
    );
    const at = wall - zoneOffsetMinutes(new Date(wall), zone) * 60_000;
    if (at >= earliest) return new Date(at);
    ahead += 7;
  }
}

async function route(
  from: LatLng,
  to: LatLng,
  departure: Date,
  key: string,
): Promise<{ seconds: number; metres: number }> {
  const point = (p: LatLng) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });
  recordPlaces('ComputeRoutes');
  const res = await fetch(ROUTES_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters',
    },
    body: JSON.stringify({
      origin: point(from),
      destination: point(to),
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_AWARE_OPTIMAL',
      departureTime: departure.toISOString(),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Routes ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = (await res.json()) as {
    routes?: Array<{ duration?: string; distanceMeters?: number }>;
  };
  const r = body.routes?.[0];
  const seconds = Number.parseInt(r?.duration ?? '', 10);
  if (!r?.distanceMeters || !Number.isFinite(seconds)) throw new Error('Routes: no route');
  return { seconds, metres: r.distanceMeters };
}

/** The drive from `from` to `to`, off-peak and at rush, in `zone`'s hours. */
export async function driveTimes(
  from: LatLng,
  to: LatLng,
  zone: string,
  now = new Date(),
): Promise<DriveTimes> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) throw new Error('GOOGLE_PLACES_API_KEY not set');
  const [quiet, rush] = await Promise.all([
    route(from, to, nextWeekdayAt(now, zone, TUESDAY, OFF_PEAK_HOUR), key),
    route(from, to, nextWeekdayAt(now, zone, TUESDAY, RUSH_HOUR), key),
  ]);
  return {
    min: Math.round(quiet.seconds / 60),
    max: Math.max(Math.round(rush.seconds / 60), Math.round(quiet.seconds / 60)),
    miles: Math.round(quiet.metres / 1609.344),
  };
}

/** "~37 min · 55 at rush" — the hand-made cities' wording. PURE. */
export function driveValue(d: Pick<DriveTimes, 'min' | 'max'>): string {
  return `~${d.min} min · ${d.max} at rush`;
}
