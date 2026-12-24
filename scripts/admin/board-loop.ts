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
 *   · it waits while the Codex plan has no allowance (`researchWait`): a plan
 *     that fails for want of it would leave the photos paid for and no board.
 *
 * Usage (from apps/web; the environment is the reference worktree's):
 *   pnpm board:loop                  # for good (launchd)
 *   pnpm board:loop --list           # what is next and how many are left; spends nothing
 *   pnpm board:loop --once           # one batch now, then stop
 *   pnpm board:loop --per-hour 6     # a batch of another size
 *
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { limitsLine, researchWait } from '../../apps/web/lib/fmls-stats/research-queue.js';
import { sameName } from '../../apps/web/lib/fmls-stats/target-queue.js';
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

/** What the batch said of each community this job has tried: `ok` or its failure. */
function readTried(): Record<string, { at: string; said: string }> {
  return existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')).tried : {};
}

function keepTried(tried: Record<string, { at: string; said: string }>) {
  mkdirSync(join(homedir(), '.config', 'percho'), { recursive: true });
  writeFileSync(STATE, `${JSON.stringify({ tried }, null, 1)}\n`);
}

/**
 * The targets a board is made for next: researched, not started, never tried
 * by this job — and under the target's own name. A row of a longer or shorter
 * name (`pickRow` takes "Vinings Run" for Vinings, "Atlantic Station" for the
 * tower The Atlantic) may be another place: those are held for a person.
 */
async function nextTargets() {
  const tried = readTried();
  const { boards } = await readTargetQueue(sb);
  const untried = boards.filter((t) => t.row && !tried[t.row.slug]);
  return {
    left: untried.filter((t) => t.row && sameName(t.fmlsKey, t.row.name)),
    held: untried.filter((t) => t.row && !sameName(t.fmlsKey, t.row.name)),
  };
}

/**
 * One `tour:batch --board`. What it says of each community is kept as it is
 * said — `ok` once its board is on /review, else the reason — and a community
 * it said nothing of is kept as that, so none is paid for twice.
 */
async function runBatch(slugs: string[]): Promise<{ ok: number; failed: number }> {
  const logs = join(LOGS, new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'));
  mkdirSync(logs, { recursive: true });
  const child = spawn('pnpm', ['--silent', 'tour:batch', ...slugs, '--board', '--logs', logs], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const said = new Map<string, string>();
  const keep = (slug: string, what: string) => {
    said.set(slug, what);
    keepTried({ ...readTried(), [slug]: { at: new Date().toISOString(), said: what } });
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
  return { ok, failed: slugs.length - ok };
}

async function main() {
  const perHour = Number(argv[argv.indexOf('--per-hour') + 1]) || 10;
  if (argv.includes('--list')) {
    const { left, held } = await nextTargets();
    for (const t of left.slice(0, perHour))
      console.log(`#${t.rank} ${t.name} (${t.city}, ${t.form}) → ${t.row?.slug}`);
    console.log(`\n${left.length} to take to a board`);
    for (const t of held)
      console.log(
        `  held, the row's name differs: #${t.rank} ${t.name} (${t.city}) → ${t.row?.name}`,
      );
    const failed = Object.entries(readTried()).filter(([, v]) => v.said !== 'ok');
    for (const [slug, v] of failed) console.log(`  tried, failed: ${slug} — ${v.said}`);
    return;
  }

  const once = argv.includes('--once');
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
      const { left } = await nextTargets();
      const batch = left.slice(0, perHour);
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
      const { ok, failed } = await runBatch(batch.flatMap((t) => (t.row ? [t.row.slug] : [])));
      const minutes = Math.round((Date.now() - started) / MINUTE);
      say(`${ok} on /review, ${failed} failed; ${minutes} min`);
      if (once) return;
      // The hour's ten are done: the next batch starts on the hour after this one began.
      await sleep(Math.max(MINUTE, started + HOUR - Date.now()));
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
