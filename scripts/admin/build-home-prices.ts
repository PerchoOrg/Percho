/**
 * Build `home_prices`: what homes have cost month by month, for every place
 * whose Explore page has a Price section (phase1596). The page draws it as a
 * line a finger can be drawn along.
 *
 * Two sources, both free, both read whole every time and none of it kept on
 * disk:
 *   Zillow's public files — the home value index of every ZIP, city and metro
 *     area since 2000, 230 MB of CSV of which ours are a few thousand rows. A
 *     new month comes out in the middle of the next.
 *   FMLS — every home sold since 2012, 1.2 million, through the feed's bulk
 *     door. Of a community with enough sales, the middle of each twelve months
 *     (`lib/fmls-stats/sold-line.ts`), matched to it by the rules its other
 *     figures follow (`salesByCommunity`).
 *
 * Every line ends in the newest month Zillow has, a community's own too, so
 * that two drawn together end together — by then that month's closings are in.
 *
 * Fail-safe: nothing is written unless both sources came whole and are about
 * the size they should be. Last week's lines stay.
 *
 * Usage (repo-root .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 * BRIDGE_SERVER_TOKEN, BRIDGE_DATASET_ID):
 *   pnpm --filter @percho/web home:prices            # read, build, print
 *   pnpm --filter @percho/web home:prices --apply    # …and write
 *   … --show windward-alpharetta,crabapple-parc      # …and print these communities' lines
 *
 * DRY RUN BY DEFAULT. Scheduled once a week by `com.percho.home-prices.plist`
 * (beside this file):
 *   cp scripts/admin/com.percho.home-prices.plist ~/Library/LaunchAgents/
 *   launchctl load ~/Library/LaunchAgents/com.percho.home-prices.plist
 *   tail ~/Library/Logs/percho-home-prices.log
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import type { ReadableStream } from 'node:stream/web';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import {
  US_PLACE,
  areaPlace,
  cityPlace,
  communityPlace,
  csvCells,
  metroKey,
  valueLine,
  zipPlace,
} from '../../apps/web/lib/cities/home-values.js';
import type { PerchoCommunity } from '../../apps/web/lib/fmls-stats/build.js';
import {
  type FactsRow,
  MIN_PRICE,
  type PlacedRow,
  salesByCommunity,
} from '../../apps/web/lib/fmls-stats/facts.js';
import { soldLine } from '../../apps/web/lib/fmls-stats/sold-line.js';
import { BridgeClient } from '../../apps/web/lib/mls/bridge-client.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';

const APPLY = process.argv.includes('--apply');
const SHOW = new Set(
  (process.argv[process.argv.indexOf('--show') + 1] ?? '').split(',').filter(Boolean),
);
if (!process.argv.includes('--show')) SHOW.clear();

const ZILLOW = (level: 'Zip' | 'City' | 'Metro') =>
  `https://files.zillowstatic.com/research/public_csvs/zhvi/${level}_zhvi_uc_sfrcondo_tier_0.33_0.67_sm_sa_month.csv`;
/** The first month FMLS has sales for. */
const SOLD_SINCE = '2012-01';
/** 1,214,000 on 2026-12-31. */
const MIN_SOLD = 1_000_000;
/** Fewer lines than this and a file came short: 206, 254, 105 and about 3,100 on 2026-12-31. */
const LEAST = { zip: 190, city: 230, area: 95, community: 2500 } as const;
/** Reads at once, and one request every 220 ms: 273 a minute, under the feed's 334. */
const WORKERS = 6;
const REQUEST_GAP_MS = 220;
const WRITE_ROWS = 200;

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
const say = (line: string) => console.error(`[home-prices] ${line}`);

interface PriceRow {
  place: string;
  name: string;
  base: string | null;
  source: 'zillow' | 'fmls';
  first_month: string;
  prices: number[];
  sales: number[] | null;
}

// ─── Zillow ─────────────────────────────────────────────────────────────────

