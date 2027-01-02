/**
 * How many people the census counts in each ZIP code, for the cities whose
 * addresses use it (`population.ts`). From Census Reporter, without a key.
 * Out of `scripts/admin/build-city-population.ts` since phase1690, when the
 * page of a city with no film began to count its people the same way.
 */
import { FIVE_YEAR } from './census';

const REPORTER = `https://api.censusreporter.org/1.0/data/show/${FIVE_YEAR}`;
const HEADERS = { 'User-Agent': 'PerchoBot/1.0 (+https://www.percho.co)' };
/** ZIPs asked of the census at once. */
const ZIP_BATCH = 50;
/** It turns a caller away for some minutes at a time, and says how long. */
const TURNED_AWAY = 6;

async function ask(ids: readonly string[]): Promise<Response> {
  for (let waits = 0; ; waits++) {
    const res = await fetch(`${REPORTER}?table_ids=B01003&geo_ids=${ids.join(',')}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(30_000),
    });
    if (res.status !== 429 || waits >= TURNED_AWAY) return res;
    const told = Number(res.headers.get('retry-after')) || 20;
    await new Promise((wait) => setTimeout(wait, Math.min(told, 600) * 1000));
  }
}

/**
 * Each ZIP's people, from the census's five-year release. A ZIP with no
 * census area of its own (a post-office-box ZIP: 30006) fails the whole ask,
 * and the answer names it — it is dropped and the rest asked again.
 */
export async function zipPeople(
  zips: readonly string[],
): Promise<{ people: Map<string, number>; release: string }> {
  const people = new Map<string, number>();
  let release = '';
  for (let i = 0; i < zips.length; i += ZIP_BATCH) {
    let ids = zips.slice(i, i + ZIP_BATCH).map((z) => `86000US${z}`);
    let res = await ask(ids);
    for (let tries = 0; res.status === 400 && tries < 9 && ids.length > 0; tries++) {
      const missing = new Set(
        ((await res.json()) as { error?: string }).error?.match(/86000US\d{5}/g) ?? [],
      );
      if (missing.size === 0) break;
      console.error(`[zip-people] no census area for ${[...missing].join(', ')}`);
      ids = ids.filter((id) => !missing.has(id));
      res = await ask(ids);
    }
    if (!res.ok) throw new Error(`census ${res.status} for ${ids[0]}…`);
    const body = (await res.json()) as {
      release?: { years?: string };
      data?: Record<string, { B01003?: { estimate?: { B01003001?: number } } }>;
    };
    release = body.release?.years ? `ACS ${body.release.years.replace('-', '–')}` : release;
    for (const [geo, value] of Object.entries(body.data ?? {})) {
      const n = value.B01003?.estimate?.B01003001;
      if (typeof n === 'number' && n > 0) people.set(geo.replace('86000US', ''), n);
    }
  }
  return { people, release };
}
