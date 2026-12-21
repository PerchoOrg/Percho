/**
 * Write `apps/web/lib/cities/city-population.json`: each city's people,
 * counted in the ZIP codes its addresses use (phase1113; owner off
 * `/demos/card-city-size-v1`: 「按你推荐的」).
 *
 * Two years of FMLS sales say which city each ZIP's addresses name (the same
 * reading the card's price is filed by, `cityPrices`); the census's ZIP
 * counts (Census Reporter, the latest ACS five-year release — no key) are
 * shared among those cities by their share of each ZIP's sales. What it
 * means and why is `apps/web/lib/cities/population.ts` (tested); this file
 * is the I/O.
 *
 * Fail-safe, as `build-community-facts.ts`: the feed must look like the live
 * dataset, a read with too few sales writes nothing, and a failed request
 * ends the run with the file untouched.
 *
 * Usage (repo-root .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 * BRIDGE_SERVER_TOKEN, BRIDGE_DATASET_ID):
 *   pnpm --filter @percho/web city:population           # read, print
 *   pnpm --filter @percho/web city:population --apply   # …and write the file
 *
 * The census counts change once a year (each December's ACS release); rerun
 * then, or when a city is added.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import {
  type AddressRow,
  type CityPeople,
  MIN_SHARE,
  type PopulationFile,
  cityPeopleFigure,
  limitsPeople,
  peopleByCity,
  zipCityCounts,
} from '../../apps/web/lib/cities/population.js';
import { BridgeClient } from '../../apps/web/lib/mls/bridge-client.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';

const APPLY = process.argv.includes('--apply');
const MONTHS = 24;
/** Two years of the live feed is ~140,000 sales. */
const MIN_CLOSED = 80_000;
const MIN_LIVE_ACTIVE = 10_000;
const WORKERS = 4;
/** One request every 220 ms is 273 a minute, under the feed's 334. */
const REQUEST_GAP_MS = 220;
const RESIDENTIAL = "PropertyType eq 'Residential'";
const SELECT = ['ListingKey', 'City', 'StateOrProvince', 'PostalCode'] as const;
/**
 * The census release asked for — the newest five-year one (each December,
 * bump it and rerun). "latest" would answer from a one-year release, which
 * has no ZIP counts.
 */
const RELEASE = 'acs2024_5yr';
const REPORTER = `https://api.censusreporter.org/1.0/data/show/${RELEASE}`;
const HEADERS = { 'User-Agent': 'PerchoBot/1.0 (+https://www.percho.co)' };
/** ZIPs asked of the census at once. */
const ZIP_BATCH = 50;

// Fill missing vars from .env.local (run from apps/web, as the usage says).
for (const p of ['../../.env.local', '.env.local']) {
  if (!existsSync(p)) continue;
  for (const m of readFileSync(p, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not found in .env.local');
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false } });
const bridge = new BridgeClient({ timeoutMs: 60_000 });
const OUT = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../apps/web/lib/cities/city-population.json',
);

let nextSlot = 0;
function pace(): Promise<void> {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + REQUEST_GAP_MS;
  return new Promise((resolve) => setTimeout(resolve, at - now));
}

/** The last `MONTHS` months and the one under way, each in two halves. */
function closedWindows(now: Date): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  for (let back = MONTHS; back >= 0; back--) {
    const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
    const next = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1));
    const month = first.toISOString().slice(0, 7);
    out.push(
      { from: `${month}-01`, to: `${month}-16` },
      { from: `${month}-16`, to: next.toISOString().slice(0, 10) },
    );
  }
  return out;
}

async function pooled<T, R>(items: T[], job: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      for (let i = next++; i < items.length; i = next++) {
        const item = items[i];
        if (item !== undefined) out[i] = await job(item);
      }
    }),
  );
  return out;
}

/**
 * Each ZIP's people, from the census's five-year release. A ZIP with no
 * census area of its own (a post-office-box ZIP: 30006) fails the whole ask,
 * and the answer names it — it is dropped and the rest asked again.
 */
