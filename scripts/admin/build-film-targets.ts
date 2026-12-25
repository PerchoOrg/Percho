/**
 * Count the film targets: every community that sells five homes a year and is
 * one place, and every city the feed files sales under, each with its share
 * of a year's FMLS sold volume and its rank by it — written to `film_targets`
 * (phase729; one list, counted, since phase1304).
 *
 * Owner 2026-12-06: 「把这些city和community标记为我们第一阶段需要target的视频卡片」;
 * and 2026-12-25, of lists written by hand a phase at a time:
 * 「要按照fmls的覆盖率」. So there is one list, in the order of what each place
 * sells, and what Percho covers of FMLS is the sum of the shares of the places
 * with a film (`pnpm film:queue --coverage`). Which names are one place, and
 * which city a community is filed under, is `apps/web/lib/fmls-stats/targets.ts`
 * (tested), as before.
 *
 * Reads no feed of its own: it counts the closed sales `fmls:stats` left in
 *   ~/Library/Caches/percho-fmls-stats/closed-<from>.json
 * and `fmls:stats --apply --targets` runs it when it has read them, so the
 * list follows the sales with that job.
 *
 * What `--apply` does (`mergeCount`, tested) — one upsert by (kind, name,
 * county), nothing deleted, safe to run every day:
 *   · a row on the list gets today's figures, its `share`, its rank among all
 *     (`overall_rank`) and the Percho row the queues settle on for it
 *     (`row_id`). `phase` — which list it was first written on — the `rank` it
 *     had there and `community_id` (read by the plan step) stay as they are;
 *   · a community or city found new is written on list 4. The jobs that go
 *     down the list keep to what their plist says (`--lists`,
 *     `--through-rank`): a new row is filmed when the owner widens them;
 *   · a row the list no longer holds (under five sales a year, a name counted
 *     into another) is kept with what was made for it, loses its rank and
 *     keeps a share: no queue offers it, and a film it has still counts.
 *
 * Usage (from apps/web; the environment is the reference worktree's, or the
 * repo-root .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY):
 *   pnpm --filter @percho/web film:targets                 # count, print what would change and the coverage
 *   pnpm --filter @percho/web film:targets --dropped       # …and the names left out
 *   pnpm --filter @percho/web film:targets --apply         # …and write
 *
 * DRY RUN BY DEFAULT.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { PerchoCommunity, StatsRow } from '../../apps/web/lib/fmls-stats/build.js';
import { coverageRows, readPlaceStates } from '../../apps/web/lib/fmls-stats/coverage-read.js';
import { coverageLines, coverageOf } from '../../apps/web/lib/fmls-stats/coverage.js';
import {
  COUNTED_LIST,
  type StoredTarget,
  countTargets,
  mergeCount,
} from '../../apps/web/lib/fmls-stats/targets.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';
import { readQueueWorld, targetDb } from './target-queue-rows.js';

const APPLY = process.argv.includes('--apply');
const DROPPED = process.argv.includes('--dropped');
/** Five years of the live feed is ~375,000 sales. */
const MIN_CLOSED = 200_000;
const CACHE_DIR = join(homedir(), 'Library', 'Caches', 'percho-fmls-stats');

