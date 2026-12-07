/**
 * Build `community_home_facts`: what two years of FMLS closed sales say about
 * the homes of each community Percho films — kinds, year built, size, lot,
 * the association's dues and what it shares.
 *
 * Why (phase740): the Search tab finds communities by these, the feed's
 * question cards are decided by them, and each community's page prints them
 * with their basis (docs/design/community-finder.md). What they mean and
 * whose sales count for a community is `apps/web/lib/fmls-stats/facts.ts`
 * (tested); this file is the I/O.
 *
 * Which communities: those with a film — Percho's own or an agent's Spotlight,
 * as the feed counts them — and the film targets that are Percho rows. Not
 * all 22,000, most of which no buyer can reach.
 *
 * The table is replaced whole: a community that no longer has five sales
 * loses its row — unless homes are for sale there, when its row carries the
 * price range alone (phase776). `--profiles` then runs `community:profile` for the filmed
 * communities, which carries the figures into `communities.profile` — the
 * only place the apps read them from.
 *
 * Fail-safe, as in `build-fmls-stats.ts`: the feed must look like the live
 * dataset before anything is read, a run with too few sales writes nothing,
 * and a failed request ends the run with the table untouched.
 *
 * Usage (repo-root .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 * BRIDGE_SERVER_TOKEN, BRIDGE_DATASET_ID):
 *   pnpm --filter @percho/web community:facts            # read, build, print
 *   pnpm --filter @percho/web community:facts --apply    # …and write
 *   pnpm --filter @percho/web community:facts --apply --profiles
 *
 * DRY RUN BY DEFAULT. Scheduled weekly by `com.percho.community-facts.plist`
 * (beside this file), which passes --apply --profiles:
 *   cp scripts/admin/com.percho.community-facts.plist ~/Library/LaunchAgents/
 *   launchctl load ~/Library/LaunchAgents/com.percho.community-facts.plist
 *   tail ~/Library/Logs/percho-community-facts.log
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import type { PerchoCommunity } from '../../apps/web/lib/fmls-stats/build.js';
import {
  FACTS_SELECT,
  type FactsRow,
  buildHomeFacts,
} from '../../apps/web/lib/fmls-stats/facts.js';
import { BridgeClient } from '../../apps/web/lib/mls/bridge-client.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';

const APPLY = process.argv.includes('--apply');
const PROFILES = process.argv.includes('--profiles');
/** The live feed has ~28,000 Active residential rows; the test dataset ~1,200 rows in all. */
const MIN_LIVE_ACTIVE = 10_000;
/** Two years of the live feed is ~140,000 sales. */
const MIN_CLOSED = 80_000;
const MONTHS = 24;
/** Windows read at once. The pace below, not this, is what keeps to the feed's limit. */
const WORKERS = 4;
/** One request every 220 ms is 273 a minute, under the feed's 334. */
const REQUEST_GAP_MS = 220;
/** Active listings are read in price slices so no one read is very long. */
const ACTIVE_PRICE_EDGES = [0, 250_000, 350_000, 450_000, 600_000, 900_000, 10_000_000_000];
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
const bridge = new BridgeClient({ timeoutMs: 60_000 });
const here = dirname(fileURLToPath(import.meta.url));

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

