/**
 * Which police force serves a community, kept in `community_page_data` (kind
 * `police`) for the Crime section of its page (phase1563; the rule and why
 * are in `lib/communities/police.ts`).
 *
 * The Census Bureau's own map (TIGERweb, free, no key) says whose limits the
 * community's point lies in and which county — read a state at a time
 * (phase1682), so every community is looked up in a minute;
 * `data/police-forces.json`, from the FBI's list of agencies, says which
 * cities and counties have a force.
 *
 *   pnpm --filter @percho/web community:police windward edinburgh
 *   pnpm --filter @percho/web community:police --missing     # every community with none kept
 *
 * Re-running a slug replaces its entry. The page reads it as it is asked for:
 * no profile is rebuilt.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { type CityLimits, cityOfPoint } from '../../apps/web/lib/communities/city-of-point.js';
import { openPageData, readPlaced } from '../../apps/web/lib/communities/page-data.js';
import { type PoliceFacts, forceAt } from '../../apps/web/lib/communities/police.js';

const TIGER = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb';
const PLACES = 'Places_CouSub_ConCity_SubMCD/MapServer/4';
const COUNTIES = 'State_County/MapServer/1';
/** The Census Bureau's codes of the states Percho has communities in. */
const STATE_CODES: Record<string, string> = {
  AL: '01',
  GA: '13',
  SC: '45',
  TN: '47',
  WA: '53',
};
const ARGS = process.argv.slice(2);
const MISSING = ARGS.includes('--missing');
const SLUGS = ARGS.filter((a) => !a.startsWith('--'));

/** A state's cities or counties with their limits, to some ten metres. */
async function limits(layer: string, state: string): Promise<CityLimits[]> {
  const query = new URLSearchParams({
    where: `STATE='${STATE_CODES[state] ?? ''}'`,
    outFields: 'BASENAME',
    outSR: '4326',
    maxAllowableOffset: '0.0001',
    geometryPrecision: '5',
    f: 'geojson',
  });
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`${TIGER}/${layer}/query?${query}`, {
      signal: AbortSignal.timeout(60_000),
    }).catch(() => undefined);
    const body = res?.ok
      ? ((await res.json().catch(() => null)) as {
          features?: Array<{
            properties: { BASENAME: string };
            geometry: CityLimits['boundary'];
          }>;
        } | null)
      : null;
    // An error comes as a 200 without `features`, and no state has no county.
    if (body?.features?.length) {
      return body.features.map((f) => ({
        name: f.properties.BASENAME,
        boundary: f.geometry,
      }));
    }
  }
  throw new Error(`TIGERweb gave no limits for ${state}`);
}

async function main() {
  if (SLUGS.length === 0 && !MISSING) {
    console.error('Usage: community:police <slug> [<slug> …] | --missing');
    process.exit(1);
  }
  const envPath = new URL('../../.env.local', import.meta.url);
  if (existsSync(envPath)) {
    for (const line of readFileSync(envPath, 'utf8').split('\n')) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (m?.[1] && m[2] !== undefined && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
    }
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  const sb = createClient(url, key, { auth: { persistSession: false } });

  const listed = JSON.parse(
    readFileSync(new URL('./data/police-forces.json', import.meta.url), 'utf8'),
  ) as { cities: string[]; counties: string[] };
  const forces = {
    cities: new Set(listed.cities),
    counties: new Set(listed.counties),
  };
  const kept = await openPageData<PoliceFacts>(sb, 'police');

  const placed = await readPlaced(sb, MISSING ? null : SLUGS);
  const rows = MISSING ? placed.filter((r) => !kept.communities[r.slug]) : placed;

  let none = 0;
  for (const state of new Set(rows.map((r) => r.state))) {
    const [cities, counties] = await Promise.all([limits(PLACES, state), limits(COUNTIES, state)]);
    for (const r of rows) {
      if (r.state !== state) continue;
      const county = cityOfPoint(r.lng, r.lat, counties);
      const city = cityOfPoint(r.lng, r.lat, cities) ?? undefined;
      const force = county ? forceAt({ city, county, state }, forces) : null;
      if (force) kept.communities[r.slug] = force;
      else {
        none += 1;
        delete kept.communities[r.slug];
      }
      if (rows.length <= 20) console.log(`  ${r.slug}: ${JSON.stringify(force)}`);
    }
  }
  const { written, removed } = await kept.save();
  console.log(
    `${rows.length} looked up, ${written} written, ${removed} removed, ${none} with no force listed`,
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