// Fill missing vars from .env.local (run from apps/web, as the usage says);
// `targetDb` reads the reference worktree's for what is still missing.
for (const p of ['../../.env.local', '.env.local']) {
  if (!existsSync(p)) continue;
  for (const m of readFileSync(p, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}
const sb = targetDb();

const millions = (v: number) => `$${Math.round(v / 1e6)}M`;

async function main() {
  const files = existsSync(CACHE_DIR)
    ? readdirSync(CACHE_DIR).filter((f) => /^closed-\d{4}-\d{2}-\d{2}\.json$/.test(f))
    : [];
  const closed = files.flatMap(
    (f) => JSON.parse(readFileSync(join(CACHE_DIR, f), 'utf8')) as StatsRow[],
  );
  if (closed.length < MIN_CLOSED) {
    console.error(
      `[film-targets] ${closed.length} sales in ${CACHE_DIR} — run \`pnpm --filter @percho/web fmls:stats\` first.`,
    );
    process.exit(1);
  }
  // The last month the cache holds: its newest window starts on that month's 16th.
  const lastMonth = files.sort().at(-1)?.slice(7, 14) ?? '';

  const [percho, stored, world, cityRows] = await Promise.all([
    readAllPages<PerchoCommunity>((from, to) =>
      sb
        .from('communities')
        .select('id, name, county, lat, lng')
        .eq('status', 'active')
        .order('id')
        .range(from, to),
    ),
    // Every column: before the migration of phase1304 a row has no share or rank, and reads as never counted.
    readAllPages<Partial<StoredTarget> & StoredTarget>((from, to) =>
      sb.from('film_targets').select('*').order('id').range(from, to),
    ),
    readQueueWorld(sb),
    sb.from('cities').select('id, name'),
  ]);
  if (cityRows.error) throw new Error(`cities: ${cityRows.error.message}`);
  const cityId = new Map<string, string>(
    (cityRows.data ?? []).map((c: { id: string; name: string }) => [c.name.toLowerCase(), c.id]),
  );

  const count = countTargets({ closed, lastMonth, percho });
  const at = new Date().toISOString();
  const { rows, added, offList } = mergeCount(
    stored.map((t) => ({
      phase: t.phase,
      kind: t.kind,
      fmls_key: t.fmls_key,
      name: t.name,
      county: t.county,
      city: t.city,
      form: t.form,
      rank: t.rank,
      sales_per_year: Number(t.sales_per_year),
      volume_per_year: Number(t.volume_per_year),
      lat: t.lat,
      lng: t.lng,
      community_id: t.community_id,
      city_id: t.city_id,
      share: t.share ?? null,
      overall_rank: t.overall_rank ?? null,
      row_id: t.row_id ?? null,
      counted_at: t.counted_at ?? null,
    })),
    count,
    {
      at,
      rowOf: (t) => world.rowOf(t)?.id ?? null,
      cityId: (name) => cityId.get(name.toLowerCase()) ?? null,
    },
  );

  const listed = (kind: string) => rows.filter((r) => r.kind === kind && r.overall_rank !== null);
  const say = (line: string) => console.error(`[film-targets] ${line}`);
  say(
    `five years to ${lastMonth}; a year is ${count.year.sales.toLocaleString('en-US')} sales, ${millions(count.year.volume)} ` +
      `(the last twelve months ${count.twelveMonths.sales.toLocaleString('en-US')}, ${millions(count.twelveMonths.volume)})`,
  );
  say(
    `${listed('community').length} communities (${listed('community').filter((r) => r.row_id).length} with a Percho row) and ` +
      `${listed('city').length} cities (${listed('city').filter((r) => r.city_id).length} in Percho) on the list; ` +
      `${count.dropped.length} names left out`,
  );
  const lists = [1, 2, 3, COUNTED_LIST].map(
    (p) =>
      `list ${p}: ${rows.filter((r) => r.phase === p && r.overall_rank !== null).length} on, ` +
      `${rows.filter((r) => r.phase === p && r.overall_rank === null).length} off`,
  );
  say(`${stored.length} rows there now → ${rows.length}: ${added} new, ${offList} off the list`);
  say(lists.join(' · '));
  for (const r of rows.filter((x) => x.phase === COUNTED_LIST).slice(0, 12)) {
    say(`  new: #${r.overall_rank} ${r.name} (${r.kind === 'city' ? 'city' : r.city})`);
  }
  for (const r of rows.filter((x) => x.overall_rank === null).slice(0, 12)) {
    say(`  off: ${r.name} (${r.kind === 'city' ? 'city' : r.city}), list ${r.phase} #${r.rank}`);
  }
  if (DROPPED) {
    for (const d of count.dropped) {
      say(
        `  left out: ${d.name} (${d.city}, ${d.county}) ${d.salesPerYear.toFixed(0)}/yr — ${d.why}`,
      );
    }
  }

  // What the films cover, of the list as it would be written.
  const states = await readPlaceStates(sb);
  const coverage = coverageRows(rows, states);
  for (const kind of ['community', 'city'] as const) {
    const ofKind = coverage.filter((r) => r.kind === kind);
    for (const line of coverageLines(kind, coverageOf(ofKind))) console.error(line);
  }

  if (!APPLY) {
    say('dry run — pass --apply to write.');
    return;
  }
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await sb
      .from('film_targets')
      .upsert(rows.slice(i, i + 500), { onConflict: 'kind,fmls_key,county' });
    if (error) {
      const unpushed = /share|overall_rank|row_id|counted_at|no unique/i.test(error.message);
      throw new Error(
        `upsert at row ${i}: ${error.message}${unpushed ? ' — the migration of phase1304 is not applied (`pnpm db:push`)' : ''}`,
      );
    }
  }
  say(`wrote ${rows.length} rows`);
}

main().catch((err) => {
  console.error('[film-targets] failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
