/**
 * Where a community sits, for its film's script (phase1356): what its research
 * said the city in its address hides (`sits`), and the places it named farther
 * out (`farther`), each with its miles by road where the library holds it.
 *
 * Research's own miles are not used. Park Meadows' answer put Halcyon "7 mi"
 * away; by coordinates it is 3.3. A name the library does not hold is given to
 * the writer without a figure. Nothing is bought here: `resolve` does not look
 * these names up, since no picture of them is ever shown.
 */
import { haversineMeters } from '@/lib/geo/distance';
import { nameKey } from '../stored-places';
import type { WhereItSits } from '../tour-orchestrator/told-script';
import type { RunRow, TourDb } from './shared';

/** Past this a place of the same name is another town's. */
const REACH_M = 80_000;
const MILE_M = 1609.34;

/** `sits` and the names of `farther` in a run's research; null for one asked before v8. PURE. */
export function sitsOf(stepResults: unknown): { sits: string; farther: string[] } | null {
  const agents = (
    stepResults as { agent_research?: { agents?: Record<string, { parsed?: unknown } | null> } }
  )?.agent_research?.agents;
  for (const agent of Object.values(agents ?? {})) {
    const parsed = agent?.parsed as { sits?: unknown; farther?: unknown } | null | undefined;
    if (typeof parsed?.sits !== 'string' || !parsed.sits.trim()) continue;
    const farther = Array.isArray(parsed.farther)
      ? parsed.farther.flatMap((f) => {
          const name = (f as { name?: unknown } | null)?.name;
          return typeof name === 'string' && name.trim() ? [name.trim()] : [];
        })
      : [];
    return { sits: parsed.sits.trim(), farther };
  }
  return null;
}

type Held = { name: string; lat: number; lng: number };

/** The library's place of each name, the nearest of that name and none past the reach. PURE. */
export function heldByName(
  names: readonly string[],
  rows: readonly Held[],
  centre: { lat: number; lng: number },
): Map<string, Held> {
  const out = new Map<string, Held>();
  for (const name of names) {
    const best = rows
      .filter((r) => nameKey(r.name) === nameKey(name))
      .map((r) => ({ r, m: haversineMeters(centre, r) }))
      .sort((a, b) => a.m - b.m)[0];
    if (best && best.m <= REACH_M) out.set(name, best.r);
  }
  return out;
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
    // The names are still worth saying without a figure.
    console.warn('[where-it-sits] no miles by road', { error: (err as Error).message });
    return points.map(() => null);
  }
}

export async function whereItSits(sb: TourDb, run: RunRow): Promise<WhereItSits | null> {
  const said = sitsOf(run.step_results);
  if (!said) return null;
  const [{ data: centre }, { data: pois }] = await Promise.all([
    sb.from('communities').select('lat, lng').eq('id', run.entity_id).maybeSingle(),
    said.farther.length
      ? sb.from('pois').select('display_name, raw_place').in('display_name', said.farther)
      : Promise.resolve({ data: [] }),
  ]);
  if (!centre?.lat || !centre.lng) return { sits: said.sits, places: [] };
  const rows = (pois ?? []).flatMap((p) => {
    const at = (p.raw_place as { location?: { latitude?: number; longitude?: number } } | null)
      ?.location;
    return at?.latitude && at.longitude
      ? [{ name: p.display_name as string, lat: at.latitude, lng: at.longitude }]
      : [];
  });
  const held = heldByName(said.farther, rows, { lat: centre.lat, lng: centre.lng });
  const known = said.farther.filter((name) => held.has(name));
  const miles = known.length
    ? await roadMiles(
        { lat: centre.lat, lng: centre.lng },
        known.map((name) => held.get(name) as Held),
      )
    : [];
  return {
    sits: said.sits,
    places: said.farther.map((name) => ({
      name,
      miles: held.has(name) ? (miles[known.indexOf(name)] ?? null) : null,
    })),
  };
}
