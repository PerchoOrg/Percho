/**
 * The verdict line at the top of the worker hub.
 *
 * Counts alone don't say whether anything is wrong — "4 pending" is healthy
 * mid-render and a dead worker four hours later. Every rule here pairs a
 * number with a *time*, which is what separates the two. Pure and tested, so
 * the thresholds are reviewable in one place instead of scattered across JSX.
 */

import { formatDuration } from './format';
import type { ProcessSnapshot, SystemSnapshot } from './host';
import type { QueueSnapshot } from './queues';
import type { HostLimits } from './report';
import { serviceOf } from './services';

export type AlertLevel = 'error' | 'warn' | 'info';

/**
 * What the alert is about, so the table can print it on the row it belongs to
 * rather than in a banner the reader has to map back onto the data themselves.
 * `id` is the queue id or the process id; `system` alerts belong to the host
 * strip, which is neither.
 */
export type AlertScope =
  | { kind: 'queue'; id: string }
  | { kind: 'process'; id: string }
  | { kind: 'system' };

export interface Alert {
  level: AlertLevel;
  /**
   * What kind of alert it is, in a word that does not change while it lasts —
   * a title carries a number ("silent for 16m") and cannot key anything.
   */
  code: string;
  title: string;
  detail: string;
  scope: AlertScope;
}

/** A claimed row still `processing` after this is almost always a dead claim. */
export const ACTIVE_STALL_SEC = 90 * 60;
/** A running worker that hasn't written a line in this long, while work waits. */
export const LOG_SILENCE_SEC = 15 * 60;
const DISK_WARN_PCT = 85;
const DISK_ERROR_PCT = 93;
const MEM_WARN_PCT = 92;
/**
 * CPU in use across the whole Mac (phase1088; was a load of 2 per core). A
 * render holds it high for minutes, so this is a warning on the page, never
 * an email.
 */
export const CPU_WARN_PCT = 95;
/** Of what the plan or the account allows. */
const LIMIT_WARN_PCT = 85;
const LIMIT_ERROR_PCT = 96;
/** Scratch dirs left in /tmp — a few are in flight, dozens are a leak. */
const SCRATCH_WARN = 25;
/**
 * The Mac reports twice a minute. Five missed reports is not a slow write: the
 * Mac is off, asleep, offline, or its reporter is down.
 */
export const REPORT_STALE_SEC = 150;
/** A scheduled job is late once two of its own intervals have passed, and ten minutes. */
const overdueAfterSec = (maxGapSec: number) => maxGapSec * 2 + 600;

export interface AlertInput {
  processes: ProcessSnapshot[];
  system: SystemSnapshot | null;
  queues: QueueSnapshot[];
  /**
   * How old the readings are when they came from the Mac's report rather than
   * from the Mac itself. Null or absent when they were read live.
   */
  reportAgeSec?: number | null;
  limits?: HostLimits | null;
  now?: number;
}

const ageSec = (iso: string | null, now: number): number | null => {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? (now - t) / 1000 : null;
};

const mins = (sec: number): string =>
  sec < 3600 ? `${Math.round(sec / 60)}m` : `${(sec / 3600).toFixed(1)}h`;

const LEVEL_ORDER: Record<AlertLevel, number> = { error: 0, warn: 1, info: 2 };

