/**
 * Mark a phase's film targets: the top cities by homes sold in their
 * communities, and those communities, written to `film_targets` (phase729).
 *
 * Owner 2026-12-06: 「把这些city和community标记为我们第一阶段需要target的视频卡片」
 * — the top twenty cities (his 「b」), names cleaned before they go in
 * (「处理好了再加他们」). Which names are one place, and which city a
 * community is filed under, is `apps/web/lib/fmls-stats/targets.ts` (tested).
 *
 * Reads no feed of its own: it counts the closed sales `fmls:stats` left in
 *   ~/Library/Caches/percho-fmls-stats/closed-<from>.json
 * so run that first when the list should follow newer sales. A phase's list
 * is a decision, not a daily figure — nothing re-runs this on a schedule, and
 * `--apply` replaces the phase's rows with what it counts now.
 *
 * Usage (repo-root .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY):
 *   pnpm --filter @percho/web film:targets                 # count, print
 *   pnpm --filter @percho/web film:targets --dropped       # …and the names left out
 *   pnpm --filter @percho/web film:targets --apply         # …and write phase 1
 *   pnpm --filter @percho/web film:targets --phase 2 [--apply]
 *                      # the communities of every OTHER city, by the same rule (phase1230):
 *                      # written as phase 2, communities only; phase 1 is not touched
 *   pnpm --filter @percho/web film:targets --phase 3 [--apply]
 *                      # the communities of any city that sell five to ten a year (phase1233)
 *
 * DRY RUN BY DEFAULT.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import type { PerchoCommunity, StatsRow } from '../../apps/web/lib/fmls-stats/build.js';
import { buildTargets } from '../../apps/web/lib/fmls-stats/targets.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';

const APPLY = process.argv.includes('--apply');
const DROPPED = process.argv.includes('--dropped');
const PHASE = process.argv.includes('--phase')
  ? Number(process.argv[process.argv.indexOf('--phase') + 1])
  : 1;
if (PHASE !== 1 && PHASE !== 2 && PHASE !== 3) {
  console.error('--phase is 1, 2 or 3');
  process.exit(1);
}
/** Five years of the live feed is ~375,000 sales. */
const MIN_CLOSED = 200_000;
const CACHE_DIR = join(homedir(), 'Library', 'Caches', 'percho-fmls-stats');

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

  const percho = await readAllPages<PerchoCommunity>((from, to) =>
    sb
      .from('communities')
      .select('id, name, county, lat, lng')
      .eq('status', 'active')
      .order('id')
      .range(from, to),
  );
  const { data: cityRows, error: cityError } = await sb.from('cities').select('id, name');
  if (cityError) throw new Error(`cities: ${cityError.message}`);
  const cityId = new Map((cityRows ?? []).map((c) => [c.name.toLowerCase(), c.id]));

  const built = buildTargets({ closed, lastMonth, percho });
  const { dropped } = built;
  // Phase 2 is the same communities in the cities phase 1 did not take, phase 3
  // the smaller ones of every city; neither has city rows.
  const cities = PHASE === 1 ? built.cities : [];
  const communities = PHASE === 1 ? built.communities : PHASE === 2 ? built.beyond : built.smaller;
  console.error(
    `[film-targets] phase ${PHASE}, five years to ${lastMonth}: ${cities.length} cities, ${communities.length} communities ` +
      `(${communities.filter((c) => c.communityId).length} in Percho), ${dropped.length} names left out`,
  );
  for (const c of cities) {
    console.error(
      `  ${String(c.rank).padStart(2)} ${c.name.padEnd(16)} ${String(c.communities).padStart(4)} communities ` +
        `${String(c.salesPerYear).padStart(5)} sales/yr ${millions(c.volumePerYear).padStart(7)}/yr` +
        `${cityId.has(c.name.toLowerCase()) ? '  (city in Percho)' : ''}`,
    );
  }
  if (DROPPED) {
    for (const d of dropped) {
      console.error(
        `  left out: ${d.name} (${d.city}, ${d.county}) ${d.salesPerYear.toFixed(0)}/yr — ${d.why}`,
      );
    }
  }
  if (!APPLY) {
    console.error('[film-targets] dry run — pass --apply to write.');
    return;
  }

  const rows = [
    ...cities.map((c) => ({
      phase: PHASE,
      kind: 'city',
      fmls_key: c.name.toLowerCase(),
      name: c.name,
      county: '',
      city: c.name,
      form: null,
      rank: c.rank,
      sales_per_year: c.salesPerYear,
      volume_per_year: c.volumePerYear,
      lat: null,
      lng: null,
      community_id: null,
      city_id: cityId.get(c.name.toLowerCase()) ?? null,
    })),
    ...communities.map((c) => ({
      phase: PHASE,
      kind: 'community',
      fmls_key: c.fmlsKey,
      name: c.name,
      county: c.county,
      city: c.city,
      form: c.form,
      rank: c.rank,
      sales_per_year: c.salesPerYear,
      volume_per_year: c.volumePerYear,
      lat: c.lat,
      lng: c.lng,
      community_id: c.communityId,
      city_id: null,
    })),
  ];
  const { error: clearError } = await sb.from('film_targets').delete().eq('phase', PHASE);
  if (clearError) throw new Error(`clear phase ${PHASE}: ${clearError.message}`);
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await sb.from('film_targets').insert(rows.slice(i, i + 500));
    if (error) throw new Error(`insert: ${error.message}`);
  }
  console.error(`[film-targets] wrote ${rows.length} rows for phase ${PHASE}`);
}

main().catch((err) => {
  console.error('[film-targets] failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
