import { describe, expect, it } from 'vitest';
import {
  ACTIVE_STALL_SEC,
  LOG_SILENCE_SEC,
  REPORT_STALE_SEC,
  alertsFor,
  deriveAlerts,
  systemAlerts,
  worstLevel,
} from './alerts';
import type { ProcessSnapshot, SystemSnapshot } from './host';
import type { QueueSnapshot } from './queues';

/** What the lines below allow before a wait is a stall. */
const PATIENCE_SEC = 30 * 60;
const NOW = Date.parse('2026-08-21T12:00:00.000Z');
const agoIso = (sec: number) => new Date(NOW - sec * 1000).toISOString();

function proc(over: Partial<ProcessSnapshot> = {}): ProcessSnapshot {
  return {
    id: 'render-worker',
    label: 'com.percho.render-worker',
    name: 'Render worker',
    description: '',
    installed: true,
    running: true,
    pid: 1,
    lastExitCode: 0,
    cpuPct: 1,
    rssBytes: 1,
    uptimeSec: 3600,
    startedAt: agoIso(3600),
    workingDir: '/repo',
    logPath: '/tmp/x.log',
    logBytes: 10,
    logModifiedAt: agoIso(10),
    entryScript: '/repo/worker.py',
    sourceModifiedAt: agoIso(7200),
    stale: false,
    repo: null,
    schedule: null,
    runs: 1,
    lastRunAt: null,
    ...over,
  };
}

function queue(over: Partial<QueueSnapshot> = {}): QueueSnapshot {
  return {
    id: 'render-jobs',
    label: 'Home tour renders',
    worker: 'render',
    hint: '',
    waiting: 0,
    active: 0,
    failed24h: 0,
    done24h: 0,
    oldestWaitingAt: null,
    oldestActiveAt: null,
    patienceSec: PATIENCE_SEC,
    etaMin: null,
    error: null,
    ...over,
  };
}

function system(over: Partial<SystemSnapshot> = {}): SystemSnapshot {
  return {
    hostname: 'mac',
    platform: 'darwin',
    arch: 'arm64',
    cpuCount: 10,
    cpuPct: 10,
    uptimeSec: 1000,
    memory: { totalBytes: 100, availableBytes: 60, usedPct: 40 },
    disk: { totalBytes: 100, freeBytes: 60, usedPct: 40 },
    scratchDirs: 2,
    ffmpegProcs: 0,
    ...over,
  };
}

const run = (input: Parameters<typeof deriveAlerts>[0]) => deriveAlerts({ now: NOW, ...input });

