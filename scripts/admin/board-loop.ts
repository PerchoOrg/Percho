/**
 * Take the researched film targets to their boards, ten an hour, for as long
 * as there are any (phase1219).
 *
 * Owner 2026-12-24, with 436 targets researched and about 150 of them without
 * a board: 「启动后台程序 每小时跑10个」. launchd keeps this running
 * (`com.percho.board-loop.plist`), as it does `research-loop.ts`.
 *
 * Each hour: the next ten targets by rank that hold research and whose film
 * has not been started (`boardQueue`, tested) go through `pnpm tour:batch …
 * --board` — research carried, the photos, the plan, nothing rendered — and
 * land on /review. One batch at a time: an hour that is not enough for ten
 * makes the next batch late, never two at once.
 *
 * This spends: about 75 cents a community on Google Maps and Gemini (the two
 * batches of 2026-12-23), and a plan's worth of the Codex week. So:
 *   · a community is tried ONCE. What the batch said of it is kept in
 *     `~/.config/percho/board-loop.json`, and one that failed is left for a
 *     person — never run again by this job;
 *   · but not when the failure is not its own (phase1304): Gemini's credit
 *     gone, the disk full, the Codex allowance spent, the network down. That
 *     community is held, to be taken again (three times at the most), and
 *     while such a batch is the last one the job takes ONE community at a
 *     time, an hour later, then two, four, eight, twelve — on 2026-12-25 an
 *     empty credit spent the one try of 33 communities in three hours
 *     (`apps/web/lib/fmls-stats/board-try.ts`, tested);
 *   · it goes down the list by what each target sells, as far as its reach
 *     (phase1304): the first list made by hand, until this job's plist says
 *     `--through-rank N` or `--lists …` — the owner's word, since every board
 *     costs;
 *   · which row is a target's is settled before it comes here (`settleRow`,
 *     phase1235): never a row of another name, unless its film was begun;
 *   · it waits while the Codex plan has no allowance (`researchWait`): a plan
 *     that fails for want of it would leave the photos paid for and no board.
 *
 * Usage (from apps/web; the environment is the reference worktree's):
 *   pnpm board:loop                  # for good (launchd)
 *   pnpm board:loop --list           # what is next and how many are left; spends nothing
 *   pnpm board:loop --once           # one batch now, then stop
 *   pnpm board:loop --per-hour 6     # a batch of another size
 *   pnpm board:loop --through-rank 900   # every target to that rank among all
 *   pnpm board:loop --lists 1,2          # only what was first on those lists
 *
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import {
  type BoardLoopState,
  hoursAfterOutage,
  keepOutcome,
  outageOf,
} from '../../apps/web/lib/fmls-stats/board-try.js';
import { limitsLine, researchWait } from '../../apps/web/lib/fmls-stats/research-queue.js';
import { parseReach, reachLine } from '../../apps/web/lib/fmls-stats/target-queue.js';
import { readCodexLimits } from '../../apps/web/lib/insights/codex.js';
import { readTargetQueue, targetDb } from './target-queue-rows.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const STATE = join(homedir(), '.config', 'percho', 'board-loop.json');
const LOGS = join(homedir(), 'Library', 'Logs', 'percho-board-loop');

const sb = targetDb();
const argv = process.argv.slice(2);
const say = (line: string) => console.log(`${new Date().toISOString().slice(0, 16)}Z ${line}`);
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Boards spend: the first list alone, until the owner's word puts another reach in the plist. */
const REACH = parseReach(argv, { lists: [1] });

/** What the batch said of each community this job has tried, and those an outage stopped. */
function readState(): BoardLoopState {
  const kept = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {};
  return { tried: kept.tried ?? {}, held: kept.held ?? {} };
}

function keepState(state: BoardLoopState) {
  mkdirSync(join(homedir(), '.config', 'percho'), { recursive: true });
  writeFileSync(STATE, `${JSON.stringify(state, null, 1)}\n`);
}

/** The targets a board is made for next: researched, not started, never tried by this job. */
async function nextTargets() {
  const { tried } = readState();
  const { boards } = await readTargetQueue(sb, REACH);
  return boards.filter((t) => t.row && !tried[t.row.slug]);
}

/**
 * One `tour:batch --board`. What it says of each community is kept as it is
 * said — `ok` once its board is on /review, else the reason — and a community
 * it said nothing of is kept as that, so none is paid for twice.
 */
