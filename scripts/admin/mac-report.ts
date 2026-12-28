/**
 * The Mac mini reports on itself (phase605).
 *
 * Everything the admin's Mac mini page shows about the machine — every launchd
 * agent of ours, its pid, load, memory, disk, the tail of each log — can only
 * be read on the Mac, and the page is opened on percho.co. So the Mac writes
 * it down twice a minute:
 *
 *   host_status    the latest full reading, one row
 *   host_samples   load / memory / agents up, every five minutes (eight days kept)
 *   spend_daily    the pipeline's spend ledgers added up per day, with each
 *                  sample (phase1038 — they are files on this Mac)
 *   cloud_costs    Google's billed spend this month, pulled from Pub/Sub with
 *                  each sample (phase1041)
 *
 * and, with each report, runs what the page has left for it in
 * `host_commands`: a service restarted, started, stopped or drained
 * (phase1268), or one of the two film steps that
 * only run here (`listings`, `explore` — phase614), or a storyboard's next
 * piece of work from /review (`board`: re-plan, render, put on show —
 * phase1032). Nothing reaches into the Mac from outside; it asks.
 *
 * The email when something is down is not sent from here: a Mac that is off
 * cannot say so. `host_watch()` in the database reads `problems` and the
 * report's age every five minutes (`20261203090000_host_health.sql`).
 *
 * launchd keeps this running (`com.percho.mac-report.plist`). Like the share
 * cuts, it never ends and does each report in a process of its own, so a
 * merged change is the code of the next report and nobody restarts this.
 * After loading the plist: `launchctl kickstart gui/$(id -u)/com.percho.mac-report`.
 *
 * Usage, from apps/web:
 *   pnpm mac-report --once     # one report, and any waiting restart
 *   pnpm mac-report --dry      # print the report, write nothing
 *   pnpm mac-report            # every 30 s, for good (launchd)
 *   pnpm mac-report --command <id>   # run one queued film step (started by --once)
 *
 * Runs with the service role from scripts/admin/ (CLAUDE.md §3).
 */