describe('deriveAlerts', () => {
  it('is silent on a healthy box', () => {
    expect(run({ processes: [proc()], system: system(), queues: [queue()] })).toEqual([]);
  });

  it('does not warn about work that is merely in progress', () => {
    const alerts = run({
      processes: [proc()],
      system: system({ ffmpegProcs: 1 }),
      queues: [
        queue({ waiting: 4, oldestWaitingAt: agoIso(120), active: 1, oldestActiveAt: agoIso(60) }),
      ],
    });
    expect(alerts).toEqual([]);
  });

  it('escalates the same queue once it has waited too long', () => {
    const alerts = run({
      processes: [proc()],
      system: system(),
      queues: [queue({ waiting: 4, oldestWaitingAt: agoIso(PATIENCE_SEC + 60) })],
    });
    expect(alerts[0]?.level).toBe('error');
    expect(alerts[0]?.title).toContain('4 waiting');
  });

  it('leaves a long line alone while it moves, and one whose wait means nothing', () => {
    const old = { waiting: 40, oldestWaitingAt: agoIso(PATIENCE_SEC + 7200) };
    const judge = (over: Partial<QueueSnapshot>) =>
      run({ processes: [proc()], system: system(), queues: [queue({ ...old, ...over })] });
    expect(judge({ active: 5, oldestActiveAt: agoIso(60) })).toEqual([]);
    expect(judge({ patienceSec: null })).toEqual([]);
    expect(judge({})).toHaveLength(1);
  });

  it('flags a claim left behind by a restart', () => {
    const alerts = run({
      processes: [proc()],
      system: system(),
      queues: [queue({ active: 1, oldestActiveAt: agoIso(ACTIVE_STALL_SEC + 60) })],
    });
    expect(alerts[0]?.level).toBe('warn');
    expect(alerts[0]?.title).toContain('in flight');
  });

  it('calls a silent-but-running worker an error only when work is waiting', () => {
    const silent = proc({ logModifiedAt: agoIso(LOG_SILENCE_SEC + 60) });

    expect(run({ processes: [silent], system: system(), queues: [queue()] })).toEqual([]);

    const alerts = run({
      processes: [silent],
      system: system(),
      queues: [queue({ waiting: 2, oldestWaitingAt: agoIso(60) })],
    });
    expect(alerts.some((a) => a.level === 'error' && a.title.includes('silent'))).toBe(true);
  });

  it('does not blame the render worker for a seedance queue', () => {
    const silent = proc({ logModifiedAt: agoIso(LOG_SILENCE_SEC + 60) });
    const alerts = run({
      processes: [silent],
      system: system(),
      queues: [queue({ worker: 'seedance', waiting: 3, oldestWaitingAt: agoIso(60) })],
    });
    expect(alerts.some((a) => a.title.includes('silent'))).toBe(false);
  });

  it('reports a stopped agent and its exit code', () => {
    const alerts = run({
      processes: [proc({ running: false, pid: null, lastExitCode: 78 })],
      system: system(),
      queues: [],
    });
    expect(alerts[0]?.level).toBe('error');
    expect(alerts[0]?.detail).toContain('78');
  });

  it('says one unloaded by hand is switched off, under the same key as a crash', () => {
    const gone = { running: false, pid: null, lastExitCode: null, loaded: false };
    const alerts = run({ processes: [proc(gone)], system: system(), queues: [] });
    expect(alerts[0]).toMatchObject({
      level: 'error',
      code: 'down',
      title: 'Render worker is switched off',
    });
    // Before a job's schedule is looked at: unloaded, it will never run.
    const scheduled = { ...gone, schedule: { label: '04:47', maxGapSec: 86_400 } };
    expect(run({ processes: [proc(scheduled)], system: system(), queues: [] })[0]?.title).toContain(
      'switched off',
    );
  });

  it('says nothing of a service switched off to stay off', () => {
    const off = proc({ running: false, pid: null, loaded: false, off: true });
    expect(run({ processes: [off], system: system(), queues: [] })).toEqual([]);
  });

  it('says nothing about an agent that is not installed here', () => {
    expect(
      run({ processes: [proc({ installed: false, running: false })], system: null, queues: [] }),
    ).toEqual([]);
  });

  it('warns when the running process predates its source', () => {
    const alerts = run({ processes: [proc({ stale: true })], system: system(), queues: [] });
    expect(alerts[0]?.title).toContain('older code');
  });

  it('does not ask a restart of a service that starts each job afresh', () => {
    const alerts = run({
      processes: [proc({ id: 'share-cuts', name: 'Share cuts', stale: true })],
      system: system(),
      queues: [],
    });
    expect(alerts).toEqual([]);
  });

  it('escalates disk pressure by threshold', () => {
    const warn = run({
      processes: [],
      system: system({ disk: { totalBytes: 100, freeBytes: 12, usedPct: 88 } }),
      queues: [],
    });
    expect(warn[0]?.level).toBe('warn');

    const err = run({
      processes: [],
      system: system({ disk: { totalBytes: 100, freeBytes: 4, usedPct: 96 } }),
      queues: [],
    });
    expect(err[0]?.level).toBe('error');
  });

  it('warns, never errors, on a busy CPU', () => {
    const busy = run({ processes: [], system: system({ cpuPct: 97 }), queues: [] });
    expect(busy).toEqual([expect.objectContaining({ level: 'warn', title: 'CPU 97% busy' })]);
    expect(run({ processes: [], system: system({ cpuPct: 80 }), queues: [] })).toEqual([]);
    expect(run({ processes: [], system: system({ cpuPct: null }), queues: [] })).toEqual([]);
  });

  it('warns before video storage is full, and says when the Codex week is gone', () => {
    const judge = (usedMin: number, usedPct: number) =>
      run({
        processes: [],
        system: system(),
        queues: [],
        limits: {
          at: agoIso(60),
          stream: { usedMin, limitMin: 1000 },
          codex: { usedPct, resetsAt: '2026-12-30T10:00:00.000Z' },
        },
      }).map((a) => [a.level, a.title]);
    expect(judge(700, 82)).toEqual([]);
    expect(judge(900, 82)).toEqual([['warn', 'Video storage 90% full']]);
    expect(judge(980, 100)).toEqual([
      ['error', 'Video storage 98% full'],
      ['warn', 'The Codex week is used up'],
    ]);
  });

  it('surfaces a queue whose read failed instead of reporting zero', () => {
    const alerts = run({ processes: [], system: null, queues: [queue({ error: 'timeout' })] });
    expect(alerts[0]).toMatchObject({ level: 'warn', detail: 'timeout' });
  });

  it('sorts errors above warnings above info', () => {
    const alerts = run({
      processes: [proc({ stale: true })],
      system: system(),
      queues: [
        queue({ failed24h: 3 }),
        queue({ id: 'q2', waiting: 1, oldestWaitingAt: agoIso(PATIENCE_SEC + 1) }),
      ],
    });
    expect(alerts.map((a) => a.level)).toEqual(['error', 'warn', 'info']);
  });
});

