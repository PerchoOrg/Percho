/**
 * Everything the worker hub knows about the machine it is running on.
 *
 * The workers are launchd agents on the owner's Mac mini, not Vercel
 * functions. Their state lives in `launchctl`, `ps` and their log files, and
 * none of that is reachable from a deployed build — so these readers run on
 * the Mac only. `scripts/admin/mac-report.ts` runs them there twice a minute
 * and writes the result to `host_status`, which is what the deployed page
 * reads (phase605; until then the page on percho.co had no machine half).
 *
 * The plists are the source of truth for log path, working directory, program
 * arguments and schedule; duplicating them here would rot. What is managed is
 * every `com.percho.*.plist` in `~/Library/LaunchAgents` — in August that was
 * three agents named in a list here, and by December the Mac ran fourteen with
 * the list still naming three. Reading the folder is also what bounds a
 * restart: an id that is not one of those files never reaches `launchctl`.
 */

import { execFile } from 'node:child_process';
import { mkdir, open, readdir, stat, writeFile } from 'node:fs/promises';
import { arch, cpus, freemem, homedir, hostname, platform, totalmem, uptime } from 'node:os';
import { basename, dirname, extname, join } from 'node:path';
import { promisify } from 'node:util';
import {
  AGENT_PREFIX,
  type AgentSchedule,
  type DiskSnapshot,
  type LogLine,
  type MemorySnapshot,
  type ParseLogOptions,
  type PlistSchedule,
  agentFamily,
  agentIdFromLabel,
  agentName,
  cpuBusyPct,
  describeSchedule,
  parseDf,
  parseDisabled,
  parseLaunchctlList,
  parseLaunchctlRuns,
  parseLogChunk,
  parsePsTable,
  parseVmStat,
  withReclaimable,
} from './host-parsers';
import { type ServiceAction, serviceOf } from './services';

const exec = promisify(execFile);
const EXEC_TIMEOUT_MS = 4_000;

export interface ManagedSpec {
  id: string;
  label: string;
  name: string;
  description: string;
}

const FAMILY_ORDER = { render: 0, seedance: 1 } as const;

/** Render workers first, then Seedance, then the rest by name. */
function compareAgents(a: string, b: string): number {
  const fa = agentFamily(a);
  const fb = agentFamily(b);
  const ra = fa ? FAMILY_ORDER[fa] : 2;
  const rb = fb ? FAMILY_ORDER[fb] : 2;
  return ra - rb || a.localeCompare(b, undefined, { numeric: true });
}

/** Every launchd agent of ours installed on this Mac. */
export async function listManaged(): Promise<ManagedSpec[]> {
  let names: string[] = [];
  try {
    names = await readdir(join(homedir(), 'Library', 'LaunchAgents'));
  } catch {
    return [];
  }
  return names
    .filter((n) => n.startsWith(AGENT_PREFIX) && n.endsWith('.plist'))
    .map((n) => agentIdFromLabel(n.slice(0, -'.plist'.length)))
    .filter((id): id is string => id !== null)
    .sort(compareAgents)
    .map((id) => ({
      id,
      label: `${AGENT_PREFIX}${id}`,
      name: serviceOf(id)?.name ?? agentName(id),
      description: serviceOf(id)?.what ?? '',
    }));
}

export async function findManaged(id: string): Promise<ManagedSpec | null> {
  return (await listManaged()).find((m) => m.id === id) ?? null;
}

/**
 * True only where the launchd agents actually run. `VERCEL` is checked first
 * because a deployed build should never try to shell out at all.
 */
export function isWorkerHost(): boolean {
  return platform() === 'darwin' && !process.env.VERCEL;
}

async function run(cmd: string, args: string[]): Promise<string> {
  const { stdout } = await exec(cmd, args, {
    timeout: EXEC_TIMEOUT_MS,
    maxBuffer: 4 * 1024 * 1024,
  });
  return stdout;
}

async function runQuiet(cmd: string, args: string[]): Promise<string | null> {
  try {
    return await run(cmd, args);
  } catch {
    return null;
  }
}

interface Plist extends PlistSchedule {
  ProgramArguments?: string[];
  WorkingDirectory?: string;
  StandardOutPath?: string;
  StandardErrorPath?: string;
  KeepAlive?: boolean;
}

