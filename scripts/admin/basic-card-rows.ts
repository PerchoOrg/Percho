/**
 * Rows for the communities homes are sold in that Percho has none for
 * (phase1547): two years of the feed's closed sales, matched to the rows there
 * are, and a row for each name left over that is a place's. Which, and what it
 * is called, is `apps/web/lib/basic-cards/missing-rows.ts`; this is the I/O.
 *
 * DRY RUN BY DEFAULT: prints what it would make and what it leaves out, why.
 *
 *   pnpm --filter @percho/web card:rows [--out rows.json]
 *   pnpm --filter @percho/web card:rows --apply
 *
 * `--sales <file>`: the sales out of a file instead of the feed (about 750 of
 * its 5,000 requests an hour). Afterwards: `community:facts --apply`, which
 * counts them, then `card:photos --level community`.
 *
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type HeldRow,
  type NewRow,
  type SaleRow,
  missingRows,
} from '../../apps/web/lib/basic-cards/missing-rows.js';
import { BridgeClient } from '../../apps/web/lib/mls/bridge-client.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';
import { slugify } from '../../apps/web/lib/utils/slug.js';
import { targetDb } from './target-queue-rows.js';

const value = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? undefined : process.argv[i + 1];
};
const APPLY = process.argv.includes('--apply');
const YEARS = 2;
const FEED_GAP_MS = 400;
/** Two years of the live feed is about 140,000 sales; a read this thin makes nothing. */
const MIN_SALES_READ = 80_000;
const SELECT = [
  'ListingKey',
  'SubdivisionName',
  'City',
  'CountyOrParish',
  'Latitude',
  'Longitude',
  'CloseDate',
];

async function readSales(): Promise<SaleRow[]> {
  const file = value('sales');
  if (file) return JSON.parse(readFileSync(file, 'utf8')) as SaleRow[];
  const feed = new BridgeClient({ timeoutMs: 60_000 });
  let next = 0;
  const turn = async () => {
    const at = Math.max(Date.now(), next);
    next = at + FEED_GAP_MS;
    await new Promise((r) => setTimeout(r, at - Date.now()));
  };
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const weeks: [string, string][] = [];
  const end = new Date();
  const from = new Date(end);
  from.setUTCFullYear(from.getUTCFullYear() - YEARS);
  while (from <= end) {
    const a = day(from);
    from.setUTCDate(from.getUTCDate() + 7);
    weeks.push([a, day(from)]);
  }
  const out: SaleRow[] = [];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let w = weeks.shift(); w; w = weeks.shift())
        out.push(
          ...(await feed.selectProperties<SaleRow>(
            {
              raw: `StandardStatus eq 'Closed' and PropertyType eq 'Residential' and CloseDate ge ${w[0]} and CloseDate lt ${w[1]}`,
            },
            SELECT,
            turn,
          )),
        );
    }),
  );
  return out;
}

/** Each row's slug: its name, then with its city, then with its county; none left, no row. */
function slugged(make: readonly NewRow[], taken: Set<string>) {
  return make.flatMap((r) => {
    const base = slugify(r.name, { fallback: 'community' });
    const slug = [
      base,
      `${base}-${slugify(r.city)}`,
      `${base}-${slugify(r.county)}-county`,
      `${base}-${slugify(r.city)}-${slugify(r.county)}-county`,
    ].find((s) => !taken.has(s));
    if (!slug) return [];
    taken.add(slug);
    return [{ ...r, slug }];
  });
}

async function main() {
  const sb = targetDb();
  const [sales, rows] = await Promise.all([
    readSales(),
    readAllPages<HeldRow>((from, to) =>
      sb
        .from('communities')
        .select('id, slug, name, city, county, lat, lng, source')
        .order('id')
        .range(from, to),
    ),
  ]);
  if (sales.length < MIN_SALES_READ) throw new Error(`only ${sales.length} sales read`);
  const { communities: named } = JSON.parse(
    readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'data/community-fmls-names.json'),
      'utf8',
    ),
  ) as { communities: Record<string, string[]> };
  const aliases = new Map(
    rows.flatMap((r) => (named[r.slug] ? [[r.id, named[r.slug] ?? []] as const] : [])),
  );
  const { make, there, left } = missingRows({ sales, rows, aliases });
  const made = slugged(make, new Set(rows.map((r) => r.slug)));
  console.log(
    `${sales.length} sales, ${rows.length} rows; ${made.length} to make, with ${made.reduce((n, r) => n + r.sales, 0)} sales (${make.length - made.length} with no slug left)`,
  );
  for (const [why, l] of Object.entries(left))
    console.log(`- ${why}: ${l.places} (${l.sales} sales) ${l.names.join(', ')}`);
  const out = value('out');
  if (out) writeFileSync(out, JSON.stringify({ made, there }, null, 1));
  if (!APPLY) return console.log('dry run — pass --apply to write');
  for (let i = 0; i < made.length; i += 200) {
    const { error } = await sb.from('communities').insert(
      made.slice(i, i + 200).map((r) => ({
        name: r.name,
        slug: r.slug,
        city: r.city,
        county: r.county,
        state: 'GA',
        lat: r.lat,
        lng: r.lng,
        source: 'fmls',
        kind: 'subdivision',
        status: 'active',
      })),
    );
    if (error) throw new Error(`rows ${i}–${i + 200}: ${error.message}`);
  }
  console.log(`${made.length} rows made`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