describe('worstLevel', () => {
  const bare = (level: 'info' | 'error') => ({
    level,
    code: '',
    title: '',
    detail: '',
    scope: { kind: 'system' } as const,
  });

  it('is null when there is nothing to say', () => expect(worstLevel([])).toBeNull());
  it('picks the worst present', () => {
    expect(worstLevel([bare('info'), bare('error')])).toBe('error');
  });
});

describe('alert attribution', () => {
  // The table prints each alert on its own row, so every alert must name the
  // row it belongs to — an unattributed one would silently never be displayed.
  const alerts = run({
    processes: [proc({ stale: true })],
    system: system({ disk: { totalBytes: 100, freeBytes: 2, usedPct: 98 } }),
    queues: [queue({ id: 'q-hot', failed24h: 2 })],
  });

  it('gives every alert a scope', () => {
    expect(alerts.length).toBeGreaterThan(0);
    for (const a of alerts) expect(a.scope).toBeDefined();
  });

  it('files a stale process under that process', () => {
    const mine = alertsFor(alerts, 'process', 'render-worker');
    expect(mine.map((a) => a.title)).toContain('Render worker is running older code');
  });

  it('files a queue alert under that queue and no other', () => {
    expect(alertsFor(alerts, 'queue', 'q-hot')).toHaveLength(1);
    expect(alertsFor(alerts, 'queue', 'render-jobs')).toHaveLength(0);
  });

  it('does not file a disk alert under a queue or a process', () => {
    const host = systemAlerts(alerts);
    expect(host.map((a) => a.title)).toEqual(['Disk 98% full']);
    expect(alertsFor(alerts, 'process', 'render-worker')).not.toContain(host[0]);
  });
});

describe('scheduled jobs', () => {
  const scheduled = (over: Partial<ProcessSnapshot> = {}) =>
    proc({
      id: 'spotlights',
      name: 'Spotlights',
      running: false,
      pid: null,
      schedule: { label: 'every 5 min', maxGapSec: 300 },
      lastRunAt: agoIso(120),
      ...over,
    });
  const run = (p: ProcessSnapshot) =>
    deriveAlerts({ processes: [p], system: system(), queues: [], now: NOW });

  it('does not call a job between runs "not running"', () => {
    expect(run(scheduled())).toEqual([]);
  });

  it('says so when the last run failed', () => {
    const alerts = run(scheduled({ lastExitCode: 1 }));
    expect(alerts[0]).toMatchObject({ level: 'error', code: 'failed-run' });
  });

  it('says so when launchd has stopped starting it', () => {
    const alerts = run(scheduled({ lastRunAt: agoIso(9 * 3600) }));
    expect(alerts[0]).toMatchObject({ level: 'error', code: 'overdue' });
    expect(alerts[0]?.title).toBe('Spotlights has not run for 9.0h');
  });

  it('allows two intervals and ten minutes before calling it late', () => {
    expect(run(scheduled({ lastRunAt: agoIso(300 * 2 + 590) }))).toEqual([]);
  });

  it('says nothing about a job it has never seen start', () => {
    expect(run(scheduled({ lastRunAt: null }))).toEqual([]);
  });
});

describe('a Mac that has gone quiet', () => {
  it('raises one alert in place of what the old report says', () => {
    const alerts = deriveAlerts({
      processes: [proc({ running: false, pid: null })],
      system: system({ disk: { totalBytes: 100, freeBytes: 2, usedPct: 98 } }),
      queues: [],
      reportAgeSec: 14 * 60,
      now: NOW,
    });
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ level: 'error', code: 'offline' });
    expect(alerts[0]?.title).toBe('Mac mini has not reported for 14m');
  });

  it('still judges the queues, which are read from the database', () => {
    const alerts = deriveAlerts({
      processes: [],
      system: null,
      queues: [queue({ waiting: 3, oldestWaitingAt: agoIso(PATIENCE_SEC + 60) })],
      reportAgeSec: REPORT_STALE_SEC + 1,
      now: NOW,
    });
    expect(alerts.map((a) => a.code).sort()).toEqual(['offline', 'waiting']);
  });

  it('trusts a report a minute old', () => {
    expect(
      deriveAlerts({
        processes: [proc()],
        system: system(),
        queues: [],
        reportAgeSec: 60,
        now: NOW,
      }),
    ).toEqual([]);
  });
});