async function zipPeople(
  zips: string[],
): Promise<{ people: Map<string, number>; release: string }> {
  const people = new Map<string, number>();
  let release = '';
  for (let i = 0; i < zips.length; i += ZIP_BATCH) {
    let ids = zips.slice(i, i + ZIP_BATCH).map((z) => `86000US${z}`);
    let res = await fetch(`${REPORTER}?table_ids=B01003&geo_ids=${ids.join(',')}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(30_000),
    });
    for (let tries = 0; res.status === 400 && tries < 3 && ids.length > 0; tries++) {
      const missing = new Set(
        ((await res.json()) as { error?: string }).error?.match(/86000US\d{5}/g) ?? [],
      );
      if (missing.size === 0) break;
      console.error(`[city-population] no census area for ${[...missing].join(', ')}`);
      ids = ids.filter((id) => !missing.has(id));
      res = await fetch(`${REPORTER}?table_ids=B01003&geo_ids=${ids.join(',')}`, {
        headers: HEADERS,
        signal: AbortSignal.timeout(30_000),
      });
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

async function main() {
  const probe = await bridge.listProperties(
    { raw: `StandardStatus eq 'Active' and ${RESIDENTIAL}` },
    1,
    0,
  );
  if ((probe['@odata.count'] ?? 0) < MIN_LIVE_ACTIVE) {
    console.error('[city-population] not the live dataset. Nothing built.');
    process.exit(1);
  }
  const windows = closedWindows(new Date());
  let done = 0;
  const closed = (
    await pooled(windows, async (w) => {
      const rows = await bridge.selectProperties<AddressRow>(
        {
          raw: `CloseDate ge ${w.from} and CloseDate lt ${w.to} and StandardStatus eq 'Closed' and ${RESIDENTIAL}`,
        },
        SELECT,
        pace,
      );
      done += 1;
      if (done % 10 === 0) console.error(`[city-population] ${done}/${windows.length} windows`);
      return rows;
    })
  ).flat();
  if (closed.length < MIN_CLOSED) {
    console.error(
      `[city-population] only ${closed.length} sales in ${MONTHS} months — nothing written.`,
    );
    process.exit(1);
  }

  const cities = await readAllPages<{
    slug: string;
    name: string;
    state: string;
    profile: { stats?: { label: string; value: string }[] } | null;
  }>((from, to) =>
    sb
      .from('cities')
      .select('slug, name, state, profile')
      .eq('status', 'active')
      .not('geo_unit_id', 'is', null)
      .order('id')
      .range(from, to),
  );
  const counts = zipCityCounts(closed);
  // Only the ZIPs some city of ours holds a share of are asked of the census.
  const keys = new Set(
    cities.map(
      (c) => `${(c.name ?? '').trim().toLowerCase()}|${(c.state ?? '').trim().toUpperCase()}`,
    ),
  );
  const asked = [...counts]
    .filter(([, byCity]) => {
      let total = 0;
      for (const n of byCity.values()) total += n;
      return [...byCity].some(([k, n]) => keys.has(k) && n / total >= MIN_SHARE);
    })
    .map(([zip]) => zip)
    .sort();
  const { people, release } = await zipPeople(asked);
  const byZip = peopleByCity(counts, people, cities);
  // The larger of the ZIP count and the city's own (`cityPeopleFigure`).
  const rows: Record<string, CityPeople> = {};
  for (const c of [...cities].sort((a, b) => a.slug.localeCompare(b.slug))) {
    const zip = byZip[c.slug];
    const limits = limitsPeople(c.profile?.stats, c.name);
    const figure = cityPeopleFigure(zip?.people, limits);
    if (!figure) continue;
    rows[c.slug] = {
      ...figure,
      ...(zip ? { byZip: zip.people, zips: zip.zips } : {}),
      ...(limits ? { limits } : {}),
    };
  }

  const file: PopulationFile = {
    release,
    computedAt: new Date().toISOString().slice(0, 10),
    cities: rows,
  };
  console.error(
    `[city-population] ${closed.length} sales; ${asked.length} ZIPs asked, ${people.size} counted (${release}); ` +
      `${Object.keys(rows).length} of ${cities.length} cities.`,
  );
  for (const [slug, row] of Object.entries(rows)) {
    console.error(
      `  ${slug.padEnd(28)} ${String(row.people).padStart(9)} ${row.basis.padEnd(6)}  ZIPs ${String(row.byZip ?? '-').padStart(7)}  limits ${row.limits ?? '-'}`,
    );
  }
  if (!APPLY) {
    console.error('[city-population] dry run — nothing written (pass --apply).');
    return;
  }
  writeFileSync(OUT, `${JSON.stringify(file, null, 2)}\n`);
  console.error(`[city-population] wrote ${OUT}`);
}

main().catch((err) => {
  console.error('[city-population] failed:', err);
  process.exit(1);
});