export function deriveAlerts({
  processes: reported,
  system: reportedSystem,
  queues,
  reportAgeSec = null,
  limits = null,
  now = Date.now(),
}: AlertInput): Alert[] {
  const out: Alert[] = [];

  // Readings from a Mac that has gone quiet say what was true when it last
  // spoke. "Render worker is running" off a ten-minute-old report is the
  // wrong thing to print under "the Mac is not answering" — so one alert
  // stands in for all of them, and the queues (read from the database, not
  // from the Mac) are still judged.
  const offline = reportAgeSec !== null && reportAgeSec > REPORT_STALE_SEC;
  const processes = offline ? [] : reported;
  const system = offline ? null : reportedSystem;
  if (offline) {
    out.push({
      scope: { kind: 'system' },
      level: 'error',
      code: 'offline',
      title: `Mac mini has not reported for ${mins(reportAgeSec)}`,
      detail:
        'It reports twice a minute. It is off, asleep, offline, or its reporter (com.percho.mac-report) is down — nothing renders until it is back.',
    });
  }

  for (const p of processes) {
    // Switched off to stay off is somebody's decision, not a fault.
    if (!p.installed || p.off) continue;

    if (!p.running && p.loaded === false) {
      out.push({
        scope: { kind: 'process', id: p.id },
        level: 'error',
        // Under the name of a crash, so an incident open from before stays one.
        code: 'down',
        title: `${p.name} is switched off`,
        detail: `Somebody unloaded it on the Mac; it did not crash. ${serviceOf(p.id)?.without ?? ''} Start it, or press "Leave it off" if that is meant: the page and the emails then let it be.`,
      });
      continue;
    }

    // A scheduled job is not running most of the time, and that is health.
    // What can be wrong with it is that its last run failed, or that it has
    // stopped being started — launchd on this Mac has been found holding
    // starts back ("pended nondemand spawn").
    if (p.schedule) {
      if (p.lastExitCode !== null && p.lastExitCode !== 0) {
        out.push({
          scope: { kind: 'process', id: p.id },
          level: 'error',
          code: 'failed-run',
          title: `${p.name}: the last run failed`,
          detail: `It ended with code ${p.lastExitCode}. It runs again by itself (${p.schedule.label}); if that fails too, its log says why.`,
        });
      }
      const since = ageSec(p.lastRunAt, now);
      if (!p.running && since !== null && since > overdueAfterSec(p.schedule.maxGapSec)) {
        out.push({
          scope: { kind: 'process', id: p.id },
          level: 'error',
          code: 'overdue',
          title: `${p.name} has not run for ${mins(since)}`,
          detail: `It is meant to run ${p.schedule.label}, and the Mac is not starting it. Press "Run now"; if it stays late after that, its schedule needs mending.`,
        });
      }
      continue;
    }

    if (!p.running) {
      out.push({
        scope: { kind: 'process', id: p.id },
        level: 'error',
        code: 'down',
        title: `${p.name} is not running`,
        detail:
          p.lastExitCode !== null && p.lastExitCode !== 0
            ? `It stopped with code ${p.lastExitCode} and has not come back by itself. Press Restart; if it stops again, its log says why.`
            : 'It should be running and is not. Press Restart; if it stops again, its log says why.',
      });
      continue;
    }

    if (p.stale && !serviceOf(p.id)?.fresh) {
      out.push({
        scope: { kind: 'process', id: p.id },
        level: 'warn',
        code: 'stale-code',
        title: `${p.name} is running older code`,
        detail: `It started ${p.uptimeSec ? formatDuration(p.uptimeSec) : 'some time'} ago and the code has changed since: a fix does nothing here until it restarts.`,
      });
    }

    if (p.repo?.behind) {
      out.push({
        scope: { kind: 'process', id: p.id },
        level: 'info',
        code: 'behind',
        title: `${p.name}'s checkout is ${p.repo.behind} commit(s) behind origin/main`,
        detail: `Running ${p.repo.sha} — ${p.repo.subject}`,
      });
    }
  }

  // The stall detector: a worker that is alive but silent while its own queues
  // have work is the failure the old page could not see.
  const waitingFor = (worker: 'render' | 'seedance') =>
    queues.filter((q) => q.worker === worker).reduce((n, q) => n + q.waiting, 0);

  for (const p of processes) {
    if (!p.running || !p.logModifiedAt) continue;
    const worker =
      p.id === 'render-worker' ? 'render' : p.id === 'seedance-worker' ? 'seedance' : null;
    if (!worker) continue;
    const silence = ageSec(p.logModifiedAt, now);
    const waiting = waitingFor(worker);
    if (silence !== null && silence > LOG_SILENCE_SEC && waiting > 0) {
      out.push({
        scope: { kind: 'process', id: p.id },
        level: 'error',
        code: 'silent',
        title: `${p.name} has been silent for ${mins(silence)}`,
        detail: `${waiting} jobs are waiting and it has written nothing to its log. It is up but not working. Press Restart.`,
      });
    }
  }

  for (const q of queues) {
    if (q.error) {
      out.push({
        scope: { kind: 'queue', id: q.id },
        level: 'warn',
        code: 'unreadable',
        title: `Can't read ${q.label}`,
        detail: q.error,
      });
      continue;
    }

    const waitAge = ageSec(q.oldestWaitingAt, now);
    // A long line that is moving is only a long line.
    if (
      q.waiting > 0 &&
      q.active === 0 &&
      q.patienceSec !== null &&
      waitAge !== null &&
      waitAge > q.patienceSec
    ) {
      out.push({
        scope: { kind: 'queue', id: q.id },
        level: 'error',
        code: 'waiting',
        title: `${q.label}: ${q.waiting} waiting, oldest ${mins(waitAge)}`,
        detail:
          'Nothing has picked it up. Whatever does this work is stopped or stuck: look for it under Services and restart it.',
      });
    }

    const activeAge = ageSec(q.oldestActiveAt, now);
    if (q.active > 0 && activeAge !== null && activeAge > ACTIVE_STALL_SEC) {
      out.push({
        scope: { kind: 'queue', id: q.id },
        level: 'warn',
        code: 'in-flight',
        title: `${q.label}: a row has been in flight for ${mins(activeAge)}`,
        detail:
          'Most likely a worker was restarted with it in hand. Such a job is put back in line by itself after half an hour; one still here after that is worth a look in the log.',
      });
    }

    if (q.failed24h > 0) {
      out.push({
        scope: { kind: 'queue', id: q.id },
        level: 'info',
        code: 'failed',
        title: `${q.label}: ${q.failed24h} failed in 24h`,
        detail: 'What each one ran into is under Recent transitions, at the foot of the page.',
      });
    }
  }

  if (system) {
    if (system.disk) {
      const pct = system.disk.usedPct;
      if (pct >= DISK_ERROR_PCT) {
        out.push({
          scope: { kind: 'system' },
          level: 'error',
          code: 'disk',
          title: `Disk ${pct.toFixed(0)}% full`,
          detail:
            'A film needs hundreds of MB while it is made, and jobs will start to fail. Files have to be cleared on the Mac.',
        });
      } else if (pct >= DISK_WARN_PCT) {
        out.push({
          scope: { kind: 'system' },
          level: 'warn',
          code: 'disk',
          title: `Disk ${pct.toFixed(0)}% full`,
          detail: 'Worth clearing on the Mac before the next batch of films.',
        });
      }
    }

    if (system.memory.usedPct >= MEM_WARN_PCT) {
      out.push({
        scope: { kind: 'system' },
        level: 'warn',
        code: 'memory',
        title: `Memory ${system.memory.usedPct.toFixed(0)}% used`,
        detail: 'Films are made slower until some is free again. Nothing to do unless it lasts.',
      });
    }

    if (system.cpuPct !== null && system.cpuPct >= CPU_WARN_PCT) {
      out.push({
        scope: { kind: 'system' },
        level: 'warn',
        code: 'cpu',
        title: `CPU ${system.cpuPct.toFixed(0)}% busy`,
        detail: 'Films take longer than usual. Nothing to do unless it lasts.',
      });
    }

    if (system.scratchDirs >= SCRATCH_WARN) {
      out.push({
        scope: { kind: 'system' },
        level: 'warn',
        code: 'scratch',
        title: `${system.scratchDirs} scratch directories in /tmp`,
        detail: 'Left behind by interrupted renders. Safe to delete when nothing is running.',
      });
    }
  }

  if (limits && !offline) {
    const { stream, codex } = limits;
    const streamPct = stream ? (stream.usedMin / stream.limitMin) * 100 : 0;
    if (stream && streamPct >= LIMIT_WARN_PCT) {
      out.push({
        scope: { kind: 'system' },
        level: streamPct >= LIMIT_ERROR_PCT ? 'error' : 'warn',
        code: 'stream',
        title: `Video storage ${streamPct.toFixed(0)}% full`,
        detail: `${Math.round(stream.usedMin)} of ${stream.limitMin} minutes on Cloudflare Stream. When it is full a finished film cannot be uploaded. Buy more minutes there, or remove cuts nothing plays under Storage below.`,
      });
    }
    if (codex && codex.usedPct >= 100) {
      out.push({
        scope: { kind: 'system' },
        level: 'warn',
        code: 'codex',
        title: 'The Codex week is used up',
        detail: `Research, film scripts and translations wait until it starts again${codex.resetsAt ? ` on ${codex.resetsAt.slice(0, 10)}` : ''}. Films already passed on Review are still made.`,
      });
    }
  }

  return out.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
}

/** The alerts belonging to one row, worst first. */
export function alertsFor(alerts: Alert[], kind: 'queue' | 'process', id: string): Alert[] {
  return alerts.filter((a) => a.scope.kind === kind && a.scope.id === id);
}

/** Host-level alerts — disk, memory, CPU, scratch. */
export function systemAlerts(alerts: Alert[]): Alert[] {
  return alerts.filter((a) => a.scope.kind === 'system');
}

/** Worst level present, or null when everything is clean. */
export function worstLevel(alerts: Alert[]): AlertLevel | null {
  if (alerts.some((a) => a.level === 'error')) return 'error';
  if (alerts.some((a) => a.level === 'warn')) return 'warn';
  return alerts.length ? 'info' : null;
}