/** The last `MONTHS` months and the one under way, each in two halves. */
function closedWindows(now: Date): Window[] {
  const out: Window[] = [];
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
      `[community-facts] the feed shows ${liveActive} active listings — not the live dataset. Nothing built.`,
    );
    process.exit(1);
  }

  const windows = closedWindows(now);
  let done = 0;
  const closed = (
    await pooled(windows, async (w) => {
      const rows = await bridge.selectProperties<FactsRow>(
        {
          raw: `CloseDate ge ${w.from} and CloseDate lt ${w.to} and StandardStatus eq 'Closed' and ${RESIDENTIAL}`,
        },
        FACTS_SELECT,
        pace,
      );
      done += 1;
      if (done % 10 === 0) console.error(`[community-facts] ${done}/${windows.length} windows`);
      return rows;
    })
  ).flat();
  if (closed.length < MIN_CLOSED) {
    console.error(
      `[community-facts] only ${closed.length} sales in ${MONTHS} months — nothing written from a read this thin.`,
    );
    process.exit(1);
  }
  const active = (
    await pooled(ACTIVE_PRICE_EDGES.slice(0, -1), (lo) => {
      const hi = ACTIVE_PRICE_EDGES[ACTIVE_PRICE_EDGES.indexOf(lo) + 1];
      return bridge.selectProperties<FactsRow>(
        {
          raw: `StandardStatus eq 'Active' and ${RESIDENTIAL} and ListPrice ge ${lo} and ListPrice lt ${hi}`,
        },
        FACTS_SELECT,
        pace,
      );
    })
  ).flat();

  const films = await readAllPages<{ community_id: string | null }>((from, to) =>
    sb
      .from('tour_assemblies')
      .select('community_id')
      .eq('status', 'ready')
      .order('id')
      .range(from, to),
  );
  const targets = await readAllPages<{ community_id: string | null }>((from, to) =>
    sb
      .from('film_targets')
      .select('community_id')
      .eq('kind', 'community')
      .not('community_id', 'is', null)
      .order('id')
      .range(from, to),
  );
  const filmed = new Set(films.flatMap((f) => (f.community_id ? [f.community_id] : [])));
  const wanted = [
    ...new Set([...filmed, ...targets.flatMap((t) => (t.community_id ? [t.community_id] : []))]),
  ];
  const communities: (PerchoCommunity & { slug: string })[] = [];
  for (let i = 0; i < wanted.length; i += WRITE_ROWS) {
    const { data, error } = await sb
      .from('communities')
      .select('id, slug, name, county, lat, lng')
      .in('id', wanted.slice(i, i + WRITE_ROWS));
    if (error) throw new Error(`communities: ${error.message}`);
    communities.push(...(data ?? []));
  }

  const names = JSON.parse(readFileSync(join(here, 'data/community-fmls-names.json'), 'utf8')) as {
    communities: Record<string, string[]>;
  };
  const aliases = new Map(
    communities.flatMap((c) => {
      const list = names.communities[c.slug];
      return list ? [[c.id, list] as const] : [];
    }),
  );

  const facts = buildHomeFacts({ closed, active, communities, aliases });
  const withFilm = facts.filter((f) => filmed.has(f.communityId));
  const missing = communities
    .filter((c) => filmed.has(c.id) && !facts.some((f) => f.communityId === c.id))
    .map((c) => c.slug);
  console.error(
    `[community-facts] ${closed.length} closed, ${active.length} active; ${communities.length} communities asked ` +
      `(${filmed.size} filmed), ${facts.length} with facts (${withFilm.length} filmed).`,
  );
  if (missing.length > 0) {
    console.error(`[community-facts] filmed, under five sales: ${missing.join(', ')}`);
  }

  if (!APPLY) {
    console.error('[community-facts] dry run — pass --apply to write.');
    return;
  }
  const window_from = windows[0]?.from ?? '';
  const window_to = now.toISOString().slice(0, 10);
  const rows = facts.map((f) => ({
    community_id: f.communityId,
    fmls_names: f.fmlsNames,
    sales: f.sales,
    active: f.active,
    kind_share: f.kindShare,
    built: f.built,
    sqft: f.sqft,
    lot_acres: f.lotAcres,
    dues_monthly: f.duesMonthly,
    amenity_share: f.amenityShare,
    price: f.price,
    window_from,
    window_to,
    computed_at: now.toISOString(),
  }));
  for (let i = 0; i < rows.length; i += WRITE_ROWS) {
    const { error } = await sb
      .from('community_home_facts')
      .upsert(rows.slice(i, i + WRITE_ROWS), { onConflict: 'community_id' });
    if (error) throw new Error(`write: ${error.message}`);
  }
  // A community that fell under five sales keeps no stale row.
  const kept = new Set(rows.map((r) => r.community_id));
  const had = await readAllPages<{ community_id: string }>((from, to) =>
    sb.from('community_home_facts').select('community_id').order('community_id').range(from, to),
  );
  const stale = had.map((r) => r.community_id).filter((id) => !kept.has(id));
  for (let i = 0; i < stale.length; i += WRITE_ROWS) {
    const { error } = await sb
      .from('community_home_facts')
      .delete()
      .in('community_id', stale.slice(i, i + WRITE_ROWS));
    if (error) throw new Error(`delete: ${error.message}`);
  }
  console.error(`[community-facts] wrote ${rows.length} rows, removed ${stale.length}.`);

  if (!PROFILES) return;
  // Every filmed community, not only those with facts: one that lost its row
  // must lose the figures on its page too.
  const slugs = communities.filter((c) => filmed.has(c.id)).map((c) => c.slug);
  const run = spawnSync('pnpm', ['--silent', 'community:profile', ...slugs, '--apply'], {
    cwd: process.cwd(),
    encoding: 'utf8',
  });
  const tail = `${run.stdout ?? ''}${run.stderr ?? ''}`.trim().split('\n').slice(-3).join(' | ');
  console.error(`[community-facts] community:profile for ${slugs.length} filmed: ${tail}`);
  if (run.status !== 0) process.exit(1);
}

main().catch((err) => {
  console.error(`[community-facts] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
