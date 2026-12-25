/**
 * What the Mac mini writes about itself, and what is made of it elsewhere
 * (phase605).
 *
 * The readings in `host.ts` only exist on the Mac. `scripts/admin/mac-report.ts`
 * takes them there twice a minute and writes one `HostReport` to `host_status`
 * (always the latest) and one `HostSample` to `host_samples` (the history).
 * The deployed page reads those; `host_watch()` in the database reads
 * `problems` and the report's age, and sends the email.
 *
 * Pure: rows in, rows out. The reading and writing is the script's.
 */

import type { Alert } from './alerts';
import type { ProcessSnapshot, SystemSnapshot } from './host';
import type { HostWatched } from './watched';

/** One Mac, one row. A second machine would be a second name. */
export const HOST_NAME = 'mac-mini';

/** Lines of each agent's log carried in a report, and their total size. */
export const REPORT_LOG_LINES = 25;
export const REPORT_LOG_BYTES = 3000;

export interface HostProblem {
  /** `process:render-worker-3:down` — the same for as long as it lasts. */
  key: string;
  title: string;
  detail: string;
  /** When a report first carried it. The email waits for it to last. */
  since: string;
}

export interface HostTunnel {
  /** ngrok, which carries Metro to the owner's phone. */
  running: boolean;
  url: string | null;
}

export interface HostReport {
  processes: ProcessSnapshot[];
  system: SystemSnapshot;
  /** Agent id → the last lines of its log, ffmpeg progress left out. */
  logs: Record<string, string[]>;
  tunnel: HostTunnel;
  problems: HostProblem[];
  /** Null on a report from before phase1268. */
  watched: HostWatched | null;
}

/**
 * Stamp when each scheduled job last started. launchd reports how many times
 * it has started a job, not when — so the time is the report in which that
 * count moved. With no earlier report to compare with, the job's log is the
 * best witness there is.
 */
export function withRunTimes(
  now: ProcessSnapshot[],
  before: ProcessSnapshot[] | null,
  at: string,
): ProcessSnapshot[] {
  return now.map((p) => {
    if (!p.schedule) return p;
    const prev = before?.find((b) => b.id === p.id);
    if (!prev) return { ...p, lastRunAt: p.logModifiedAt };
    const moved = p.runs !== null && prev.runs !== null && p.runs !== prev.runs;
    return { ...p, lastRunAt: moved || p.running ? at : (prev.lastRunAt ?? p.logModifiedAt) };
  });
}

/**
 * The alerts worth an email: something on the Mac is down. Queue alerts are
 * left out — they are judged from the database by whoever opens the page —
 * and so is anything below an error.
 */
export function problemsFrom(
  alerts: Alert[],
  before: HostProblem[] | null,
  at: string,
): HostProblem[] {
  const out: HostProblem[] = [];
  for (const a of alerts) {
    if (a.level !== 'error' || a.scope.kind === 'queue') continue;
    const key = `${a.scope.kind}:${a.scope.kind === 'process' ? a.scope.id : 'host'}:${a.code}`;
    if (out.some((p) => p.key === key)) continue;
    out.push({
      key,
      title: a.title,
      detail: a.detail,
      since: before?.find((p) => p.key === key)?.since ?? at,
    });
  }
  return out;
}

/**
 * The services to start again (phase1270): up all day by their nature, held
 * by launchd, switched off by nobody — and not running. KeepAlive should have
 * them back, and on this Mac does not: launchd puts off every start it was not
 * asked for by name ("pended nondemand spawn = inefficient"), so on 2026-12-25
 * nine render workers that had ended stayed down until they were kicked. The
 * reporter is not among them: it is what does the starting.
 */
export function toStart(processes: readonly ProcessSnapshot[]): string[] {
  return processes
    .filter(
      (p) =>
        p.installed &&
        !p.running &&
        !p.off &&
        p.loaded !== false &&
        !p.schedule &&
        p.id !== 'mac-report',
    )
    .map((p) => p.id);
}

/** Seconds since the Mac last reported; null when it never has. */
export function reportAgeSec(reportedAt: string | null, now: number): number | null {
  if (!reportedAt) return null;
  const t = new Date(reportedAt).getTime();
  return Number.isFinite(t) ? Math.max(0, (now - t) / 1000) : null;
}

/** One row of `host_samples`. */
export interface HostSample {
  at: string;
  /** Null on rows from before phase1088, which carried a load instead. */
  cpu_pct: number | null;
  mem_pct: number;
  disk_pct: number | null;
  /** Agents launchd is meant to keep running, and how many of them are. */
  agents_up: number;
  agents_total: number;
}

export function sampleFrom(report: HostReport, at: string): HostSample {
  const daemons = report.processes.filter((p) => p.installed && !p.schedule && !p.off);
  return {
    at,
    cpu_pct: report.system.cpuPct,
    mem_pct: report.system.memory.usedPct,
    disk_pct: report.system.disk?.usedPct ?? null,
    agents_up: daemons.filter((p) => p.running).length,
    agents_total: daemons.length,
  };
}

export interface HistoryBucket {
  /** Start of the bucket, ISO. */
  at: string;
  /** Null where the Mac sent nothing — a gap is the reading. */
  cpu: number | null;
  mem: number | null;
  /** The fewest agents up at any point in the bucket. */
  up: number | null;
  total: number | null;
}

/**
 * The last `spanSec` cut into `buckets` equal stretches, oldest first: mean
 * CPU and memory, and the worst agent count, in each. An empty bucket stays
 * empty, so an hour the Mac was off shows as an hour missing.
 */
export function bucketSamples(
  samples: readonly HostSample[],
  now: number,
  buckets = 96,
  spanSec = 86_400,
): HistoryBucket[] {
  const width = (spanSec * 1000) / buckets;
  const start = now - spanSec * 1000;
  const acc = Array.from({ length: buckets }, () => ({
    n: 0,
    cpuN: 0,
    cpu: 0,
    mem: 0,
    up: Number.POSITIVE_INFINITY,
    total: 0,
  }));
  for (const s of samples) {
    const i = Math.floor((new Date(s.at).getTime() - start) / width);
    const b = acc[i];
    if (!b) continue;
    b.n += 1;
    if (s.cpu_pct !== null) {
      b.cpuN += 1;
      b.cpu += s.cpu_pct;
    }
    b.mem += s.mem_pct;
    if (s.agents_up < b.up) {
      b.up = s.agents_up;
      b.total = s.agents_total;
    }
  }
  return acc.map((b, i) => ({
    at: new Date(start + i * width).toISOString(),
    cpu: b.cpuN ? b.cpu / b.cpuN : null,
    mem: b.n ? b.mem / b.n : null,
    up: b.n ? b.up : null,
    total: b.n ? b.total : null,
  }));
}

/** The tail of a log as a report carries it: the last lines that fit. */
export function clipLogLines(lines: readonly string[]): string[] {
  const out: string[] = [];
  let bytes = 0;
  for (let i = lines.length - 1; i >= 0 && out.length < REPORT_LOG_LINES; i--) {
    const line = (lines[i] ?? '').slice(0, 400);
    bytes += line.length + 1;
    if (bytes > REPORT_LOG_BYTES) break;
    out.unshift(line);
  }
  return out;
}
