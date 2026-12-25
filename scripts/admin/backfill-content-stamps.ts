/**
 * Stamps for what was made before stamps were kept (phase1309): which version
 * of its prompt or rules each run's research, plan and places stand on, each
 * community's facts, and — since phase1310 — the prompt of every other step
 * that asks with one (`lib/content/stamps-from-history.ts`).
 *
 *   pnpm --filter @percho/web exec tsx ../../scripts/admin/backfill-content-stamps.ts           # dry: the count
 *   pnpm --filter @percho/web exec tsx ../../scripts/admin/backfill-content-stamps.ts --apply
 *
 * Reads only what runs and tables already keep; asks no model and changes no
 * content. `--apply` replaces every stamp this script wrote before (`basis`
 * 'read' or 'date') and leaves the ones the steps write ('step') alone, so it
 * can be run again when a track's history is corrected.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import type { Level } from '../../apps/web/lib/content/parts.js';
import {
  ASKED_BY_STEP,
  type HistoryRun,
  type HistoryStamp,
  stampsOfFacts,
  stampsOfRun,
} from '../../apps/web/lib/content/stamps-from-history.js';
import { readAllPages, readByIds } from '../../apps/web/lib/supabase/paginate.js';

const here = dirname(fileURLToPath(import.meta.url));
const APPLY = process.argv.includes('--apply');

for (const p of [join(here, '../../.env.local'), join(here, '../../apps/web/.env.local')]) {
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m?.[1] && !process.env[m[1]]) process.env[m[1]] = (m[2] ?? '').replace(/^["']|["']$/g, '');
  }
}

const RUNS: Record<Level, { table: string; owner: string }> = {
  community: { table: 'community_tour_runs', owner: 'community_id' },
  city: { table: 'city_tour_runs', owner: 'city_id' },
  area: { table: 'metro_area_tour_runs', owner: 'metro_area_id' },
};

const KEPT = [
  'prompt:step_results->agent_research->>prompt',
  'researched:step_results->agent_research->>ran_at',
  'ok:step_results->agent_research->agents->gemini_a->ok',
  'model:step_results->agent_research->agents->gemini_a->>model',
  'planned:step_results->photos->>ran_at',
  'scripted:step_results->script->>ran_at',
  'around:step_results->around->>ran_at',
  'telling:step_results->telling->>key',
];
/**
 * The steps whose prompt has a track of its own (phase1310): when each last
 * kept a result, and whether that was an error or a step passed over.
 */
const askedOf = (level: Level) =>
  Object.keys(ASKED_BY_STEP[level]).flatMap((s) => [
    `${s}_at:step_results->${s}->>ran_at`,
    `${s}_error:step_results->${s}->>error`,
    `${s}_skipped:step_results->${s}->>skipped`,
    // The scenes are asked only of a place with photos enough: asked, when some were kept.
    ...(s === 'fingerprint' ? ['fingerprint_grouped:step_results->fingerprint->>grouped'] : []),
  ]);
/**
 * Columns a read. Each one opens a run's whole results again, and thirty at
 * once ran past the time a statement is given.
 */
const A_READ = 8;

/** A run past its photographs has a plan; before that `photos` is the fetch's. */
const PLANNED = new Set(['review', 'generating', 'assembled']);

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  const sb = createClient(url, key, { auth: { persistSession: false } });

  const stamps: HistoryStamp[] = [];
  for (const level of ['community', 'city', 'area'] as const) {
    const { table, owner } = RUNS[level];
    const runs = (await readAllPages((from, to) =>
      sb.from(table).select(`id, status, ${owner}`).order('id').range(from, to),
    )) as unknown as Array<Record<string, string>>;
    type Kept = {
      id: string;
      prompt: string | null;
      researched: string | null;
      ok: boolean | null;
      model: string | null;
      planned: string | null;
      scripted: string | null;
      around: string | null;
      telling: string | null;
    } & Record<string, string | null>;
    const byId = new Map<string, Kept>();
    const columns = [...KEPT, ...askedOf(level)];
    for (let i = 0; i < columns.length; i += A_READ) {
      const some = columns.slice(i, i + A_READ).join(', ');
      const kept = (await readByIds(
        runs.map((r) => r.id as string),
        (batch, from, to) =>
          sb.from(table).select(`id, ${some}`).in('id', batch).order('id').range(from, to),
      )) as unknown as Kept[];
      for (const k of kept) byId.set(k.id, { ...byId.get(k.id), ...k });
    }
    for (const r of runs) {
      const k = byId.get(r.id as string);
      if (!k) continue;
      const run: HistoryRun = {
        id: k.id,
        placeId: r[owner] as string,
        research: { prompt: k.prompt, ranAt: k.researched, ok: k.ok === true, model: k.model },
        plannedAt: PLANNED.has(r.status as string) ? k.planned : null,
        scriptedAt: k.scripted,
        aroundAt: k.around,
        told: Boolean(k.telling),
        askedAt: Object.fromEntries(
          Object.keys(ASKED_BY_STEP[level]).map((s) => [
            s,
            k[`${s}_error`] ||
            k[`${s}_skipped`] ||
            (s === 'fingerprint' && !(Number(k.fingerprint_grouped) > 0))
              ? null
              : (k[`${s}_at`] ?? null),
          ]),
        ),
      };
      stamps.push(...stampsOfRun(level, run));
    }
    console.log(`${level}: ${runs.length} runs read`);
  }

  const facts = (await readAllPages((from, to) =>
    sb
      .from('community_facts')
      .select('community_id, asked_by, found_at, worded_at')
      .order('community_id')
      .order('answer')
      .order('side')
      .order('place')
      .range(from, to),
  )) as unknown as Array<{
    community_id: string;
    asked_by: string;
    found_at: string;
    worded_at: string | null;
  }>;
  const newest = new Map<string, { askedBy: string; foundAt: string; wordedAt: string | null }>();
  for (const f of facts) {
    const was = newest.get(f.community_id);
    if (!was || f.found_at > was.foundAt)
      newest.set(f.community_id, {
        askedBy: f.asked_by,
        foundAt: f.found_at,
        wordedAt: f.worded_at,
      });
    else if (f.found_at === was.foundAt && f.worded_at && f.worded_at > (was.wordedAt ?? ''))
      was.wordedAt = f.worded_at;
  }
  for (const [id, n] of newest) stamps.push(...stampsOfFacts(id, n));
  // A community asked alone that had nothing found has no row and so no stamp
  // here: the `facts` step asks it once more at its next film and stamps that.
  // (The Codex ledger knows of such asks, but not which were only tried.)
  console.log(`facts: ${facts.length} rows of ${newest.size} communities read`);

  const count = new Map<string, number>();
  for (const s of stamps) {
    const k = `${s.level}  ${s.track}  v${s.version}  (${s.basis})`;
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  console.log(`\n${stamps.length} stamps:`);
  for (const [k, n] of [...count].sort(([a], [b]) => a.localeCompare(b)))
    console.log(`  ${String(n).padStart(5)}  ${k}`);

  if (!APPLY) {
    console.log('\ndry run — --apply writes them');
    return;
  }
  const { error: gone } = await sb.from('content_stamps').delete().in('basis', ['read', 'date']);
  if (gone) throw new Error(`content_stamps: ${gone.message}`);
  for (let i = 0; i < stamps.length; i += 500) {
    const { error } = await sb.from('content_stamps').insert(stamps.slice(i, i + 500));
    if (error) throw new Error(`content_stamps: ${error.message}`);
  }
  console.log(`\nwrote ${stamps.length}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
