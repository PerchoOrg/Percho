/**
 * Where a community sits, read off the map (phase1382, a file of its own since
 * phase1416): its county, the limits of the cities round it
 * (`cities.boundary`), how far their centres are and which way. Nothing is
 * asked of a model and nothing is bought.
 *
 * A film's writer is given it as a few facts among the community's own, in a
 * new film (`plan.ts`) and in one told again (`retell.ts`) alike. Until
 * phase1416 a new film had it from its research (`sits`, `farther`), and one
 * researched before the ask had those said nothing of where it is. Owner
 * 2026-12-28: 「关于第一句位置的描述 … 对于新的也应该自动生效」.
 */
import { insideLimits } from '@/lib/cities/region';
import { haversineMeters } from '@/lib/geo/distance';
import type { PlacedByCode } from '../tour-orchestrator/opening-where';
import { type RunRow, type TourDb, saveStep } from './shared';

const MILE_M = 1609.34;

/** A city this far off says nothing of where a community sits. */
const NEAR_M = 20 * MILE_M;
/** Cities named to the writer: the nearest, and the address's own when that is another. */
const NEAR_MAX = 3;

const SIDES = [
  'north',
  'northeast',
  'east',
  'southeast',
  'south',
  'southwest',
  'west',
  'northwest',
] as const;

/** Which way `to` lies from `from`, in eight. PURE. */
export function sideOf(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): (typeof SIDES)[number] {
  const east = (to.lng - from.lng) * Math.cos((from.lat * Math.PI) / 180);
  const north = to.lat - from.lat;
  const degrees = ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
  return SIDES[Math.floor((degrees + 22.5) / 45) % 8] as (typeof SIDES)[number];
}

type City = { name: string; lat: number; lng: number; boundary: unknown };

/**
 * The cities to name: the nearest by its centre, then the address's own, then
 * the next nearest — never more than `NEAR_MAX`, none past `NEAR_M`. PURE.
 */
export function citiesToName(
  centre: { lat: number; lng: number },
  addressCity: string | null,
  cities: readonly Pick<City, 'name' | 'lat' | 'lng'>[],
): Array<Pick<City, 'name' | 'lat' | 'lng'>> {
  const near = cities
    .map((c) => ({ c, m: haversineMeters(centre, c) }))
    .filter((x) => x.m <= NEAR_M)
    .sort((a, b) => a.m - b.m)
    .map((x) => x.c);
  const own = near.find((c) => c.name === addressCity);
  const picked = [near[0], own, ...near.slice(1)].filter(
    (c, i, all): c is Pick<City, 'name' | 'lat' | 'lng'> => !!c && all.indexOf(c) === i,
  );
  return picked.slice(0, NEAR_MAX);
}

/** Where a community lies by coordinates: its county, whose limits hold it, the cities near. */
export async function placedByCode(sb: TourDb, communityId: string): Promise<PlacedByCode | null> {
  const { data: c } = (await sb
    .from('communities')
    .select('city, county, state, lat, lng')
    .eq('id', communityId)
    .maybeSingle()) as {
    data: {
      city: string | null;
      county: string | null;
      state: string | null;
      lat: number | null;
      lng: number | null;
    } | null;
  };
  if (!c?.lat || !c.lng || !c.state) return null;
  const centre = { lat: c.lat, lng: c.lng };
  const { data: all } = (await sb
    .from('cities')
    .select('name, lat, lng')
    .eq('state', c.state)
    .not('lat', 'is', null)) as { data: Array<Pick<City, 'name' | 'lat' | 'lng'>> | null };
  const cities = all ?? [];
  const named = citiesToName(centre, c.city, cities);
  // Limits are read for the address's city and the few nearest only: a state's are megabytes.
  const close = cities
    .map((x) => ({ x, m: haversineMeters(centre, x) }))
    .sort((a, b) => a.m - b.m)
    .slice(0, 6)
    .map((p) => p.x.name);
  const { data: limits } = (await sb
    .from('cities')
    .select('name, boundary')
    .eq('state', c.state)
    .in('name', [...new Set([...close, ...(c.city ? [c.city] : [])])])) as {
    data: Array<Pick<City, 'name' | 'boundary'>> | null;
  };
  const holds = (name: string) => {
    const row = (limits ?? []).find((l) => l.name === name);
    return row ? insideLimits(row.boundary, centre) : null;
  };
  return {
    county: c.county?.replace(/\s+County$/i, '') ?? null,
    addressCity: c.city,
    insideAddressCity: c.city ? holds(c.city) : null,
    insideOther: close.find((name) => name !== c.city && holds(name) === true) ?? null,
    near: named.map((n) => ({
      name: n.name,
      side: sideOf(centre, n),
      // As the crow flies: the free router turned away every second call of twenty.
      miles: Math.max(1, Math.round(haversineMeters(centre, n) / MILE_M)),
    })),
  };
}