import { execFile, spawn, spawnSync } from 'node:child_process';
import { existsSync, openSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { type SupabaseClient, createClient } from '@supabase/supabase-js';
import {
  BILLING_PROJECT,
  BILLING_SUBSCRIPTION,
  parsePulled,
} from '../../apps/web/lib/spend/cloud-costs.js';
import { spendRows } from '../../apps/web/lib/spend/ledgers.js';
import { dayKey } from '../../apps/web/lib/usage/summary.js';
import { deriveAlerts } from '../../apps/web/lib/worker-hub/alerts.js';
import {
  findManaged,
  loadProcesses,
  loadSystem,
  runServiceAction,
  tailLog,
} from '../../apps/web/lib/worker-hub/host.js';
import { isMacStep } from '../../apps/web/lib/worker-hub/mac-steps.js';
import { parseHostReport } from '../../apps/web/lib/worker-hub/report-schema.js';
import {
  HOST_NAME,
  type HostReport,
  type HostTunnel,
  REPORT_LOG_LINES,
  clipLogLines,
  problemsFrom,
  sampleFrom,
  toStart,
  withRunTimes,
} from '../../apps/web/lib/worker-hub/report.js';
import { SERVICE_ACTIONS, mayAsk } from '../../apps/web/lib/worker-hub/services.js';
import {
  type HostWatched,
  parseDbDisk,
  voicesToday,
} from '../../apps/web/lib/worker-hub/watched.js';
import { macStepArgs } from '../../apps/web/lib/zod/mac-steps.js';

const EVERY_MS = 30_000;
const SAMPLE_EVERY_MS = 5 * 60_000;
/** Days of the spend ledgers re-added into `spend_daily` with each sample. */
const SPEND_DAYS = 35;
/** What is watched moves slowly, and reading Codex's week starts a program of its own. */
const WATCHED_EVERY_MS = 10 * 60_000;
const KEEP_SAMPLES_MS = 8 * 86_400_000;
/** A restart nobody ran within this long was asked of a Mac that was away. */
const COMMAND_TTL_MS = 10 * 60_000;
/**
 * Storyboard work at once (phase1032): renders contend for the render workers,
 * as `tour:batch` runs three. The rest wait their turn — not expired. Five
 * since phase1265 (owner 2026-12-25: 「能再快点吗？我看cpu还有空间」 — three
 * left a third of the fourteen cores idle with 65 boards waiting).
 */
const BOARD_PARALLEL = 5;
/**
 * No board's work runs longer (a render two hours, then its film put on show).
 * One begun before this is a process that died, and holds no place.
 */
const BOARD_LONGEST_MS = 3 * 60 * 60_000;

const exec = promisify(execFile);
const stamp = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const say = (line: string) => console.log(`${stamp()} ${line}`);
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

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

/** ngrok carries Metro to the owner's phone; its address is on its command line. */
async function readTunnel(): Promise<HostTunnel> {
  try {
    const { stdout } = await exec('/usr/bin/pgrep', ['-lf', 'ngrok http'], { timeout: 4000 });
    const line = stdout.split('\n').find((l) => l.includes('ngrok'));
    if (!line) return { running: false, url: null };
    return { running: true, url: line.match(/--url[= ](\S+)/)?.[1] ?? null };
  } catch {
    // pgrep exits 1 when nothing matches.
    return { running: false, url: null };
  }
}

/** The disk the database lives on, off the project's own metrics page. */
async function readDbDisk(): Promise<HostWatched['db']> {
  const auth = Buffer.from(`service_role:${process.env.SUPABASE_SERVICE_ROLE_KEY}`);
  const res = await fetch(
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/customer/v1/privileged/metrics`,
    {
      headers: { Authorization: `Basic ${auth.toString('base64')}` },
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!res.ok) throw new Error(`metrics ${res.status}`);
  return parseDbDisk(await res.text());
}

async function readFiles(sb: SupabaseClient): Promise<HostWatched['files']> {
  const { data, error } = await sb.rpc('storage_bytes');
  if (error) throw new Error(error.message);
  return { bytes: Number(data) };
}

async function readHomes(sb: SupabaseClient, now: number): Promise<HostWatched['homes']> {
  const homes = () =>
    sb
      .from('listings')
      .select('id', { count: 'exact', head: true })
      .eq('source', 'fmls_bridge')
      .eq('status', 'active');
  const since = (hours: number) => new Date(now - hours * 3_600_000).toISOString();
  const [live, day, two, last] = await Promise.all([
    homes(),
    homes().gte('created_at', since(24)),
    homes().gte('created_at', since(48)),
    sb
      .from('listings')
      .select('fmls_synced_at')
      .eq('source', 'fmls_bridge')
      .not('fmls_synced_at', 'is', null)
      .order('fmls_synced_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  for (const r of [live, day, two, last]) if (r.error) throw new Error(r.error.message);
  return {
    live: live.count ?? 0,
    syncedAt: last.data?.fmls_synced_at ?? null,
    new24h: day.count ?? 0,
    new48h: two.count ?? 0,
  };
}

/** The day's voices; null until a render worker has written one down. */
async function readVoices(now: number): Promise<HostWatched['voice']> {
  const file = join(homedir(), '.config', 'percho', 'tts-ledger.jsonl');
  return existsSync(file) ? voicesToday(readFileSync(file, 'utf8'), now) : null;
}

async function readCodexWeek(): Promise<HostWatched['codex']> {
  const { readCodexLimits } = await import('../../apps/web/lib/insights/codex.js');
  const { primary, secondary } = await readCodexLimits();
  // The week is the longer window; on some plans it is the only one.
  const week = secondary ?? primary;
  return week
    ? {
        usedPct: week.usedPercent,
        resetsAt: week.resetsAt ? new Date(week.resetsAt * 1000).toISOString() : null,
      }
    : null;
}

/**
 * What may run out or go quiet with nothing crashed (`watched.ts`). One that
 * cannot be read keeps what was last known of it and is a log line; the
 * health report never waits on any for long.
 */
async function readWatched(
  sb: SupabaseClient,
  before: HostWatched | null,
  at: string,
): Promise<HostWatched> {
  const now = Date.parse(at);
  if (before && now - Date.parse(before.at) < WATCHED_EVERY_MS) return before;
  const { streamStorage } = await import('../../apps/web/lib/cloudflare/stream.js');
  const or = <T>(what: string, read: Promise<T>, last: T | null | undefined): Promise<T | null> =>
    read.catch((e: unknown) => {
      say(`${what} not read: ${e instanceof Error ? e.message.split('\n')[0] : e}`);
      return last ?? null;
    });
  const [stream, codex, db, files, voice, homes] = await Promise.all([
    or('video storage', streamStorage(), before?.stream),
    or('codex week', readCodexWeek(), before?.codex),
    or('database disk', readDbDisk(), before?.db),
    or('file storage', readFiles(sb), before?.files),
    or('voices', readVoices(now), before?.voice),
    or('homes for sale', readHomes(sb, now), before?.homes),
  ]);
  return { at, stream, codex, db, files, voice, homes };
}

async function buildReport(
  sb: SupabaseClient,
  before: HostReport | null,
  at: string,
): Promise<HostReport> {
  const [loaded, system, tunnel, watched] = await Promise.all([
    loadProcesses(),
    loadSystem(),
    readTunnel(),
    readWatched(sb, before?.watched ?? null, at),
  ]);
  const processes = withRunTimes(loaded, before?.processes ?? null, at);

  const logs: Record<string, string[]> = {};
  await Promise.all(
    processes.map(async (p) => {
      if (!p.logPath) return;
      try {
        const tail = await tailLog(p.logPath, { limit: REPORT_LOG_LINES });
        logs[p.id] = clipLogLines(tail.lines.map((l) => l.text));
      } catch {
        // No log yet: an agent that has never written one.
      }
    }),
  );

  // Queues are judged from the database by the page; here only the Mac.
  const alerts = deriveAlerts({ processes, system, queues: [], watched });
  return {
    processes,
    system,
    logs,
    tunnel,
    problems: problemsFrom(alerts, before?.problems ?? null, at),
    watched,
  };
}

/**
 * The spend ledgers on this Mac, added up per day into `spend_daily`
 * (phase1038), with the five-minute sample. The last 35 days each time: the
 * files only grow, so a day's rows only ever go up. A failure is a log line —
 * the health report matters more.
 */
async function reportSpend(sb: SupabaseClient, now: number): Promise<void> {
  const ledger = (env: string, file: string) => {
    const p = process.env[env] ?? join(homedir(), '.config', 'percho', file);
    return existsSync(p) ? readFileSync(p, 'utf8') : '';
  };
  try {
    const since = dayKey(new Date(now - SPEND_DAYS * 86_400_000));
    const rows = spendRows(
      {
        claude: ledger('PERCHO_ANTHROPIC_LEDGER', 'anthropic-ledger.jsonl'),
        gemini: ledger('PERCHO_GEMINI_LEDGER', 'gemini-ledger.jsonl'),
        places: ledger('PERCHO_PLACES_LEDGER', 'places-ledger.jsonl'),
      },
      since,
    );
    const at = new Date(now).toISOString();
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await sb
        .from('spend_daily')
        .upsert(rows.slice(i, i + 500).map((r) => ({ ...r, updated_at: at })));
      if (error) throw new Error(error.message);
    }
  } catch (e) {
    say(`spend not written: ${e instanceof Error ? e.message : e}`);
  }
}

/**
 * Google's own spend so far this month (phase1041): the three "Percho
 * dashboard" budgets publish it to Pub/Sub several times a day; pulled here
 * with the owner's gcloud sign-in, written to `cloud_costs`, then
 * acknowledged — a message is only let go once it is stored.
 */
async function reportCloudCosts(sb: SupabaseClient): Promise<void> {
  const gcloud = process.env.PERCHO_GCLOUD ?? '/opt/homebrew/share/google-cloud-sdk/bin/gcloud';
  if (!existsSync(gcloud)) return;
  const project = `--project=${BILLING_PROJECT}`;
  try {
    const { stdout } = await exec(
      gcloud,
      [
        'pubsub',
        'subscriptions',
        'pull',
        BILLING_SUBSCRIPTION,
        project,
        '--limit=100',
        '--format=json',
      ],
      { timeout: 60_000 },
    );
    const { ackIds, rows } = parsePulled(JSON.parse(stdout || '[]'));
    if (rows.length > 0) {
      const { error } = await sb
        .from('cloud_costs')
        .upsert(rows, { onConflict: 'budget,published_at', ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    }
    if (ackIds.length > 0) {
      await exec(
        gcloud,
        [
          'pubsub',
          'subscriptions',
          'ack',
          BILLING_SUBSCRIPTION,
          project,
          `--ack-ids=${ackIds.join(',')}`,
        ],
        { timeout: 60_000 },
      );
    }
  } catch (e) {
    say(`cloud costs not written: ${e instanceof Error ? e.message.split('\n')[0] : e}`);
  }
}

async function once(dry: boolean): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not found in .env.local');
  }
  const sb = createClient(url, key);
  const now = Date.now();
  const at = new Date(now).toISOString();
  if (dry) {
    const report = await buildReport(sb, null, at);
    console.log(JSON.stringify({ ...report, logs: Object.keys(report.logs) }, null, 2));
    return;
  }

  const prev = await sb.from('host_status').select('payload').eq('host', HOST_NAME).maybeSingle();
  if (prev.error) throw new Error(`host_status read failed: ${prev.error.message}`);
  const before = prev.data ? parseHostReport(prev.data.payload) : null;

  const report = await buildReport(sb, before, at);

  const write = await sb
    .from('host_status')
    .upsert({ host: HOST_NAME, reported_at: at, payload: report });
  if (write.error) throw new Error(`host_status write failed: ${write.error.message}`);

  // What changed since the last report is the only thing worth a log line.
  const was = new Set((before?.problems ?? []).map((p) => p.key));
  const is = new Set(report.problems.map((p) => p.key));
  for (const p of report.problems) if (!was.has(p.key)) say(`wrong: ${p.title}`);
  for (const p of before?.problems ?? []) if (!is.has(p.key)) say(`cleared: ${p.title}`);

  // One that will not stay up is started each time and reported each time: the
  // problem lasts, and the email goes out.
  for (const id of toStart(report.processes)) {
    const spec = await findManaged(id);
    if (!spec) continue;
    say(`starting ${spec.label}: it had ended and launchd left it down`);
    await runServiceAction(spec, 'start').catch((e: unknown) =>
      say(`${spec.label} not started: ${e instanceof Error ? e.message : e}`),
    );
  }

  const last = await sb
    .from('host_samples')
    .select('at')
    .eq('host', HOST_NAME)
    .order('at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!last.data || now - new Date(last.data.at).getTime() >= SAMPLE_EVERY_MS - 5000) {
    const sample = await sb
      .from('host_samples')
      .insert({ host: HOST_NAME, ...sampleFrom(report, at) });
    if (sample.error) say(`sample not written: ${sample.error.message}`);
    await sb
      .from('host_samples')
      .delete()
      .eq('host', HOST_NAME)
      .lt('at', new Date(now - KEEP_SAMPLES_MS).toISOString());
    await reportSpend(sb, now);
    await reportCloudCosts(sb);
    // Photos refused since a board was opened leave it before anybody looks (phase1280).
    const { sweepRefused } = await import('../../apps/web/lib/review/boards.js');
    // biome-ignore lint/suspicious/noExplicitAny: lib/review takes TourDb; this client is untyped
    const swept = await sweepRefused(sb as any).catch((e: unknown) => {
      say(`boards not swept: ${e instanceof Error ? e.message : e}`);
      return 0;
    });
    if (swept > 0) say(`${swept} board(s) held a refused photo: planned again`);
  }

  const asked = () =>
    sb
      .from('host_commands')
      .select('id, action, target, requested_at')
      .eq('host', HOST_NAME)
      .is('done_at', null)
      // A film step that has begun is its own process's to finish.
      .is('started_at', null)
      .order('id', { ascending: true })
      .limit(10);
  // The films' line is long and read by the ten; on its own, or a restart
  // asked for behind ten waiting films is not seen until they are made. A board
  // sent back goes before the films to cut (phase1274; owner 2026-12-25: 「做」):
  // behind 130 of them its new plan was five hours away, and he is waiting on it.
  const [others, sentBack, films] = await Promise.all([
    asked().neq('action', 'board'),
    asked().eq('action', 'board').neq('target', 'render'),
    asked().eq('action', 'board').eq('target', 'render'),
  ]);
  const { count: boardsRunning } = await sb
    .from('host_commands')
    .select('id', { count: 'exact', head: true })
    .eq('host', HOST_NAME)
    .eq('action', 'board')
    .is('done_at', null)
    .gt('started_at', new Date(now - BOARD_LONGEST_MS).toISOString());
  let boardSlots = BOARD_PARALLEL - (boardsRunning ?? 0);
  for (const cmd of [...(others.data ?? []), ...(sentBack.data ?? []), ...(films.data ?? [])]) {
    if (cmd.action === 'board') {
      if (boardSlots <= 0) continue;
      boardSlots -= 1;
    }
    const done = (ok: boolean, message: string) =>
      sb
        .from('host_commands')
        .update({ done_at: new Date().toISOString(), ok, message })
        .eq('id', cmd.id);
    if (cmd.action !== 'board' && now - new Date(cmd.requested_at).getTime() > COMMAND_TTL_MS) {
      await done(false, 'expired: the Mac was not reporting when this was asked');
      continue;
    }
    if (cmd.action === 'tour-step' || cmd.action === 'board') {
      // Minutes of work: handed to a process of its own, which outlives this
      // report and writes the row's ending itself.
      await sb
        .from('host_commands')
        .update({ started_at: new Date().toISOString() })
        .eq('id', cmd.id);
      const log = openSync(join(homedir(), 'Library', 'Logs', 'percho-tour-steps.log'), 'a');
      spawn('pnpm', ['--silent', 'mac-report', '--command', String(cmd.id)], {
        detached: true,
        stdio: ['ignore', log, log],
      }).unref();
      say(`film step ${cmd.target} started (command ${cmd.id})`);
      continue;
    }
    const action = SERVICE_ACTIONS.find((a) => a === cmd.action);
    const spec = await findManaged(cmd.target);
    if (!action || !spec || !mayAsk(spec.id, action)) {
      await done(false, 'refused: no such agent on this Mac, or not something to ask of it');
      continue;
    }
    // Marked before it is run: restarting this reporter itself ends the
    // process here, and a command still waiting would be run again for ever.
    await done(true, 'done');
    say(`${action} ${spec.label} (asked from the page)`);
    try {
      await runServiceAction(spec, action);
    } catch (e) {
      await done(false, e instanceof Error ? e.message.slice(0, 300) : `${action} failed`);
    }
  }
}

/**
 * Closes a command's row, and tries again when the write does not go through:
 * a row left open keeps its place among the BOARD_PARALLEL. 2026-12-22: three
 * boards failed, none of their rows was closed, and twenty-one passed boards
 * behind them never started.
 */
async function closeCommand(
  sb: SupabaseClient,
  id: number,
  ok: boolean,
  message: string,
): Promise<void> {
  for (let attempt = 0; attempt < 5; attempt++) {
    if (attempt > 0) await wait(3000 * attempt);
    const { error } = await sb
      .from('host_commands')
      .update({ done_at: new Date().toISOString(), ok, message: message.slice(0, 300) })
      .eq('id', id);
    if (!error) return;
    console.error(`${stamp()} command ${id} not closed: ${error.message}`);
  }
}

/**
 * One queued film step, start to finish: `pnpm tour <slug> --run <id> --steps
 * <step>`, exactly what a person would type, with the row closed on how it
 * ended. Everything that reaches the command line is checked here, on the
 * Mac, whatever the page checked.
 */
async function runCommand(id: number): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('supabase env missing');
  const sb = createClient(url, key);
  const { data: cmd } = await sb
    .from('host_commands')
    .select('id, action, target, args, done_at, requested_by')
    .eq('id', id)
    .eq('host', HOST_NAME)
    .maybeSingle();
  if (!cmd || cmd.done_at) return;
  if (cmd.action === 'board') {
    await runBoardCommand(sb, cmd);
    return;
  }
  if (cmd.action !== 'tour-step') return;
  const done = (ok: boolean, message: string) => closeCommand(sb, id, ok, message);

  const args = macStepArgs.safeParse(cmd.args);
  if (!isMacStep(cmd.target) || !args.success) {
    await done(false, 'refused: not a step or a community this Mac will run');
    return;
  }
  say(`${cmd.target} for ${args.data.slug} (run ${args.data.runId})`);
  const run = spawnSync(
    'pnpm',
    [
      '--silent',
      'tour',
      args.data.slug,
      '--run',
      args.data.runId,
      '--steps',
      cmd.target,
      ...(args.data.city ? ['--city'] : []),
    ],
    // A city's whole film (`film`, phase861) runs every step: about an hour.
    {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      timeout: (cmd.target === 'film' ? 120 : 45) * 60_000,
    },
  );
  const out = `${run.stdout ?? ''}${run.stderr ?? ''}`;
  process.stdout.write(out);
  // The tour prints one line per step ("explore … 27 links  (686s)") and, when
  // it stops, why.
  const lines = out
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const stopped = lines.find((l) => l.startsWith('stopped:'));
  const last = lines.filter((l) => l.startsWith(`${cmd.target} …`)).at(-1) ?? lines.at(-1) ?? '';
  await done(
    run.status === 0,
    run.status === 0
      ? last.replace(`${cmd.target} … `, '')
      : (stopped ?? last ?? (run.error ? run.error.message : `exit ${run.status}`)),
  );
}

/**
 * A storyboard's next piece of work (phase1032), asked from /review:
 *   replan  `pnpm tour <slug> --run <run> --steps plan --keep-board <id>` — the
 *           marked shots replaced, every other kept — then a new board
 *   render  the batch's render of a passed plan, off air — then `live`
 *           straight away (owner 2026-12-14: a passed board needs no second
 *           look before its film goes on show). A board passed before one of
 *           its photos was refused elsewhere is a `replan` instead
 *           (phase1280); with nothing new on it the pass stands. A city's or
 *           an area's is cut as passed, never planned again here (phase1308):
 *           a run whose plan is no longer the board's opens a new board
 *   live    `pnpm film:review live <slug>` — the owner's own command, with a
 *           city's page checks — then On show; asked alone only by Try again
 *   resource  a community board marked "Too few photos" (phase1049): research
 *           anew through `plan` on a new run; more shots inside the community
 *           → a new board, none → the board waits for photos
 *   retell  a community board whose lines are to be written again over its
 *           photos in the order they stand (phase1392) → a new board
 * A failure is written on the board, which keeps its place in the queue with
 * Try again (of the part that failed: the board is `rendering` or `live`).
 */
async function runBoardCommand(
  // biome-ignore lint/suspicious/noExplicitAny: lib/review takes TourDb; this client is untyped
  db: any,
  cmd: { id: number; target: string; args: unknown; requested_by: string | null },
): Promise<void> {
  const { newestOffAirCut, openBoard, ownShotsOf, passBoard, planIsTheBoards, refusedOn, scopeOf } =
    await import('../../apps/web/lib/review/boards.js');
  const { retellingRun } = await import('../../apps/web/lib/poi/tour-steps/city-draft.js');
  const { askedBoard, boardTourArgs, failedStep, swapNote } = await import(
    '../../apps/web/lib/review/mac.js'
  );
  const finish = (ok: boolean, message: string) => closeCommand(db, cmd.id, ok, message);
  const asked = await askedBoard(db, cmd);
  if ('refused' in asked) {
    await finish(false, asked.refused);
    return;
  }
  const { board, slug, placeId } = asked;
  // Made the city film's way: a city's board, or a metro area's (its own
  // kind and tables since phase1303).
  const area = board.kind === 'area';
  const city = board.kind !== 'community';
  const refused =
    cmd.target === 'render' || cmd.target === 'replan' ? await refusedOn(db, board) : [];
  const target = cmd.target === 'render' && refused.length > 0 ? 'replan' : cmd.target;
  if (target !== cmd.target) {
    await db
      .from('film_boards')
      .update({ state: 'fixing', updated_at: new Date().toISOString() })
      .eq('id', board.id);
  }
  // An area's film (phase1262) is cut for a look and put on no card: the app
  // has no place for it yet, so nothing of `live` is asked for it.
  const stopped = async (message: string) => {
    await finish(false, message);
    await db
      .from('film_boards')
      .update({ error: message.slice(0, 300), updated_at: new Date().toISOString() })
      .eq('id', board.id);
  };
  // A render cuts what was passed (phase1308). A city's or an area's run that
  // was planned again since — by hand, by another board's work — is not cut
  // unread: its plan as it stands goes on a new board first.
  if (target === 'render' && city && !(await planIsTheBoards(db, board))) {
    try {
      const next = await openBoard(
        db,
        board.kind,
        placeId,
        board.run_id,
        'Planned again after it was passed: this is the plan as it stands now.',
      );
      await finish(true, `board v${next.version}: planned again since the pass`);
    } catch (e) {
      await stopped(`its plan changed after the pass: ${(e as Error).message}`);
    }
    return;
  }
  // A send-back of a film already cut is a re-telling: it works on a run of
  // its own, which carries the board's, and the run behind the film on show
  // is not written again (phase1308). A board never cut keeps its run.
  const planRun =
    target === 'replan' && city
      ? (await retellingRun(db, scopeOf(board.kind), placeId, board.run_id)).runId
      : board.run_id;
  const live = ['film:review', 'live', slug];
  const args =
    target === 'replan' || target === 'resource' || target === 'render' || target === 'retell'
      ? boardTourArgs(target, { slug, city, runId: planRun, boardId: board.id })
      : live;
  /** Runs one command; what stopped it, or null when it went through. */
  const failure = (command: string[], minutes: number): string | null => {
    const which = area ? ['--area'] : city ? ['--city'] : [];
    const run = spawnSync('pnpm', ['--silent', ...command, ...which], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      timeout: minutes * 60_000,
    });
    const out = `${run.stdout ?? ''}${run.stderr ?? ''}`;
    process.stdout.write(out);
    const lines = out
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    // A step that fails stops the tour with exit 1; a render the worker could
    // not finish is printed `assemble … FAILED`, behind its progress notes,
    // and exits 0 (phase1112).
    const failed = failedStep(lines);
    if (run.status === 0 && !failed) return null;
    // The step that stopped and what it printed after, on one line
    // (phase1022.11): Loganville's board read only `"error": {` — the first
    // line of a 402 whose message said Gemini's credit was gone.
    const lastStep = lines.findLastIndex((l) => /^\w+ … /.test(l));
    const stepTail =
      lastStep >= 0 ? lines.slice(lastStep).join(' ').replace(/\s+/g, ' ') : undefined;
    return (
      lines.find((l) => l.startsWith('stopped:')) ??
      failed ??
      stepTail ??
      lines.filter((l) => /FAILED|error/i.test(l)).at(-1) ??
      lines.at(-1) ??
      (run.error ? run.error.message : `exit ${run.status}`)
    );
  };
  say(`board ${target} for ${slug} (board ${board.id})`);
  const started = new Date().toISOString();
  const why = failure(args, target === 'render' ? 120 : 45);
  if (target === 'resource' && (!why || why.includes('no_community_footage'))) {
    // The newest run is the one just researched; more shots inside the
    // community than the board had is a new board, else the board waits.
    const { data: fresh } = await db
      .from('community_tour_runs')
      .select('id')
      .eq('community_id', placeId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const before = await ownShotsOf(db, board.run_id);
    const after = !why && fresh ? await ownShotsOf(db, fresh.id) : 0;
    if (fresh && after > before) {
      const next = await openBoard(
        db,
        'community',
        placeId,
        fresh.id,
        `Looked again for photos: ${after} inside the community (the last board had ${before})`,
      );
      await finish(true, `board v${next.version}`);
      return;
    }
    await db
      .from('film_boards')
      .update({
        state: 'waiting',
        error: null,
        note: `Looked again: ${after} photos inside the community (the last board had ${before}). Waiting for photos from someone there.`,
        updated_at: new Date().toISOString(),
      })
      .eq('id', board.id);
    await finish(true, 'waiting for photos');
    return;
  }
  if (why) {
    await stopped(why);
    return;
  }
  if (target === 'replan') {
    const { data: marks } = await db
      .from('film_board_marks')
      .select('photo_id')
      .eq('board_id', board.id);
    const marked = new Set(((marks ?? []) as Array<{ photo_id: string }>).map((m) => m.photo_id));
    const note = swapNote(board, marked, refused);
    const next = await openBoard(db, board.kind, placeId, planRun, note);
    // Passed, and what it lost was all that changed: nothing new to look at.
    const stands =
      board.passed_by && next.photo_ids.every((id: string) => board.photo_ids.includes(id));
    if (stands) await passBoard(db, next.id, board.passed_by as string, cmd.requested_by);
    await finish(true, `board v${next.version}${stands ? ', passed as before' : ''}`);
    return;
  }
  if (target === 'retell') {
    const next = await openBoard(
      db,
      board.kind,
      placeId,
      board.run_id,
      `Lines written again over the photos in the order of version ${board.version}. Nobody has read them yet.`,
    );
    await finish(true, `board v${next.version}: told again`);
    return;
  }
  if (target === 'render') {
    // This board's run's cut and no other (phase1069.17), made by this render
    // (phase1112: a run can hold older cuts, long gone from Stream).
    const cut = await newestOffAirCut(db, board.kind, placeId, board.run_id, started);
    if (!cut) {
      await stopped('the render finished but no off-air cut is ready');
      return;
    }
    // The reviewer who passed the photos is the one who put the film on show.
    const { data: passed } = await db
      .from('film_boards')
      .select('passed_by')
      .eq('id', board.id)
      .maybeSingle();
    await db
      .from('film_boards')
      .update({
        state: 'live',
        assembly_id: cut.id,
        shown_by: passed?.passed_by ?? null,
        error: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', board.id);
    say(`board live for ${slug} (board ${board.id})`);
    const notShown = area ? null : failure([...live, '--assembly', cut.id], 45);
    if (notShown) {
      await stopped(notShown);
      return;
    }
  }
  const now = new Date().toISOString();
  await db
    .from('film_boards')
    .update({ state: 'show', shown_at: now, error: null, updated_at: now })
    .eq('id', board.id);
  await finish(true, area ? 'cut, off air' : 'on show');
}

async function main() {
  const at = process.argv.indexOf('--command');
  if (at > -1) {
    await runCommand(Number(process.argv[at + 1]));
    return;
  }
  const dry = process.argv.includes('--dry');
  if (dry || process.argv.includes('--once')) {
    await once(dry);
    return;
  }
  say('reporting every 30 s');
  for (;;) {
    spawnSync('pnpm', ['--silent', 'mac-report', '--once'], { stdio: 'inherit' });
    await wait(EVERY_MS);
  }
}

main().catch((e) => {
  console.error(`${stamp()} ${e instanceof Error ? e.message : e}`);
  process.exit(1);
});
