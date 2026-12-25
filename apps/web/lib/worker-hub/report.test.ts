import { describe, expect, it } from 'vitest';
import type { Alert } from './alerts';
import type { ProcessSnapshot } from './host';
import {
  type HostSample,
  bucketSamples,
  clipLogLines,
  problemsFrom,
  reportAgeSec,
  toStart,
  withRunTimes,
} from './report';
import { parseHostReport } from './report-schema';

const AT = '2026-12-03T04:00:00.000Z';
const EARLIER = '2026-12-03T03:00:00.000Z';

function job(over: Partial<ProcessSnapshot>): ProcessSnapshot {
  return {
    id: 'spotlights',
    label: 'com.percho.spotlights',
    name: 'Spotlights',
    description: '',
    installed: true,
    running: false,
    pid: null,
    lastExitCode: 0,
    cpuPct: null,
    rssBytes: null,
    uptimeSec: null,
    startedAt: null,
    workingDir: null,
    logPath: null,
    logBytes: null,
    logModifiedAt: '2026-12-02T20:00:00.000Z',
    entryScript: null,
    sourceModifiedAt: null,
    stale: false,
    repo: null,
    schedule: { label: 'every 5 min', maxGapSec: 300 },
    runs: 4,
    lastRunAt: null,
    ...over,
  };
}

describe('withRunTimes', () => {
  it('leaves an agent with no schedule alone', () => {
    const daemon = job({ id: 'litellm', schedule: null });
    expect(withRunTimes([daemon], null, AT)).toEqual([daemon]);
  });

  it('takes the log as witness when there is no earlier report', () => {
    expect(withRunTimes([job({})], null, AT)[0]?.lastRunAt).toBe('2026-12-02T20:00:00.000Z');
  });

  it('stamps the report in which the run count moved', () => {
    const before = [job({ runs: 3, lastRunAt: EARLIER })];
    expect(withRunTimes([job({ runs: 4 })], before, AT)[0]?.lastRunAt).toBe(AT);
  });

  it('keeps the earlier time while the count stands still', () => {
    const before = [job({ runs: 4, lastRunAt: EARLIER })];
    expect(withRunTimes([job({ runs: 4 })], before, AT)[0]?.lastRunAt).toBe(EARLIER);
  });

  it('counts a job caught running as running now', () => {
    const before = [job({ runs: 4, lastRunAt: EARLIER })];
    expect(withRunTimes([job({ running: true })], before, AT)[0]?.lastRunAt).toBe(AT);
  });
});

const alert = (over: Partial<Alert>): Alert => ({
  level: 'error',
  code: 'down',
  title: 'Render worker 3 is not running',
  detail: 'no pid',
  scope: { kind: 'process', id: 'render-worker-3' },
  ...over,
});

describe('problemsFrom', () => {
  it('keeps errors on the Mac and nothing else', () => {
    const problems = problemsFrom(
      [
        alert({}),
        alert({ level: 'warn', code: 'stale-code' }),
        alert({ scope: { kind: 'queue', id: 'tour-assemblies' }, code: 'waiting' }),
        alert({ scope: { kind: 'system' }, code: 'disk', title: 'Disk 95% full' }),
      ],
      null,
      AT,
    );
    expect(problems.map((p) => p.key)).toEqual([
      'process:render-worker-3:down',
      'system:host:disk',
    ]);
    expect(problems[0]?.since).toBe(AT);
  });

  it('carries the time a problem was first seen', () => {
    const before = [{ key: 'process:render-worker-3:down', title: '', detail: '', since: EARLIER }];
    expect(problemsFrom([alert({})], before, AT)[0]?.since).toBe(EARLIER);
  });
});

describe('toStart', () => {
  const daemon = (over: Partial<ProcessSnapshot>) =>
    job({ schedule: null, running: false, loaded: true, ...over });

  it('starts what ended and was left down, and nothing else', () => {
    expect(
      toStart([
        daemon({ id: 'render-worker-3' }),
        daemon({ id: 'share-cuts', running: true }),
        daemon({ id: 'codex-research', off: true, loaded: false }),
        daemon({ id: 'board-loop', loaded: false }),
        daemon({ id: 'mac-report' }),
        job({ id: 'fmls-refresh', loaded: true }),
      ]),
    ).toEqual(['render-worker-3']);
  });
});

describe('reportAgeSec', () => {
  it('is null when the Mac has never reported', () => {
    expect(reportAgeSec(null, Date.parse(AT))).toBeNull();
  });
  it('counts seconds since the report', () => {
    expect(reportAgeSec(EARLIER, Date.parse(AT))).toBe(3600);
  });
});

describe('bucketSamples', () => {
  const sample = (at: string, over: Partial<HostSample> = {}): HostSample => ({
    at,
    cpu_pct: 20,
    mem_pct: 50,
    disk_pct: 10,
    agents_up: 12,
    agents_total: 12,
    ...over,
  });

  it('means the CPU and keeps the worst agent count of a bucket', () => {
    const now = Date.parse(AT);
    const out = bucketSamples(
      [
        sample('2026-12-03T03:50:00.000Z', { cpu_pct: 20 }),
        sample('2026-12-03T03:55:00.000Z', { cpu_pct: 60, agents_up: 10 }),
      ],
      now,
      24,
    );
    expect(out).toHaveLength(24);
    expect(out[23]).toMatchObject({ cpu: 40, mem: 50, up: 10, total: 12 });
  });

  it('means the CPU over the samples that carry one', () => {
    const out = bucketSamples(
      [
        sample('2026-12-03T03:50:00.000Z', { cpu_pct: null }),
        sample('2026-12-03T03:55:00.000Z', { cpu_pct: 30 }),
      ],
      Date.parse(AT),
      24,
    );
    expect(out[23]).toMatchObject({ cpu: 30, mem: 50 });
  });

  it('leaves an hour with no report empty', () => {
    const out = bucketSamples([sample('2026-12-03T03:50:00.000Z')], Date.parse(AT), 24);
    expect(out[22]).toMatchObject({ cpu: null, mem: null, up: null });
  });

  it('drops a sample older than the span', () => {
    const out = bucketSamples([sample('2026-12-01T00:00:00.000Z')], Date.parse(AT), 24);
    expect(out.every((b) => b.cpu === null)).toBe(true);
  });
});

describe('clipLogLines', () => {
  it('keeps the last lines, in order', () => {
    const lines = Array.from({ length: 40 }, (_, i) => `line ${i}`);
    const out = clipLogLines(lines);
    expect(out).toHaveLength(25);
    expect(out.at(-1)).toBe('line 39');
    expect(out[0]).toBe('line 15');
  });

  it('stops at the size a report may carry', () => {
    const out = clipLogLines(Array.from({ length: 25 }, () => 'x'.repeat(390)));
    expect(out.length).toBeLessThan(10);
  });
});

describe('parseHostReport', () => {
  it('refuses a row that is not a report', () => {
    expect(parseHostReport({ processes: 'no' })).toBeNull();
    expect(parseHostReport(null)).toBeNull();
  });

  it('fills what an older report did not carry', () => {
    const report = parseHostReport({
      processes: [{ id: 'litellm', name: 'LiteLLM proxy' }],
      system: { hostname: 'mac', loadAvg: [1, 1, 1] },
    });
    expect(report?.logs).toEqual({});
    expect(report?.tunnel).toEqual({ running: false, url: null });
    expect(report?.problems).toEqual([]);
    expect(report?.system.cpuPct).toBeNull();
  });
});
