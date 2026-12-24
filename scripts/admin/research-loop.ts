/**
 * Research the film targets ahead of their films, one after the other, for as
 * long as the Codex plan has allowance (phase1189).
 *
 * Owner 2026-12-23: 「从现在开始 不间断的用codex跑research 不要浪费5h的额度
 * 你来决定用什么方式触发。选择下一个community 的方式就是从admin fmls phase 1
 * target里按照从大到小的顺序」. launchd keeps this running
 * (`com.percho.codex-research.plist`), as it does `pnpm spotlights --watch`.
 *
 * Each turn: read the plan's windows (no model call); when there is room,
 * take the first targets by rank with a Percho row and no research — one, or
 * as many as `--parallel` says — and run the pipeline's own `research` step
 * for each on a run that holds nothing else. A
 * film started later carries the answer (`carriedResearch`, phase707), and
 * until then the run is not a film started (`startedOf`). When a window is
 * spent, the five hours or the week, it waits for the reset; which targets are
 * taken is `apps/web/lib/fmls-stats/research-queue.ts` (tested).
 *
 * It runs beside the films being made (phase1193). On Plus it stepped aside
 * for them: twelve films' plans emptied the five-hour window in half an hour.
 * The plan above it has the week alone, and no short window to be emptied.
 *
 * Research only. `resolve` and everything after it spend on Google Maps.
 *
 * Since phase1233 it reads all three lists (`film_targets` phase 1, 2, 3), in
 * that order; gives a target with no Percho row a row at the middle of its
 * sales, unless a row of a like name stands near (owner: 「没有就建 不用再问了
 * 除非有conflict」 — `makeMissingRows`); and stops short of the end of the
 * Codex week by what the board loop still needs (`keptForBoards`), since three
 * lists are more than a week holds and the boards are what he is waiting for.
 *
 * Usage (from apps/web; reads the reference worktree's .env.local):
 *   pnpm research:loop                # for good (launchd)
 *   pnpm research:loop --parallel 16  # sixteen at once (launchd's setting since phase1225)
 *   pnpm research:loop --once         # one round, then stop
 *   pnpm research:loop --list [--take 30]   # what is next and what is passed over; asks nothing
 *
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */

import { spawnSync } from 'node:child_process';
import {
  keptForBoards,
  limitsLine,
  researchWait,
} from '../../apps/web/lib/fmls-stats/research-queue.js';
import { sameName } from '../../apps/web/lib/fmls-stats/target-queue.js';
import { readCodexLimits } from '../../apps/web/lib/insights/codex.js';
import { runResearch } from '../../apps/web/lib/poi/tour-steps/research.js';
import { COMMUNITY_TOUR } from '../../apps/web/lib/poi/tour-steps/scope.js';
import { getRun } from '../../apps/web/lib/poi/tour-steps/shared.js';
import { PHASE_RANKS, makeMissingRows, readTargetQueue, targetDb } from './target-queue-rows.js';

const MINUTE = 60_000;
/** A reset can come early, and the plan is shared: never sleep longer than this. */
const LOOK_AGAIN_MS = 30 * MINUTE;
/** A community that failed this often is left for a person; the next is taken. */
const TRIES = 2;

const sb = targetDb();

const argv = process.argv.slice(2);
const say = (line: string) => console.log(`${new Date().toISOString().slice(0, 16)}Z ${line}`);
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
/**
 * Research runs ahead through every list there is; boards, which spend, stay on
 * the first until the owner says otherwise (`board-loop.ts`).
 */
const readQueue = async () => {
  const queue = await readTargetQueue(sb, [1, 2, 3]);
  // A row of a longer or shorter name may be another place ("Chestatee Bend" for
  // Chestatee): not researched under the target's rank, named for a person.
  const own = (t: (typeof queue.ready)[number]) => !!t.row && sameName(t.fmlsKey, t.row.name);
  return {
    ready: queue.ready.filter(own),
    other: queue.ready.filter((t) => !own(t)),
    held: queue.held,
    missing: queue.held.filter((h) => h.why === 'no_row').map((h) => h.target),
    // The boards the board loop has still to make: the first list's alone.
    boardsLeft: queue.boards.filter((t) => t.rank < PHASE_RANKS).length,
    rows: queue.rows,
    countyOf: queue.countyOf,
  };
};