async function runBatch(
  slugs: string[],
): Promise<{ ok: number; failed: number; outages: string[] }> {
  const logs = join(LOGS, new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'));
  mkdirSync(logs, { recursive: true });
  const child = spawn('pnpm', ['--silent', 'tour:batch', ...slugs, '--board', '--logs', logs], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const said = new Map<string, string>();
  const before = readState();
  const keep = (slug: string, what: string) => {
    said.set(slug, what);
    // From what stood before the batch: a second line about a community is not a second try.
    const now = readState();
    const tried = { ...now.tried };
    const held = { ...(now.held ?? {}) };
    delete tried[slug];
    delete held[slug];
    const was = before.held?.[slug];
    if (was) held[slug] = was;
    keepState(keepOutcome({ tried, held }, slug, what, new Date().toISOString()));
  };
  createInterface({ input: child.stdout }).on('line', (line) => {
    // "FAIL <slug> — <why>" when a step stopped; "     <slug> — on /review as board v1"
    // or "     <slug> — no board: <why>" once its plan is made.
    const [, mark, slug, what] = /^(FAIL|\s+)\s*(\S+) — (.*)$/.exec(line) ?? [];
    if (!slug || what === undefined || !slugs.includes(slug)) return;
    if (mark === 'FAIL') keep(slug, what);
    else if (what.startsWith('on /review')) keep(slug, 'ok');
    else if (what.startsWith('no board')) keep(slug, what);
  });
  await new Promise((done) => child.on('close', done));
  for (const slug of slugs) {
    if (!said.has(slug)) keep(slug, `nothing said of it by the batch (${logs})`);
    const what = said.get(slug);
    if (what !== 'ok') say(`  FAILED ${slug} — ${what} (${join(logs, `${slug}.log`)})`);
  }
  const ok = slugs.filter((slug) => said.get(slug) === 'ok').length;
  const outages = [...new Set(slugs.flatMap((slug) => outageOf(said.get(slug) ?? '') ?? []))];
  return { ok, failed: slugs.length - ok, outages };
}

async function main() {
  const perHour = Number(argv[argv.indexOf('--per-hour') + 1]) || 10;
  if (argv.includes('--list')) {
    const left = await nextTargets();
    for (const t of left.slice(0, perHour))
      console.log(`#${t.rank} ${t.name} (${t.city}, ${t.form}) → ${t.row?.slug}`);
    console.log(`\n${left.length} to take to a board (${reachLine(REACH)})`);
    const state = readState();
    for (const [slug, v] of Object.entries(state.held ?? {}))
      console.log(`  held by an outage (${v.times}), to be taken again: ${slug} — ${v.said}`);
    const failed = Object.entries(state.tried).filter(([, v]) => v.said !== 'ok');
    for (const [slug, v] of failed) console.log(`  tried, failed: ${slug} — ${v.said}`);
    return;
  }

  const once = argv.includes('--once');
  /** Batches in a row that an outage stopped: the next is one community, and later. */
  let outagesInARow = 0;
  let waiting = '';
  /** Said once, not at every look. */
  const wait = async (why: string, ms: number) => {
    if (why !== waiting) say(`waiting: ${why}`);
    waiting = why;
    await sleep(ms);
  };
  for (;;) {
    try {
      const limits = await readCodexLimits();
      const hold = researchWait(limits);
      if (hold) {
        if (once) return say(`not started: ${hold.why}`);
        await wait(hold.why, 30 * MINUTE);
        continue;
      }
      const left = await nextTargets();
      const batch = left.slice(0, outagesInARow > 0 ? 1 : perHour);
      if (batch.length === 0) {
        if (once) return say('nothing to take to a board');
        await wait('nothing to take to a board', 6 * HOUR);
        continue;
      }
      waiting = '';
      const started = Date.now();
      say(
        `${batch.length} of ${left.length}: ${batch.map((t) => `#${t.rank} ${t.row?.slug}`).join(', ')}; ${limitsLine(limits)} before`,
      );
      const { ok, failed, outages } = await runBatch(
        batch.flatMap((t) => (t.row ? [t.row.slug] : [])),
      );
      const minutes = Math.round((Date.now() - started) / MINUTE);
      say(`${ok} on /review, ${failed} failed; ${minutes} min`);
      if (once) return;
      outagesInARow = outages.length > 0 ? outagesInARow + 1 : 0;
      const hours = outagesInARow > 0 ? hoursAfterOutage(outagesInARow) : 1;
      if (outagesInARow > 0) {
        say(
          `stopped by an outage, not the communities' own (${outages.join(', ')}): one community in ${hours} h, ten an hour again once a batch comes back clean`,
        );
      }
      // The hour's ten are done: the next batch starts on the hour after this one began.
      await sleep(Math.max(MINUTE, started + hours * HOUR - Date.now()));
    } catch (err) {
      say(`FAILED ${(err as Error).message}`);
      if (once) process.exit(1);
      await sleep(10 * MINUTE);
    }
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