async function readPlist(label: string): Promise<Plist | null> {
  const path = join(homedir(), 'Library', 'LaunchAgents', `${label}.plist`);
  const json = await runQuiet('/usr/bin/plutil', ['-convert', 'json', '-o', '-', path]);
  if (!json) return null;
  try {
    return JSON.parse(json) as Plist;
  } catch {
    return null;
  }
}

/** The script the agent runs — the file whose edits require a restart. */
function entryScript(args: string[] | undefined): string | null {
  if (!args) return null;
  return args.find((a) => a.startsWith('/') && ['.py', '.ts', '.js'].includes(extname(a))) ?? null;
}

/**
 * Newest mtime among the entry script's siblings of the same extension.
 * A worker is stale if ANY module it imported has changed since it booted, and
 * every render-worker module sits in one directory — the DEVLOG has this bug
 * twice ("the worker was running code from 2026-08-17"), so it is worth the
 * one directory read.
 */
async function newestSourceMtime(script: string): Promise<number | null> {
  const dir = dirname(script);
  const ext = extname(script);
  // `scripts/admin` is a folder of unrelated scripts, not one program: an edit
  // to a neighbour says nothing about this agent, and there is one most days.
  if (basename(dir) === 'admin') {
    return stat(script).then(
      (s) => s.mtimeMs,
      () => null,
    );
  }
  try {
    const names = await readdir(dir);
    const stats = await Promise.all(
      names.filter((n) => extname(n) === ext).map(async (n) => (await stat(join(dir, n))).mtimeMs),
    );
    return stats.length ? Math.max(...stats) : null;
  } catch {
    return null;
  }
}

export interface RepoInfo {
  sha: string;
  subject: string;
  committedAt: string | null;
  /** Commits on origin/main the worker's checkout has not got. */
  behind: number | null;
}

async function repoInfo(dir: string): Promise<RepoInfo | null> {
  const head = await runQuiet('/usr/bin/git', ['-C', dir, 'log', '-1', '--format=%h%n%cI%n%s']);
  if (!head) return null;
  const [sha = '', committedAt = '', ...rest] = head.trim().split('\n');
  const behindRaw = await runQuiet('/usr/bin/git', [
    '-C',
    dir,
    'rev-list',
    '--count',
    'HEAD..origin/main',
  ]);
  const behind = behindRaw ? Number(behindRaw.trim()) : Number.NaN;
  return {
    sha,
    subject: rest.join(' '),
    committedAt: committedAt || null,
    behind: Number.isFinite(behind) ? behind : null,
  };
}

export interface ProcessSnapshot {
  id: string;
  label: string;
  name: string;
  description: string;
  /** False when no plist exists here — this machine does not run that agent. */
  installed: boolean;
  running: boolean;
  /**
   * Whether launchd holds it at all. One unloaded by hand (`launchctl bootout`)
   * is not down, it is switched off; absent on a report from before phase1268.
   */
  loaded?: boolean;
  /** Switched off to stay off (`launchctl disable`): meant, and no problem. */
  off?: boolean;
  pid: number | null;
  lastExitCode: number | null;
  cpuPct: number | null;
  rssBytes: number | null;
  uptimeSec: number | null;
  startedAt: string | null;
  workingDir: string | null;
  logPath: string | null;
  logBytes: number | null;
  /** Last write to the log — a running worker with a cold log is a hung worker. */
  logModifiedAt: string | null;
  entryScript: string | null;
  sourceModifiedAt: string | null;
  /** Source edited after the process booted: it is running yesterday's code. */
  stale: boolean;
  repo: RepoInfo | null;
  /** Set for a job launchd starts on a schedule; null for one it keeps running. */
  schedule: AgentSchedule | null;
  /** How many times launchd has started it since it was loaded. */
  runs: number | null;
  /**
   * When a scheduled job last started. Not something launchd reports: the
   * reporter stamps it when `runs` moves (`withRunTimes`), so it is null here.
   */
  lastRunAt: string | null;
}

