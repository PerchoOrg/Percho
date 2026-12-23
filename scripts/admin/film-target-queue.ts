/**
 * The next community film targets for a batch (phase1029), by rank.
 *
 * Owner 2026-12-13: 「批量跑 每次我批量review 照片和编排 在渲染视频之前」.
 * Prints the slugs `pnpm tour:batch … --board` takes; which targets are ready
 * and which are held is `apps/web/lib/fmls-stats/target-queue.ts` (tested).
 * A community with a tour run that went past research is not offered again —
 * it is filmed, on a board, or failed and waiting to be looked at. One that
 * was only researched ahead (`research-loop.ts`, phase1189) is offered.
 *
 * Usage (from apps/web; reads the reference worktree's .env.local):
 *   pnpm film:queue [--take 25] [--city Cumming,Canton] [--except Atlanta] [--held]
 *
 * Reads only. Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */

import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { type RunMark, startedOf } from '../../apps/web/lib/fmls-stats/research-queue.js';
import {
  type QueueRow,
  pickRow,
  queueTargets,
} from '../../apps/web/lib/fmls-stats/target-queue.js';
import type { TargetForm } from '../../apps/web/lib/fmls-stats/targets.js';
import { isOffAir } from '../../apps/web/lib/poi/tour-steps/assemble.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';

const PHASE = 1;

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

async function main() {
  const take = Number(flag('take') ?? 25);
  const [targets, runs, cityFilms, cityRows] = await Promise.all([
    readAllPages((from, to) =>
      sb
        .from('film_targets')
        .select('fmls_key, name, city, form, rank, lat, lng')
        .eq('phase', PHASE)
        .eq('kind', 'community')
        .order('rank')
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
  const { ready, held } = queueTargets({
    targets: targets.map((t) => ({
      fmlsKey: t.fmls_key,
      name: t.name,
      city: t.city,
      form: t.form as TargetForm | null,
      rank: t.rank,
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
