/**
 * Build the file `/admin/fmls` reads: five years of FMLS closed residential
 * sales and today's active listings, counted by month × city × home type ×
 * new/resale × price bin, plus the ranking of communities and listing offices.
 *
 * Why (phase666): the owner asked for a web tool over the FMLS history, in
 * the admin console. The feed answers one page of 200 rows a request, so the
 * counting cannot happen when the page opens — it happens here, on the Mac,
 * and the page reads the result. What the counts mean and how a community is
 * recognised is `apps/web/lib/fmls-stats/` (tested); this file is the I/O.
 *
 * What leaves this machine is counts and sums. The rows themselves are kept
 * only in the cache below, so a run re-reads the recent windows instead of
 * all five years:
 *   ~/Library/Caches/percho-fmls-stats/closed-<from>.json
 * A window that ended more than RESETTLE_DAYS ago is taken from the cache;
 * newer ones are read again, because closings are entered late. `--full`
 * reads everything again.
 *
 * Fail-safe, as in `refresh-fmls-listings.ts`: the feed must look like the
 * live dataset before anything is built (the token has fallen back to FMLS's
 * ~1,200-row test set before), and a build with too few sales is not
 * uploaded. A failed request ends the run with nothing uploaded; yesterday's
 * file stays.
 *
 * Usage (repo-root .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 * BRIDGE_SERVER_TOKEN, BRIDGE_DATASET_ID):
 *   pnpm --filter @percho/web fmls:stats            # read, build, print
 *   pnpm --filter @percho/web fmls:stats --apply    # …and upload
 *   pnpm --filter @percho/web fmls:stats --apply --full
 *   pnpm --filter @percho/web fmls:stats --apply --targets
 *                      # …and count the film targets from the sales just read
 *                      # (`build-film-targets.ts --apply`, phase1304): the list of
 *                      # what to film follows the sales with this job
 *
 * DRY RUN BY DEFAULT. Scheduled by `com.percho.fmls-stats.plist` (beside this
 * file), which passes --apply --targets:
 *   cp scripts/admin/com.percho.fmls-stats.plist ~/Library/LaunchAgents/
 *   launchctl load ~/Library/LaunchAgents/com.percho.fmls-stats.plist
 *   tail ~/Library/Logs/percho-fmls-stats.log
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import {
  type PerchoCommunity,
  STATS_SELECT,
  type StatsRow,
  buildStats,
} from '../../apps/web/lib/fmls-stats/build.js';
import {
  FMLS_STATS_BUCKET,
  FMLS_STATS_PATH,
  monthsEnding,
} from '../../apps/web/lib/fmls-stats/cube.js';
import { BridgeClient } from '../../apps/web/lib/mls/bridge-client.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';

const APPLY = process.argv.includes('--apply');
const FULL = process.argv.includes('--full');
const TARGETS = process.argv.includes('--targets');
/** The live feed has ~28,000 Active residential rows; the test dataset ~1,200 rows in all. */
const MIN_LIVE_ACTIVE = 10_000;
/** Five years of the live feed is ~375,000 sales. */
const MIN_CLOSED = 200_000;
const RESETTLE_DAYS = 120;
/** Windows read at once. The pace below, not this, is what keeps to the feed's limit. */
const WORKERS = 4;
/** One request every 220 ms is 273 a minute, under the feed's 334. */
const REQUEST_GAP_MS = 220;
const CACHE_DIR = join(homedir(), 'Library', 'Caches', 'percho-fmls-stats');
/** Active listings are read in price slices so no one read is very long. */
const ACTIVE_PRICE_EDGES = [0, 250_000, 350_000, 450_000, 600_000, 900_000, 10_000_000_000];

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

let nextSlot = 0;
function pace(): Promise<void> {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + REQUEST_GAP_MS;
  return new Promise((resolve) => setTimeout(resolve, at - now));
}

const RESIDENTIAL = "PropertyType eq 'Residential'";

interface Window {
  from: string;
  to: string;
}

/** Each month in two halves, so no window is more than ~5,000 sales. */
function closedWindows(months: string[]): Window[] {
  return months.flatMap((month) => {
    const [y = 0, m = 0] = month.split('-').map(Number);
    const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
    return [
      { from: `${month}-01`, to: `${month}-16` },
      { from: `${month}-16`, to: `${next}-01` },
    ];
  });
}