export async function loadProcesses(): Promise<ProcessSnapshot[]> {
  const specs = await listManaged();
  const uid = process.getuid?.() ?? 501;
  const [plists, prints, list, disabled] = await Promise.all([
    Promise.all(specs.map((m) => readPlist(m.label))),
    Promise.all(specs.map((m) => runQuiet('/bin/launchctl', ['print', `gui/${uid}/${m.label}`]))),
    runQuiet('/bin/launchctl', ['list']),
    runQuiet('/bin/launchctl', ['print-disabled', `gui/${uid}`]),
  ]);
  const off = parseDisabled(disabled ?? '');
  const entries = specs.map((m) => parseLaunchctlList(list ?? '', m.label));

  const pids = entries.map((e) => e?.pid).filter((p): p is number => typeof p === 'number');
  const ps = pids.length
    ? parsePsTable(
        (await runQuiet('/bin/ps', ['-o', 'pid=,%cpu=,rss=,etime=', '-p', pids.join(',')])) ?? '',
      )
    : new Map();

  return Promise.all(
    specs.map(async (spec, i) => {
      const plist = plists[i];
      const entry = entries[i];
      const pid = entry?.pid ?? null;
      const proc = pid !== null ? ps.get(pid) : undefined;
      const script = entryScript(plist?.ProgramArguments);
      const logPath = plist?.StandardOutPath ?? null;

      const [logStat, sourceMtime, repo] = await Promise.all([
        logPath ? stat(logPath).catch(() => null) : null,
        script ? newestSourceMtime(script) : null,
        plist?.WorkingDirectory ? repoInfo(plist.WorkingDirectory) : null,
      ]);

      const startedAt = proc ? new Date(Date.now() - proc.uptimeSec * 1000) : null;

      return {
        id: spec.id,
        label: spec.label,
        name: spec.name,
        description: spec.description,
        installed: plist !== null,
        running: pid !== null,
        // A listing that could not be read says nothing against anybody.
        loaded: list === null || entry !== null,
        off: pid === null && off.has(spec.label),
        pid,
        lastExitCode: entry?.lastExitCode ?? null,
        cpuPct: proc?.cpuPct ?? null,
        rssBytes: proc?.rssBytes ?? null,
        uptimeSec: proc?.uptimeSec ?? null,
        startedAt: startedAt?.toISOString() ?? null,
        workingDir: plist?.WorkingDirectory ?? null,
        logPath,
        logBytes: logStat?.size ?? null,
        logModifiedAt: logStat?.mtime.toISOString() ?? null,
        entryScript: script,
        sourceModifiedAt: sourceMtime ? new Date(sourceMtime).toISOString() : null,
        stale: !!(startedAt && sourceMtime && sourceMtime > startedAt.getTime()),
        repo,
        schedule: plist ? describeSchedule(plist) : null,
        runs: parseLaunchctlRuns(prints[i] ?? ''),
        lastRunAt: null,
      } satisfies ProcessSnapshot;
    }),
  );
}

export interface SystemSnapshot {
  hostname: string;
  platform: string;
  arch: string;
  cpuCount: number;
  /**
   * The whole machine's CPU in use, 0–100, over `CPU_SAMPLE_MS` (phase1088).
   * Replaced the load average, which on this Mac sat at 27 with the CPU 20%
   * busy and meant nothing to the owner. Null when it could not be read.
   */
  cpuPct: number | null;
  uptimeSec: number;
  memory: MemorySnapshot;
  disk: DiskSnapshot | null;
  /** Leftover `/tmp/render-*` scratch: a leak shows up here before it fills the disk. */
  scratchDirs: number;
  ffmpegProcs: number;
}

const SCRATCH_PREFIXES = ['render-', 'assembly-', 'clip-', 'outpaint-', 'enhance-'];

async function scratchCount(): Promise<number> {
  try {
    const names = await readdir('/tmp');
    return names.filter((n) => SCRATCH_PREFIXES.some((p) => n.startsWith(p))).length;
  } catch {
    return 0;
  }
}

/** Long enough to smooth a spike, short enough to hide behind the other reads. */
const CPU_SAMPLE_MS = 2_000;

async function cpuSample(): Promise<number | null> {
  const before = cpus().map((c) => c.times);
  await new Promise((r) => setTimeout(r, CPU_SAMPLE_MS));
  return cpuBusyPct(
    before,
    cpus().map((c) => c.times),
  );
}

async function ffmpegCount(): Promise<number> {
  const out = await runQuiet('/usr/bin/pgrep', ['-c', '-x', 'ffmpeg']);
  const n = Number((out ?? '').trim());
  return Number.isFinite(n) ? n : 0;
}

