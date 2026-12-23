/**
 * Research the film targets ahead of their films, one after the other, for as
 * long as the Codex plan has allowance (phase1189).
 *
 * Owner 2026-12-23: 「从现在开始 不间断的用codex跑research 不要浪费5h的额度
 * 你来决定用什么方式触发。选择下一个community 的方式就是从admin fmls phase 1
 * target里按照从大到小的顺序」. launchd keeps this running
 * (`com.percho.codex-research.plist`), as it does `pnpm spotlights --watch`.
 *
 * Each turn: read the plan's two windows (no model call); when there is room,
 * take the first target by rank with a Percho row and no research, and run the
 * pipeline's own `research` step for it on a run that holds nothing else. A
 * film started later carries the answer (`carriedResearch`, phase707), and
 * until then the run is not a film started (`startedOf`). When a window is
 * spent it waits for the reset; which targets are taken and how much of the
 * week is left alone is `apps/web/lib/fmls-stats/research-queue.ts` (tested).
 *
 * It steps aside while a film is being made (`pnpm tour`, `pnpm tour:batch`):
 * their narration asks the same plan, and a film that fails for want of
 * allowance costs more than research that starts an hour later.
 *
 * Research only. `resolve` and everything after it spend on Google Maps.
 *
 * Usage (from apps/web; reads the reference worktree's .env.local):
 *   pnpm research:loop                # for good (launchd)
 *   pnpm research:loop --once         # one community now, a film being made or not; then stop
 *   pnpm research:loop --list [--take 30]   # what is next and what is passed over; asks nothing
 *
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { communityNameIssue } from '../../apps/web/lib/communities/explore-audit.js';
import {
  type RunMark,
  researchQueue,
  researchWait,
  researchedOf,
  startedOf,
} from '../../apps/web/lib/fmls-stats/research-queue.js';
import { type QueueRow, pickRow } from '../../apps/web/lib/fmls-stats/target-queue.js';
import type { TargetForm } from '../../apps/web/lib/fmls-stats/targets.js';
import { readCodexLimits } from '../../apps/web/lib/insights/codex.js';
import { runResearch } from '../../apps/web/lib/poi/tour-steps/research.js';
import { COMMUNITY_TOUR } from '../../apps/web/lib/poi/tour-steps/scope.js';
import { getRun } from '../../apps/web/lib/poi/tour-steps/shared.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';

const PHASE = 1;
const MINUTE = 60_000;
/** A reset can come early, and the plan is shared: never sleep longer than this. */
const LOOK_AGAIN_MS = 30 * MINUTE;
/** A community that failed this often is left for a person; the next is taken. */
const TRIES = 2;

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
// biome-ignore lint/suspicious/noExplicitAny: the step modules take TourDb
const sb: any = createClient(url, key, { auth: { persistSession: false } });

const argv = process.argv.slice(2);
const say = (line: string) => console.log(`${new Date().toISOString().slice(0, 16)}Z ${line}`);
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The targets by rank, each with its Percho row, and what the runs say of them. */
async function readQueue() {
  const [targets, runs, rows] = await Promise.all([
    readAllPages((from, to) =>
      sb
        .from('film_targets')
        .select('fmls_key, name, city, form, rank, lat, lng')
        .eq('phase', PHASE)
        .eq('kind', 'community')
        .order('rank')
        .range(from, to),
    ) as Promise<
      Array<{
        fmls_key: string;
        name: string;
        city: string;
        form: string | null;
        rank: number;
        lat: number | null;
        lng: number | null;
      }>
    >,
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
        .from('communities')
        .select('id, slug, name, lat, lng, source')
        .not('lat', 'is', null)
        .order('id')
        .range(from, to),
    ) as Promise<QueueRow[]>,
  ]);
  const started = startedOf(runs);
  const researched = researchedOf(runs);
  const worked = new Set([...started, ...researched]);
  return researchQueue({
    targets: targets.map((t) => ({
      fmlsKey: t.fmls_key,
      name: t.name,
      city: t.city,
      form: t.form as TargetForm | null,
      rank: t.rank,
      lat: t.lat,
      lng: t.lng,
      row: pickRow({ fmlsKey: t.fmls_key, lat: t.lat, lng: t.lng }, rows, worked),
    })),
    researched,
    started,
    nameIssue: communityNameIssue,
  });
}