async function readClosed(w: Window, today: number): Promise<StatsRow[]> {
  const file = join(CACHE_DIR, `closed-${w.from}.json`);
  const settled = today - Date.parse(`${w.to}T00:00:00Z`) > RESETTLE_DAYS * 86_400_000;
  if (!FULL && settled && existsSync(file)) {
    return JSON.parse(readFileSync(file, 'utf8')) as StatsRow[];
  }
  const rows = await bridge.selectProperties<StatsRow>(
    {
      raw: `CloseDate ge ${w.from} and CloseDate lt ${w.to} and StandardStatus eq 'Closed' and ${RESIDENTIAL}`,
    },
    STATS_SELECT,
    pace,
  );
  // Written whole, then moved: a run killed mid-write leaves no half file to trust.
  writeFileSync(`${file}.tmp`, JSON.stringify(rows));
  renameSync(`${file}.tmp`, file);
  return rows;
}

/** Run `job` over `items`, `WORKERS` at a time, keeping the order of results. */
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
  const now = new Date();
  const probe = await bridge.listProperties(
    { raw: `StandardStatus eq 'Active' and ${RESIDENTIAL}` },
    1,
    0,
  );
  const liveActive = probe['@odata.count'] ?? 0;
  if (liveActive < MIN_LIVE_ACTIVE) {
    console.error(
      `[fmls-stats] the feed shows ${liveActive} active listings — not the live dataset. Nothing built.`,
    );
    process.exit(1);
  }

  // The last whole month: a month still in progress would end every trend in a dip.
  const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
    .toISOString()
    .slice(0, 7);
  const windows = closedWindows(monthsEnding(lastMonth));
  mkdirSync(CACHE_DIR, { recursive: true });

  let done = 0;
  const closed = (
    await pooled(windows, async (w) => {
      const rows = await readClosed(w, now.getTime());
      done += 1;
      if (done % 20 === 0) console.error(`[fmls-stats] ${done}/${windows.length} windows`);
      return rows;
    })
  ).flat();

  const active = (
    await pooled(ACTIVE_PRICE_EDGES.slice(0, -1), (lo) => {
      const hi = ACTIVE_PRICE_EDGES[ACTIVE_PRICE_EDGES.indexOf(lo) + 1];
      return bridge.selectProperties<StatsRow>(
        {
          raw: `StandardStatus eq 'Active' and ${RESIDENTIAL} and ListPrice ge ${lo} and ListPrice lt ${hi}`,
        },
        STATS_SELECT,
        pace,
      );
    })
  ).flat();

  const percho = await readAllPages<PerchoCommunity>((from, to) =>
    sb
      .from('communities')
      .select('id, name, county, lat, lng')
      .eq('status', 'active')
      .order('id')
      .range(from, to),
  );
  const films = await readAllPages<{ community_id: string }>((from, to) =>
    sb
      .from('tour_assemblies')
      .select('community_id')
      .eq('status', 'ready')
      .is('agent_film_id', null)
      .order('id')
      .range(from, to),
  );

  const stats = buildStats({
    closed,
    active,
    lastMonth,
    builtAt: now.toISOString(),
    percho,
    filmed: new Set(films.map((f) => f.community_id)),
  });
  const body = JSON.stringify(stats);
  console.error(
    `[fmls-stats] ${stats.months[0]} – ${stats.months.at(-1)}: ${stats.closedCount} closed, ${stats.activeCount} active, ` +
      `${stats.keys.length} cells, ${stats.places.length} places, ${stats.communities.length} communities ` +
      `(${stats.communities.filter((c) => c.filmed).length} filmed), ${stats.offices.length} offices, ` +
      `${(body.length / 1e6).toFixed(1)} MB`,
  );

  if (stats.closedCount < MIN_CLOSED) {
    console.error(
      `[fmls-stats] only ${stats.closedCount} sales in five years — not uploading a file this thin.`,
    );
    process.exit(1);
  }
  if (!APPLY) {
    console.error('[fmls-stats] dry run — pass --apply to upload.');
    return;
  }
  const { error } = await sb.storage
    .from(FMLS_STATS_BUCKET)
    .upload(FMLS_STATS_PATH, body, { contentType: 'application/json', upsert: true });
  if (error) {
    console.error(`[fmls-stats] upload failed: ${error.message}`);
    process.exit(1);
  }
  console.error(`[fmls-stats] uploaded ${FMLS_STATS_BUCKET}/${FMLS_STATS_PATH}`);

  // The film targets, from the sales this run left in the cache. Its failure is
  // this run's: a list that did not follow the sales should be seen in the log.
  if (TARGETS) {
    const run = spawnSync('pnpm', ['--silent', 'film:targets', '--apply'], {
      cwd: process.cwd(),
      stdio: 'inherit',
    });
    if (run.status !== 0) {
      console.error('[fmls-stats] the film targets were not counted.');
      process.exit(1);
    }
  }
}

main().catch((err) => {
  console.error('[fmls-stats] failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