/** What macOS says can still be written, its own reserves included, in bytes. */
const DISK_ROOM = `
ObjC.import('Foundation');
const room = Ref();
$.NSURL.fileURLWithPath('/').getResourceValueForKeyError(
  room, $.NSURLVolumeAvailableCapacityForImportantUsageKey, null);
ObjC.unwrap(room[0]);`;

function diskOf(df: string | null, room: string | null): DiskSnapshot | null {
  const disk = df ? parseDf(df) : null;
  return disk && withReclaimable(disk, room);
}

export async function loadSystem(): Promise<SystemSnapshot> {
  const [vmStat, df, room, scratch, ffmpeg, cpuPct] = await Promise.all([
    runQuiet('/usr/bin/vm_stat', []),
    runQuiet('/bin/df', ['-k', '/']),
    runQuiet('/usr/bin/osascript', ['-l', 'JavaScript', '-e', DISK_ROOM]),
    scratchCount(),
    ffmpegCount(),
    cpuSample(),
  ]);

  const total = totalmem();
  const cores = cpus().length || 1;

  return {
    hostname: hostname(),
    platform: platform(),
    arch: arch(),
    cpuCount: cores,
    cpuPct,
    uptimeSec: uptime(),
    memory: (vmStat && parseVmStat(vmStat, total)) || {
      totalBytes: total,
      availableBytes: freemem(),
      usedPct: ((total - freemem()) / total) * 100,
    },
    disk: diskOf(df, room),
    scratchDirs: scratch,
    ffmpegProcs: ffmpeg,
  };
}

/** Bytes read off the end of a log. 256 KB is ~1500 lines of worker output. */
const TAIL_BYTES = 256 * 1024;

export interface LogTail {
  path: string;
  totalBytes: number;
  modifiedAt: string | null;
  lines: LogLine[];
  /** True when the file is larger than the window we read. */
  truncated: boolean;
}

/**
 * Tail a log by reading the last `TAIL_BYTES` — the render log is ~12 MB of
 * mostly ffmpeg progress, so reading it whole is not an option.
 */
export async function tailLog(path: string, opts: ParseLogOptions = {}): Promise<LogTail> {
  const info = await stat(path);
  const start = Math.max(0, info.size - TAIL_BYTES);
  const length = info.size - start;

  const fh = await open(path, 'r');
  try {
    const buf = Buffer.alloc(length);
    await fh.read(buf, 0, length, start);
    return {
      path,
      totalBytes: info.size,
      modifiedAt: info.mtime.toISOString(),
      lines: parseLogChunk(buf.toString('utf8'), { ...opts, partialFirstLine: start > 0 }),
      truncated: start > 0,
    };
  } finally {
    await fh.close();
  }
}

/**
 * A render worker compares this file's time with its own start between two
 * jobs, and ends when it is newer (`drain_asked` in
 * `scripts/render-worker/worker.py`); the reporter's next look starts it again
 * (`toStart`), as launchd by itself does not.
 */
const DRAIN_FILE = join(homedir(), '.config', 'percho', 'render-drain');

/**
 * Do what the page asked of one agent. The spec must come from `findManaged`;
 * the caller resolves it by id so no request string ever reaches the command
 * line.
 */
export async function runServiceAction(spec: ManagedSpec, action: ServiceAction): Promise<void> {
  const domain = `gui/${process.getuid?.() ?? 501}`;
  const target = `${domain}/${spec.label}`;
  if (action === 'drain') {
    await mkdir(dirname(DRAIN_FILE), { recursive: true });
    await writeFile(DRAIN_FILE, `${new Date().toISOString()} ${spec.id}\n`);
    return;
  }
  if (action === 'stop') {
    await run('/bin/launchctl', ['disable', target]);
    // Fails when it is already unloaded, which is what was asked.
    await runQuiet('/bin/launchctl', ['bootout', target]);
    return;
  }
  // Start and restart alike work on one that was switched off or unloaded;
  // both steps are no-ops on one that is up.
  await run('/bin/launchctl', ['enable', target]);
  await runQuiet('/bin/launchctl', [
    'bootstrap',
    domain,
    join(homedir(), 'Library', 'LaunchAgents', `${spec.label}.plist`),
  ]);
  await run('/bin/launchctl', ['kickstart', ...(action === 'restart' ? ['-k'] : []), target]);
}