/** The run research is kept on: one an earlier try left empty, or a new one. */
async function runFor(communityId: string): Promise<string> {
  const { data: left } = await sb
    .from('community_tour_runs')
    .select('id, ok:step_results->agent_research->agents->gemini_a->ok')
    .eq('community_id', communityId)
    .eq('status', 'researching')
    .is('step_results->spotlight', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (left && left.ok !== true) return left.id as string;
  const { data: created, error } = await sb
    .from('community_tour_runs')
    .insert({ community_id: communityId, step_results: {} })
    .select('id')
    .single();
  if (error || !created) throw new Error(`Could not create run: ${error?.message}`);
  return created.id as string;
}

/** A film being made on this Mac: its steps ask the same plan. */
function filmRunning(): boolean {
  return spawnSync('pgrep', ['-f', 'run-community-(tour|batch)\\.ts']).status === 0;
}

async function main() {
  if (argv.includes('--list')) {
    const take = Number(argv[argv.indexOf('--take') + 1]) || 30;
    const { ready, held } = await readQueue();
    for (const t of ready.slice(0, take))
      console.log(`#${t.rank} ${t.name} (${t.city}, ${t.form}) → ${t.row?.slug}`);
    const why = new Map<string, number>();
    for (const h of held) why.set(h.why, (why.get(h.why) ?? 0) + 1);
    console.log(`\n${ready.length} to research`);
    console.log(`passed over: ${[...why].map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`);
    for (const h of held.filter((x) => x.why === 'no_row' || x.why === 'name'))
      console.log(`  ${h.why} #${h.target.rank} ${h.target.name} (${h.target.city})`);
    return;
  }

  const once = argv.includes('--once');
  const failed = new Map<string, number>();
  let waiting = '';
  /** Said once, not at every look. */
  const wait = async (why: string, ms: number) => {
    if (why !== waiting) say(`waiting: ${why}`);
    waiting = why;
    await sleep(ms);
  };
  for (;;) {
    try {
      if (!once && filmRunning()) {
        await wait('a film is being made', 2 * MINUTE);
        continue;
      }
      const limits = await readCodexLimits();
      const hold = researchWait(limits, Date.now());
      if (hold) {
        const until = hold.until
          ? ` until ${new Date(hold.until).toISOString().slice(0, 16)}Z`
          : '';
        if (once) return say(`not asked: ${hold.why}${until}`);
        await wait(
          `${hold.why}${until}`,
          Math.min(LOOK_AGAIN_MS, Math.max(MINUTE, (hold.until ?? 0) + MINUTE - Date.now())),
        );
        continue;
      }
      const { ready } = await readQueue();
      const next = ready.find((t) => (failed.get(t.row?.id ?? '') ?? 0) < TRIES);
      if (!next?.row) {
        if (once) return;
        await wait(
          `nothing to research (${ready.length} left after ${TRIES} failures)`,
          6 * 60 * MINUTE,
        );
        continue;
      }
      waiting = '';
      const { row } = next;
      const started = Date.now();
      const run = await getRun(sb, await runFor(row.id), COMMUNITY_TOUR);
      if (!run) throw new Error(`the run for ${row.slug} vanished`);
      const result = await runResearch(sb, run);
      const used = `5h ${limits.primary?.usedPercent ?? '?'}% · week ${limits.secondary?.usedPercent ?? '?'}% before`;
      const head = `#${next.rank} ${next.name} (${next.city}) → ${row.slug}`;
      if (result.ok) {
        const after = await getRun(sb, run.id, COMMUNITY_TOUR);
        const places = (
          after?.step_results as {
            agent_research?: { agents?: { gemini_a?: { parsed?: { pois?: unknown[] } } } };
          } | null
        )?.agent_research?.agents?.gemini_a?.parsed?.pois?.length;
        say(
          `${head} … ${places ?? 0} places, ${Math.round((Date.now() - started) / 1000)} s; ${used}`,
        );
      } else {
        const spent = /usage limit/i.test(result.error ?? '');
        if (!spent) failed.set(row.id, (failed.get(row.id) ?? 0) + 1);
        say(`${head} … FAILED ${(result.error ?? 'research failed').slice(-200)}`);
        // The windows above say when; a limit they did not show yet is looked at again soon.
        if (spent) await sleep(10 * MINUTE);
      }
      if (once) return;
    } catch (err) {
      say(`FAILED ${(err as Error).message}`);
      if (once) process.exit(1);
      await sleep(5 * MINUTE);
    }
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
