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
 *   pnpm --filter @percho/web city:population --zips    # only which city each ZIP's addresses name
 *
 * `--zips` (phase1690) keeps what the two say of each ZIP in
 * `scripts/admin/data/zip-cities.json`, so the page of a city with no film
 * counts its people without asking either (`city:basics`), and writes nothing
 * else.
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
  type ZipCities,
  cityPeopleFigure,
  limitsPeople,
  peopleByCity,
  zipCityCounts,
} from '../../apps/web/lib/cities/population.js';
import { zipPeople } from '../../apps/web/lib/cities/zip-people.js';
import { BridgeClient } from '../../apps/web/lib/mls/bridge-client.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';

const APPLY = process.argv.includes('--apply');
const ZIPS = process.argv.includes('--zips');
const MONTHS = 24;
/** Two years of the live feed is ~140,000 sales. */
const MIN_CLOSED = 80_000;
const MIN_LIVE_ACTIVE = 10_000;
const WORKERS = 4;
/** One request every 220 ms is 273 a minute, under the feed's 334. */
const REQUEST_GAP_MS = 220;
const RESIDENTIAL = "PropertyType eq 'Residential'";
const SELECT = ['ListingKey', 'City', 'StateOrProvince', 'PostalCode'] as const;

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
const ZIPS_OUT = join(dirname(fileURLToPath(import.meta.url)), 'data/zip-cities.json');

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

  if (ZIPS) {
    const byZip = [...zipCityCounts(closed)].sort(([x], [y]) => x.localeCompare(y));
    const counted = await zipPeople(byZip.map(([zip]) => zip));
    const file: ZipCities = {
      computedAt: new Date().toISOString().slice(0, 10),
      months: MONTHS,
      zips: Object.fromEntries(byZip.map(([zip, byCity]) => [zip, Object.fromEntries(byCity)])),
      people: Object.fromEntries(counted.people),
      release: counted.release,
    };
    writeFileSync(ZIPS_OUT, `${JSON.stringify(file)}\n`);
    console.error(`[city-population] ${closed.length} sales in ${byZip.length} ZIPs: ${ZIPS_OUT}`);
    return;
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