/** The pages of rows just made, by the one writer of a community's profile. */
function writeProfiles(slugs: string[]) {
  for (let i = 0; i < slugs.length; i += 60) {
    const run = spawnSync(
      'pnpm',
      ['--silent', 'community:profile', ...slugs.slice(i, i + 60), '--apply'],
      { stdio: ['ignore', 'ignore', 'inherit'] },
    );
    if (run.status !== 0) say(`FAILED community:profile for ${slugs.slice(i, i + 60).join(' ')}`);
  }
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

async function main() {
  if (argv.includes('--list')) {
    const take = Number(argv[argv.indexOf('--take') + 1]) || 30;
    const { ready, other, held, missing, rows, countyOf } = await readQueue();
    const rowsToMake = await makeMissingRows(sb, missing, rows, countyOf, false);
    for (const t of ready.slice(0, take))
      console.log(`#${t.rank} ${t.name} (${t.city}, ${t.form}) → ${t.row?.slug}`);
    const why = new Map<string, number>();
    for (const h of held) why.set(h.why, (why.get(h.why) ?? 0) + 1);
    console.log(`\n${ready.length} to research`);
    console.log(`passed over: ${[...why].map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`);
    console.log(`${rowsToMake.made.length} with no row, to be given one`);
    for (const t of other)
      console.log(`  the row's name differs: #${t.rank} ${t.name} (${t.city}) → ${t.row?.name}`);
    for (const c of rowsToMake.conflicts)
      console.log(
        `  no row, and a like name stands near: #${c.target.rank} ${c.target.name} (${c.target.city}) ← ${c.row.name} (${c.row.slug})`,
      );
    for (const h of held.filter((x) => x.why === 'name'))
      console.log(`  ${h.why} #${h.target.rank} ${h.target.name} (${h.target.city})`);
    return;
  }

  const once = argv.includes('--once');
  /** How many are researched at once (owner 2026-12-24: 「改成4」, then 「并发改成16」). */
  const parallel = Number(argv[argv.indexOf('--parallel') + 1]) || 1;
  const failed = new Map<string, number>();
  /** Targets a row was tried for since the job started: once each. */
  const rowTried = new Set<string>();
  let waiting = '';
  /** Said once, not at every look. */
  const wait = async (why: string, ms: number) => {
    if (why !== waiting) say(`waiting: ${why}`);
    waiting = why;
    await sleep(ms);
  };
  for (;;) {
    try {
      const queue = await readQueue();
      // A target with no row is given one, unless a like name stands near it.
      const rowless = queue.missing.filter((t) => !rowTried.has(t.fmlsKey));
      if (rowless.length > 0) {
        for (const t of rowless) rowTried.add(t.fmlsKey);
        const { made, conflicts } = await makeMissingRows(
          sb,
          rowless,
          queue.rows,
          queue.countyOf,
          true,
        );
        if (made.length + conflicts.length > 0)
          say(`${made.length} rows made, ${conflicts.length} left for a person (a like name near)`);
        if (made.length > 0) {
          writeProfiles(made);
          continue;
        }
      }
      const limits = await readCodexLimits();
      const hold = researchWait(limits, keptForBoards(queue.boardsLeft));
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
      const { ready } = queue;
      const round = ready
        .filter((t) => t.row && (failed.get(t.row.id) ?? 0) < TRIES)
        .slice(0, parallel);
      if (round.length === 0) {
        if (once) return;
        await wait(
          `nothing to research (${ready.length} left after ${TRIES} failures)`,
          6 * 60 * MINUTE,
        );
        continue;
      }
      waiting = '';
      const used = `${limitsLine(limits)} before`;
      // The round's communities at once, each a Codex run of its own; the next
      // round when the slowest has answered.
      const spent = await Promise.all(
        round.map(async (next) => {
          const row = next.row;
          if (!row) return false;
          const head = `#${next.rank} ${next.name} (${next.city}) → ${row.slug}`;
          const started = Date.now();
          try {
            const run = await getRun(sb, await runFor(row.id), COMMUNITY_TOUR);
            if (!run) throw new Error(`the run for ${row.slug} vanished`);
            const result = await runResearch(sb, run);
            if (!result.ok) throw new Error(result.error ?? 'research failed');
            const after = await getRun(sb, run.id, COMMUNITY_TOUR);
            const places = (
              after?.step_results as {
                agent_research?: { agents?: { gemini_a?: { parsed?: { pois?: unknown[] } } } };
              } | null
            )?.agent_research?.agents?.gemini_a?.parsed?.pois?.length;
            say(
              `${head} … ${places ?? 0} places, ${Math.round((Date.now() - started) / 1000)} s; ${used}`,
            );
            return false;
          } catch (err) {
            const why = (err as Error).message;
            const limit = /usage limit/i.test(why);
            if (!limit) failed.set(row.id, (failed.get(row.id) ?? 0) + 1);
            say(`${head} … FAILED ${why.slice(-200)}`);
            return limit;
          }
        }),
      );
      // The windows above say when; a limit they did not show yet is looked at again soon.
      if (spent.some(Boolean) && !once) await sleep(10 * MINUTE);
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