interface ValueFile {
  /** "2000-03" … the newest month. */
  months: string[];
  rows: { cell: (name: string) => string; values: string[] }[];
}

/** One of Zillow's files, as it comes in: the rows `mine` takes, and no other. */
async function readValues(
  level: 'Zip' | 'City' | 'Metro',
  mine: (cell: (name: string) => string) => boolean,
): Promise<ValueFile> {
  const res = await fetch(ZILLOW(level));
  if (!res.ok || !res.body) throw new Error(`Zillow's ${level} file: ${res.status}`);
  const lines = createInterface({ input: Readable.fromWeb(res.body as ReadableStream) });
  let header: string[] = [];
  let firstMonth = 0;
  const rows: ValueFile['rows'] = [];
  for await (const line of lines) {
    if (!line) continue;
    const cells = csvCells(line);
    if (header.length === 0) {
      header = cells;
      firstMonth = header.findIndex((h) => /^\d{4}-\d{2}-\d{2}$/.test(h));
      if (firstMonth < 0) throw new Error(`Zillow's ${level} file has no months`);
      continue;
    }
    if (cells.length !== header.length) throw new Error(`Zillow's ${level} file was cut short`);
    const cell = (name: string) => cells[header.indexOf(name)] ?? '';
    if (mine(cell)) rows.push({ cell, values: cells.slice(firstMonth) });
  }
  return { months: header.slice(firstMonth).map((h) => h.slice(0, 7)), rows };
}

// ─── FMLS ───────────────────────────────────────────────────────────────────

type SoldRow = PlacedRow & Pick<FactsRow, 'ClosePrice'> & { CloseDate: string };
const SOLD_SELECT = [
  'SubdivisionName',
  'CountyOrParish',
  'Latitude',
  'Longitude',
  'ClosePrice',
  'CloseDate',
] as const;

/** Every home sold since `SOLD_SINCE` in a named subdivision, a quarter of a year a read. */
async function readSold(now: Date): Promise<SoldRow[]> {
  const bridge = new BridgeClient({ timeoutMs: 60_000 });
  let nextSlot = 0;
  const pace = (): Promise<void> => {
    const at = Math.max(Date.now(), nextSlot);
    nextSlot = at + REQUEST_GAP_MS;
    return new Promise((resolve) => setTimeout(resolve, at - Date.now()));
  };
  const quarters: [string, string][] = [];
  const day = (y: number, m: number) => new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  for (let y = Number(SOLD_SINCE.slice(0, 4)); y <= now.getUTCFullYear(); y++) {
    for (let m = 0; m < 12; m += 3) quarters.push([day(y, m), day(y, m + 3)]);
  }
  const out: SoldRow[] = [];
  let all = 0;
  let next = 0;
  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      for (let i = next++; i < quarters.length; i = next++) {
        const [from, to] = quarters[i] as [string, string];
        const rows = await bridge.replicateProperties<SoldRow>(
          {
            raw: `CloseDate ge ${from} and CloseDate lt ${to} and StandardStatus eq 'Closed' and PropertyType eq 'Residential'`,
          },
          SOLD_SELECT,
          pace,
        );
        all += rows.length;
        for (const r of rows) {
          if (!r.SubdivisionName || typeof r.ClosePrice !== 'number' || r.ClosePrice < MIN_PRICE) {
            continue;
          }
          // The fields asked for alone: the feed sends its own with them.
          out.push({
            SubdivisionName: r.SubdivisionName,
            CountyOrParish: r.CountyOrParish,
            Latitude: r.Latitude,
            Longitude: r.Longitude,
            ClosePrice: r.ClosePrice,
            CloseDate: r.CloseDate,
          });
        }
      }
    }),
  );
  if (all < MIN_SOLD) {
    throw new Error(`the feed has ${all} sales since ${SOLD_SINCE}: not the live dataset`);
  }
  say(`${all} homes sold since ${SOLD_SINCE}, ${out.length} in a named subdivision`);
  return out;
}

// ─── the lines ──────────────────────────────────────────────────────────────

