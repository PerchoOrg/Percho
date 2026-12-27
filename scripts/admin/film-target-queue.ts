/**
 * The next community film targets for a batch (phase1029), by rank — and,
 * since phase1304, what the films cover of FMLS and which cities are next.
 *
 * Owner 2026-12-13: 「批量跑 每次我批量review 照片和编排 在渲染视频之前」.
 * Prints the slugs `pnpm tour:batch … --board` takes; which targets are ready
 * and which are held is `apps/web/lib/fmls-stats/target-queue.ts` (tested).
 * A community with a tour run that went past research is not offered again —
 * it is filmed, on a board, or failed and waiting to be looked at. One that
 * was only researched ahead (`research-loop.ts`, phase1189) is offered.
 *
 * The order is each target's rank among all, by what it sells in a year
 * (`film_targets.overall_rank`, phase1304). A batch keeps to the first list
 * made by hand unless asked otherwise (`--lists 1,2`, `--through-rank 900`),
 * as the board loop does: every board costs.
 *
 * Usage (from apps/web; reads the reference worktree's .env.local):
 *   pnpm film:queue [--take 25] [--city Cumming,Canton] [--except Atlanta] [--held]
 *   pnpm film:queue --coverage          # what the films cover of a year's FMLS sales, and the ladder
 *   pnpm film:queue --cities [--take 25]   # the next cities by what they sell, and whether Percho has each
 *
 * Reads only. Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */

import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { readCoverage } from '../../apps/web/lib/fmls-stats/coverage-read.js';
import { coverageLines, percent } from '../../apps/web/lib/fmls-stats/coverage.js';
import { type RunMark, startedOf } from '../../apps/web/lib/fmls-stats/research-queue.js';
import {
  type QueueRow,
  inReach,
  parseReach,
  pickRow,
  queueTargets,
} from '../../apps/web/lib/fmls-stats/target-queue.js';
import type { TargetForm } from '../../apps/web/lib/fmls-stats/targets.js';
import { isOffAir } from '../../apps/web/lib/poi/tour-steps/assemble.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';

const file = join(homedir(), 'Workspace', 'Percho', '.env.local');
if (existsSync(file)) {
  for (const m of readFileSync(file, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not found');
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false } });

const argv = process.argv.slice(2);
const flag = (name: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const cities = (v: string | undefined) =>
  new Set(
    (v ?? '')
      .split(',')
      .map((c) => c.trim().toLowerCase())
      .filter(Boolean),
  );

/** What the films cover, and how far each next step is. Reads only. */
async function coverage() {
  // biome-ignore lint/suspicious/noExplicitAny: lib/fmls-stats takes TourDb; this client is untyped
  const c = await readCoverage(sb as any);
  if (!c.countedAt) {
    console.log('The list has not been counted yet: `pnpm film:targets --apply`.');
    return;
  }
  console.log(`counted ${c.countedAt.slice(0, 16)}Z`);
  for (const line of coverageLines('community', c.community)) console.log(line);
  for (const line of coverageLines('city', c.city)) console.log(line);
}

/** The cities by what they sell that have no film on show, and whether Percho has a row for each. */
async function nextCities(take: number) {
  // biome-ignore lint/suspicious/noExplicitAny: lib/fmls-stats takes TourDb; this client is untyped
  const c = await readCoverage(sb as any);
  const waiting = c.rows.filter(
    (r) => r.kind === 'city' && r.overallRank !== null && r.state !== 'show',
  );
  for (const r of waiting.slice(0, take)) {
    const where =
      r.state === 'board'
        ? 'on a board'
        : r.state === 'begun'
          ? 'begun'
          : r.state === 'researched'
            ? 'researched, no film begun'
            : r.row
              ? 'a row, nothing begun'
              : 'no row: `pnpm city:add` makes it when its film is started';
    console.log(`#${r.overallRank} ${r.name}  ${percent(r.share)}  ${where}`);
  }
  console.log(`\n${waiting.length} cities on the list without a film on show`);
}

async function main() {
  const take = Number(flag('take') ?? 25);
  if (argv.includes('--coverage')) return coverage();
  if (argv.includes('--cities')) return nextCities(take);
  const reach = parseReach(argv, { lists: [1] });
  const [listed, runs, cityFilms, cityRows] = await Promise.all([
    readAllPages((from, to) =>
      sb
        .from('film_targets')
        .select('phase, fmls_key, name, city, form, rank, lat, lng, overall_rank, counted_at')
        .eq('kind', 'community')
        .order('id')
        .range(from, to),
    ),
    readAllPages((from, to) =>
      sb
        .from('community_tour_runs')
        .select(
          'community_id, status, ok:step_results->agent_research->agents->gemini_a->ok, spotlight:step_results->spotlight->>agent_film_id',
        )
        .order('id')
        .range(from, to),
    ) as Promise<RunMark[]>,
    readAllPages((from, to) =>
      sb
        .from('city_tour_assemblies')
        .select('city_id, created_at')
        .eq('status', 'ready')
        .order('id')
        .range(from, to),
    ),
    sb.from('cities').select('id, name'),
  ]);
  if (cityRows.error) throw new Error(`cities: ${cityRows.error.message}`);

  // Every row with a position: the target's own row is chosen among those of
  // its name near its sales (`pickRow`), not read from `film_targets`.
  const rows = (await readAllPages((from, to) =>
    sb
      .from('communities')
      .select('id, slug, name, lat, lng, source')
      .not('lat', 'is', null)
      .order('id')
      .range(from, to),
  )) as QueueRow[];
  const started = startedOf(runs);
  const onShow = new Set(
    cityFilms.filter((f) => !isOffAir(f.created_at)).map((f) => f.city_id as string),
  );
  // Within the batch's reach, and still on the list (`readTargetQueue` reads the same way).
  const targets = listed
    .filter((t) => inReach({ phase: t.phase, overallRank: t.overall_rank }, reach))
    .filter((t) => !(t.counted_at && t.overall_rank === null));
  const { ready, held } = queueTargets({
    targets: targets.map((t) => ({
      fmlsKey: t.fmls_key,
      name: t.name,
      city: t.city,
      form: t.form as TargetForm | null,
      rank: t.overall_rank ?? (t.phase - 1) * 1000 + t.rank,
      lat: t.lat,
      lng: t.lng,
      row: pickRow({ fmlsKey: t.fmls_key, lat: t.lat, lng: t.lng }, rows, started),
    })),
    citiesOnShow: new Set(
      (cityRows.data ?? []).filter((c) => onShow.has(c.id)).map((c) => c.name.toLowerCase()),
    ),
    started,
    onlyCities: cities(flag('city')),
    exceptCities: cities(flag('except')),
  });

  const batch = ready.slice(0, take);
  for (const t of batch)
    console.error(`#${t.rank} ${t.name} (${t.city}, ${t.form}) → ${t.row?.slug}`);
  console.error(`\n${batch.length} taken of ${ready.length} ready`);
  const why = new Map<string, number>();
  for (const h of held) why.set(h.why, (why.get(h.why) ?? 0) + 1);
  console.error(`held: ${[...why].map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`);
  if (argv.includes('--held')) {
    for (const h of held.filter((x) => x.why === 'no_row'))
      console.error(`  ${h.why} #${h.target.rank} ${h.target.name} (${h.target.city})`);
  }
  // The slugs alone on stdout, for `pnpm tour:batch $(…) --board`.
  console.log(batch.map((t) => t.row?.slug).join(' '));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
