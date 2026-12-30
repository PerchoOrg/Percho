/**
 * Which police force serves a community, kept in `community_page_data` (kind
 * `police`) for the Crime section of its page (phase1563; the rule and why
 * are in `lib/communities/police.ts`).
 *
 * The Census Bureau's own map (TIGERweb, free, no key) says whose limits the
 * community's point lies in and which county; `data/police-forces.json`, from
 * the FBI's list of agencies, says which cities and counties have a force.
 *
 *   pnpm --filter @percho/web community:police windward edinburgh
 *   pnpm --filter @percho/web community:police --missing     # every community with a film and none kept
 *
 * Re-running a slug replaces its entry. The page reads it as it is asked for:
 * no profile is rebuilt.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { openPageData } from '../../apps/web/lib/communities/page-data.js';
import { type PoliceFacts, forceAt } from '../../apps/web/lib/communities/police.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';

const TIGER = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb';
const PLACES = 'Places_CouSub_ConCity_SubMCD/MapServer/4';
const COUNTIES = 'State_County/MapServer/1';
const AT_ONCE = 6;
const ARGS = process.argv.slice(2);
const MISSING = ARGS.includes('--missing');
const SLUGS = ARGS.filter((a) => !a.startsWith('--'));

/** The name of the area of a layer that a point lies in. */
async function nameAt(layer: string, lat: number, lng: number): Promise<string | undefined> {
  const query = new URLSearchParams({
    geometry: `${lng},${lat}`,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'BASENAME',
    returnGeometry: 'false',
    f: 'json',
  });
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`${TIGER}/${layer}/query?${query}`, {
      signal: AbortSignal.timeout(20_000),
    }).catch(() => undefined);
    const body = res?.ok
      ? ((await res.json().catch(() => null)) as {
          features?: Array<{ attributes: { BASENAME: string } }>;
        } | null)
      : null;
    // An error comes as a 200 without `features`: not the same as "in none".
    if (body?.features) return body.features[0]?.attributes.BASENAME;
  }
  throw new Error(`TIGERweb gave no answer for ${lat},${lng}`);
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

  interface Row {
    slug: string;
    state: string;
    lat: number | null;
    lng: number | null;
  }
  const rows: Row[] = [];
  if (MISSING) {
    const films = (await readAllPages((from, to) =>
      sb
        .from('tour_assemblies')
        .select('id, communities!inner(slug, state, lat, lng, status)')
        .eq('status', 'ready')
        .not('cf_stream_uid', 'is', null)
        .eq('communities.status', 'active')
        .order('id')
        .range(from, to),
    )) as unknown as Array<{ communities: Row }>;
    const seen = new Map(films.map((f) => [f.communities.slug, f.communities]));
    rows.push(...[...seen.values()].filter((r) => !kept.communities[r.slug]));
  } else {
    const { data, error } = await sb
      .from('communities')
      .select('slug, state, lat, lng')
      .in('slug', SLUGS);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as Row[]));
  }

  let none = 0;
  const queue = [...rows];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let r = queue.pop(); r; r = queue.pop()) {
        if (r.lat === null || r.lng === null) continue;
        const [city, county] = await Promise.all([
          nameAt(PLACES, r.lat, r.lng),
          nameAt(COUNTIES, r.lat, r.lng),
        ]);
        const force = county ? forceAt({ city, county, state: r.state }, forces) : null;
        if (force) kept.communities[r.slug] = force;
        else {
          none += 1;
          delete kept.communities[r.slug];
        }
        if (rows.length <= 20) console.log(`  ${r.slug}: ${JSON.stringify(force)}`);
      }
    }),
  );
  const { written, removed } = await kept.save();
  console.log(
    `${rows.length} looked up, ${written} written, ${removed} removed, ${none} with no force listed`,
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