/** Miles by road from the centre to each point, in their order (OpenStreetMap's car router, free). */
export async function roadMiles(
  centre: { lat: number; lng: number },
  points: readonly { lat: number; lng: number }[],
): Promise<Array<number | null>> {
  const path = [centre, ...points].map((p) => `${p.lng},${p.lat}`).join(';');
  const ask = () =>
    fetch(
      `https://routing.openstreetmap.de/routed-car/table/v1/driving/${path}?sources=0&annotations=distance`,
      { headers: { 'user-agent': 'percho/1.0' }, signal: AbortSignal.timeout(30_000) },
    );
  try {
    // The free router turns a second caller away for a moment (429), or drops
    // the call: up to three more times, each a little later.
    let res: Response | null = null;
    for (let tries = 0; tries < 4; tries++) {
      if (tries) await new Promise((done) => setTimeout(done, 3000 * tries));
      res = await ask().catch(() => null);
      if (res && res.status !== 429) break;
    }
    if (!res?.ok) throw new Error(`the router answered ${res?.status ?? 'nothing'}`);
    const table = (await res.json()) as { distances?: Array<Array<number | null>> };
    return points.map((_, i) => {
      const metres = table.distances?.[0]?.[i + 1];
      return typeof metres === 'number' ? Math.max(1, Math.round(metres / MILE_M)) : null;
    });
  } catch (err) {
    // `whereFacts` says them in a straight line instead.
    console.warn('[where-it-sits] no miles by road', { error: (err as Error).message });
    return points.map(() => null);
  }
}

/** A big city past this says nothing of where a community sits. */
const BIG_CITY_M = 100 * MILE_M;

/**
 * Where a community sits, as facts a film may tell (phase1382): how far the
 * centres of the cities round it are, by road, and which way; the big city of
 * its area the same; its county, and whose limits hold it. Nothing is asked of
 * a model. Where the free router gives no miles they are in a straight line,
 * and the fact says so.
 */
export async function whereFacts(sb: TourDb, communityId: string): Promise<string[]> {
  const placed = await placedByCode(sb, communityId);
  if (!placed) return [];
  const { data: c } = (await sb
    .from('communities')
    .select('state, lat, lng')
    .eq('id', communityId)
    .maybeSingle()) as { data: { state: string; lat: number; lng: number } | null };
  if (!c) return [];
  const centre = { lat: c.lat, lng: c.lng };
  const [{ data: metros }, { data: all }] = await Promise.all([
    sb
      .from('metro_areas')
      .select('core_city, state')
      .not('core_city', 'is', null)
      .not('population', 'is', null)
      .order('population', { ascending: false })
      .limit(200),
    sb.from('cities').select('name, state, lat, lng').not('lat', 'is', null),
  ]);
  const cities = (all ?? []) as Array<{ name: string; state: string; lat: number; lng: number }>;
  const big = (metros ?? [])
    .flatMap((m) => cities.filter((city) => city.name === m.core_city && city.state === m.state))
    .find((city) => haversineMeters(centre, city) <= BIG_CITY_M);
  const near = placed.near.flatMap((n) => {
    const at = cities.find((city) => city.name === n.name && city.state === c.state);
    return at ? [at] : [];
  });
  const told = [...near, ...(big && !near.some((n) => n.name === big.name) ? [big] : [])];
  const road = told.length ? await roadMiles(centre, told) : [];
  const facts = told.map((city, i) => {
    const miles = road[i] ?? Math.max(1, Math.round(haversineMeters(centre, city) / MILE_M));
    return `Downtown ${city.name}${city.name === placed.addressCity ? ', the city in its address,' : ''} lies about ${miles} mile${miles === 1 ? '' : 's'} ${road[i] == null ? 'in a straight line' : 'by road'} to the ${sideOf(centre, city)}.`;
  });
  if (placed.county) {
    const city = placed.addressCity;
    facts.push(
      `It is in ${placed.county} County${
        city && placed.insideAddressCity === true
          ? `, inside ${city}'s city limits`
          : city && placed.insideAddressCity === false
            ? `, outside ${city}'s city limits${placed.insideOther ? ` and inside ${placed.insideOther}'s` : ''}`
            : ''
      }.`,
    );
  }
  return facts;
}

/**
 * The same for a run's film, kept on the run once read: the free router answers
 * one caller at a time, so a batch reads them before it tells, and a send-back
 * tells from the same.
 */
export async function whereFactsOf(sb: TourDb, run: RunRow): Promise<string[]> {
  const kept = (run.step_results.where_facts as { facts?: string[] } | undefined)?.facts;
  if (kept) return kept;
  const facts = await whereFacts(sb, run.entity_id);
  await saveStep(sb, run, 'where_facts', { facts });
  return facts;
}