type Community = PerchoCommunity & { slug: string; state: string; zip: string | null };

async function main() {
  const started = Date.now();
  const [communities, cities, areas] = await Promise.all([
    readAllPages<Community>((from, to) =>
      sb
        .from('communities')
        .select('id, slug, name, county, city, state, zip, lat, lng')
        .order('id')
        .range(from, to),
    ),
    readAllPages<{ name: string; state: string; county: string | null }>((from, to) =>
      sb.from('cities').select('name, state, county').order('id').range(from, to),
    ),
    readAllPages<{ slug: string; name: string; census_name: string | null }>((from, to) =>
      sb.from('metro_areas').select('slug, name, census_name').order('slug').range(from, to),
    ),
  ]);
  const zips = new Set(communities.flatMap((c) => (c.zip ? [c.zip] : [])));
  const towns = new Set([
    ...cities.map((c) => cityPlace(c.name, c.state)),
    ...communities.flatMap((c) => (c.city ? [cityPlace(c.city, c.state)] : [])),
  ]);
  const countyOf = new Map(cities.map((c) => [cityPlace(c.name, c.state), c.county]));
  const areaBy = new Map(
    areas.flatMap((a) => {
      const k = metroKey(a.census_name ?? '');
      return k ? [[k, a] as const] : [];
    }),
  );

  const [zipFile, cityFile, metroFile, sold] = await Promise.all([
    readValues('Zip', (cell) => zips.has(cell('RegionName').padStart(5, '0'))),
    readValues('City', (cell) => towns.has(cityPlace(cell('RegionName'), cell('State')))),
    readValues(
      'Metro',
      (cell) =>
        cell('RegionType') === 'country' || areaBy.has(metroKey(cell('RegionName')) ?? 'none'),
    ),
    readSold(new Date()),
  ]);
  say(`read in ${Math.round((Date.now() - started) / 1000)} s`);

  // The newest month all three have.
  const through = [zipFile, cityFile, metroFile]
    .map((f) => f.months[f.months.length - 1] ?? '')
    .sort()[0] as string;
  const lines = new Map<string, PriceRow>();
  const add = (
    place: string,
    name: string,
    base: string | null,
    file: ValueFile,
    values: string[],
  ) => {
    const line = valueLine(file.months, values, through);
    if (!line) return;
    lines.set(place, {
      place,
      name,
      base,
      source: 'zillow',
      first_month: `${line.from}-01`,
      prices: line.prices,
      sales: null,
    });
  };
  for (const { cell, values } of metroFile.rows) {
    if (cell('RegionType') === 'country') add(US_PLACE, 'U.S.', null, metroFile, values);
  }
  if (!lines.has(US_PLACE)) throw new Error("Zillow's Metro file has no line for the country");
  for (const { cell, values } of metroFile.rows) {
    const area = areaBy.get(metroKey(cell('RegionName')) ?? 'none');
    if (area) add(areaPlace(area.slug), area.name, US_PLACE, metroFile, values);
  }
  /** The metro area of ours a row is in; the country where it is in none. */
  const baseOf = (cell: (name: string) => string) => {
    const area = areaBy.get(metroKey(cell('Metro')) ?? 'none');
    const place = area ? areaPlace(area.slug) : US_PLACE;
    return lines.has(place) ? place : US_PLACE;
  };
  for (const { cell, values } of zipFile.rows) {
    const zip = cell('RegionName').padStart(5, '0');
    add(zipPlace(zip), `ZIP ${zip}`, baseOf(cell), zipFile, values);
  }
  // Two places of one name in a state: the one in the county ours is in, else the larger, which comes first.
  const inCounty = new Set<string>();
  for (const { cell, values } of cityFile.rows) {
    const place = cityPlace(cell('RegionName'), cell('State'));
    const ours = countyOf.get(place);
    const same = !!ours && cell('CountyName') === `${ours} County`;
    if (lines.has(place) && (!same || inCounty.has(place))) continue;
    if (same) inCounty.add(place);
    add(place, cell('RegionName'), baseOf(cell), cityFile, values);
  }

  const here = dirname(fileURLToPath(import.meta.url));
  const names = JSON.parse(readFileSync(join(here, 'data/community-fmls-names.json'), 'utf8')) as {
    communities: Record<string, string[]>;
    neighbours: Record<string, string[]>;
  };
  const byId = (bySlug: Record<string, string[]>) =>
    new Map(
      communities.flatMap((c) => {
        const list = bySlug[c.slug];
        return list ? [[c.id, list] as const] : [];
      }),
    );
  const aliases = byId(names.communities);
  const neighbours = byId(names.neighbours);
  const matching = Date.now();
  const sales = salesByCommunity({ closed: sold, communities, aliases, neighbours });
  say(`matched to communities in ${Math.round((Date.now() - matching) / 1000)} s`);
  for (const c of communities) {
    const line = soldLine(
      (sales.get(c.id) ?? []).map((r) => ({
        month: r.CloseDate.slice(0, 7),
        price: r.ClosePrice ?? 0,
      })),
      SOLD_SINCE,
      through,
    );
    if (!line) continue;
    lines.set(communityPlace(c.id), {
      place: communityPlace(c.id),
      name: c.name,
      base: null,
      source: 'fmls',
      first_month: `${line.from}-01`,
      prices: line.prices,
      sales: line.sales,
    });
    if (SHOW.has(c.slug)) {
      console.log(
        `${c.slug} from ${line.from}: ${line.prices.map((p) => Math.round(p / 1000)).join(' ')} | sales ${line.sales.join(' ')}`,
      );
    }
  }

  const rows = [...lines.values()];
  const count = (level: string) => rows.filter((r) => r.place.startsWith(`${level}:`)).length;
  const counts = Object.keys(LEAST).map((l) => [l as keyof typeof LEAST, count(l)] as const);
  say(
    `through ${through}: ${counts.map(([l, n]) => `${l} ${n}`).join(', ')}; asked for ${zips.size} ZIPs, ${towns.size} cities, ${areas.length} areas, ${communities.length} communities`,
  );
  const short = counts.filter(([l, n]) => n < LEAST[l]);
  if (short.length > 0) {
    throw new Error(`too few ${short.map(([l]) => l).join(', ')} lines — nothing written`);
  }
  if (!APPLY) {
    say(`dry run, ${Math.round((Date.now() - started) / 1000)} s — pass --apply to write.`);
    return;
  }

  // The larger places first: a row names the one it is drawn beside.
  const computed_at = new Date().toISOString();
  const order = (r: PriceRow) => (r.place === US_PLACE ? 0 : r.place.startsWith('area:') ? 1 : 2);
  const sorted = rows.sort((a, b) => order(a) - order(b));
  for (const step of [0, 1, 2]) {
    const of = sorted.filter((r) => order(r) === step);
    for (let i = 0; i < of.length; i += WRITE_ROWS) {
      const { error } = await sb.from('home_prices').upsert(
        of.slice(i, i + WRITE_ROWS).map((r) => ({ ...r, computed_at })),
        { onConflict: 'place' },
      );
      if (error) throw new Error(`write: ${error.message}`);
    }
  }
  // A place with no line any more keeps no old one.
  const had = await readAllPages<{ place: string }>((from, to) =>
    sb.from('home_prices').select('place').order('place').range(from, to),
  );
  const stale = had.map((r) => r.place).filter((p) => !lines.has(p));
  for (let i = 0; i < stale.length; i += WRITE_ROWS) {
    const { error } = await sb
      .from('home_prices')
      .delete()
      .in('place', stale.slice(i, i + WRITE_ROWS));
    if (error) throw new Error(`delete: ${error.message}`);
  }
  say(
    `wrote ${rows.length} lines, removed ${stale.length}, ${Math.round((Date.now() - started) / 1000)} s.`,
  );
}

main().catch((err) => {
  say(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
