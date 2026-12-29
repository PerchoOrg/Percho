import { describe, expect, it } from 'vitest';
import {
  agentFamily,
  agentIdFromLabel,
  agentName,
  classify,
  cpuBusyPct,
  describeSchedule,
  isNoise,
  parseDf,
  parseEtime,
  parseLaunchctlList,
  parseLaunchctlRuns,
  parseLogChunk,
  parsePsTable,
  parseVmStat,
  withReclaimable,
} from './host-parsers';

const LAUNCHCTL = `PID\tStatus\tLabel
28408\t-15\tcom.percho.render-worker
-\t0\tcom.percho.seedance-worker
7265\t0\tcom.percho.litellm
`;

describe('parseLaunchctlList', () => {
  it('reads pid and last exit status', () => {
    expect(parseLaunchctlList(LAUNCHCTL, 'com.percho.render-worker')).toEqual({
      pid: 28408,
      lastExitCode: -15,
    });
  });

  it('reports a loaded-but-stopped agent as pidless', () => {
    expect(parseLaunchctlList(LAUNCHCTL, 'com.percho.seedance-worker')).toEqual({
      pid: null,
      lastExitCode: 0,
    });
  });

  it('returns null for a label that is not installed', () => {
    expect(parseLaunchctlList(LAUNCHCTL, 'com.percho.nope')).toBeNull();
  });

  it('does not match a label by prefix', () => {
    expect(parseLaunchctlList(LAUNCHCTL, 'com.percho.render')).toBeNull();
  });
});

describe('parseEtime', () => {
  it('parses MM:SS', () => expect(parseEtime('05:09')).toBe(309));
  it('parses HH:MM:SS', () => expect(parseEtime('2:05:09')).toBe(7509));
  it('parses DD-HH:MM:SS', () => expect(parseEtime('3-02:05:09')).toBe(266_709));
  it('is zero for junk', () => expect(parseEtime('what')).toBe(0));
});

describe('parsePsTable', () => {
  it('converts RSS from KB and etime to seconds', () => {
    const rows = parsePsTable('28408   0.4  105424 3-02:05:09\n61478  12.0   43968       05:09\n');
    expect(rows.get(28408)).toEqual({
      cpuPct: 0.4,
      rssBytes: 105_424 * 1024,
      uptimeSec: 266_709,
    });
    expect(rows.get(61478)?.uptimeSec).toBe(309);
  });

  it('skips lines that are not a process row', () => {
    expect(parsePsTable('\n  \nnot a row\n').size).toBe(0);
  });
});

describe('parseVmStat', () => {
  const VM = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                               10000.
Pages active:                            500000.
Pages inactive:                           20000.
Pages speculative:                         5000.
Pages purgeable:                           1000.
`;

  it('counts reclaimable pages as available', () => {
    const total = 16 * 1024 ** 3;
    const mem = parseVmStat(VM, total);
    expect(mem?.availableBytes).toBe(36_000 * 16_384);
    expect(mem?.usedPct).toBeCloseTo(((total - 36_000 * 16_384) / total) * 100, 5);
  });

  it('returns null when the page size line is missing', () => {
    expect(parseVmStat('nonsense', 1024)).toBeNull();
  });
});

describe('cpuBusyPct', () => {
  const t = (busy: number, idle: number) => ({ user: busy, nice: 0, sys: 0, idle, irq: 0 });

  it('is the busy share of all ticks across the cores', () => {
    // Core one: 30 busy of 100. Core two: 10 busy of 100. 40 of 200 = 20%.
    expect(cpuBusyPct([t(0, 0), t(0, 0)], [t(30, 70), t(10, 90)])).toBe(20);
  });

  it('is null when no time passed or the core count changed', () => {
    expect(cpuBusyPct([t(5, 5)], [t(5, 5)])).toBeNull();
    expect(cpuBusyPct([t(0, 0)], [t(1, 1), t(1, 1)])).toBeNull();
    expect(cpuBusyPct([], [])).toBeNull();
  });
});

describe('parseDf', () => {
  it('reads total and available 1K blocks', () => {
    const df = `Filesystem 1024-blocks      Used Available Capacity iused ifree %iused  Mounted on
/dev/disk3s1s1  971350180 400000000 500000000    45%  1234 5678   18%   /
`;
    expect(parseDf(df)).toEqual({
      totalBytes: 971_350_180 * 1024,
      freeBytes: 500_000_000 * 1024,
      usedPct: ((971_350_180 - 500_000_000) / 971_350_180) * 100,
    });
  });

  it('returns null when df printed only a header', () => {
    expect(parseDf('Filesystem 1024-blocks\n')).toBeNull();
  });
});

describe('isNoise', () => {
  it('hides ffmpeg progress and banner lines', () => {
    for (const line of [
      'frame=  406 fps=0.0 q=-1.0 size=   11264KiB time=00:00:13.35',
      '[out#0/mp4 @ 0xc77045740] video:86969KiB audio:2173KiB',
      '  Stream #0:0(und): Video: h264 (High)',
      '    encoder         : Lavc62.28.102 libx264',
      '[aac @ 0xc7735d180] Qavg: 610.910',
      '',
    ]) {
      expect(isNoise(line), line).toBe(true);
    }
  });

  it('keeps the lines the worker itself writes', () => {
    for (const line of [
      '[worker] starting, polling every 5s',
      '[assembly c111b4ee] uploaded to CF: 7e11f289',
      '[seedance-worker 2026-08-21T05:44:00.452Z] tick done 257 ms 0 jobs',
    ]) {
      expect(isNoise(line), line).toBe(false);
    }
  });
});

describe('classify', () => {
  it('flags failures', () => {
    expect(classify('[job 12ab] failed: CF upload 500')).toBe('error');
    expect(classify('Traceback (most recent call last):')).toBe('error');
  });
  it('flags retries and skips', () => {
    expect(classify('[bgm] skipped 2 tracks')).toBe('warn');
  });
  it('leaves ordinary lines alone', () => {
    expect(classify('[worker] starting, polling every 5s')).toBe('info');
  });
});

describe('parseLogChunk', () => {
  const RAW = [
    'ed line from the middle of a write',
    '[worker] starting, polling every 5s',
    'frame=  406 fps=0.0 q=-1.0',
    '[assembly abc] failed: boom',
  ].join('\n');

  it('drops the partial first line of a mid-file tail', () => {
    const lines = parseLogChunk(RAW, { partialFirstLine: true });
    expect(lines.map((l) => l.text)).toEqual([
      '[worker] starting, polling every 5s',
      '[assembly abc] failed: boom',
    ]);
  });

  it('keeps the first line when the tail started at byte 0', () => {
    expect(parseLogChunk(RAW, { partialFirstLine: false })).toHaveLength(3);
  });

  it('can show the noise when asked', () => {
    expect(parseLogChunk(RAW, { hideNoise: false })).toHaveLength(4);
  });

  it('filters case-insensitively and levels what survives', () => {
    const lines = parseLogChunk(RAW, { query: 'ASSEMBLY' });
    expect(lines).toHaveLength(1);
    expect(lines[0]?.level).toBe('error');
  });

  it('keeps the LAST n lines, renumbered from 1', () => {
    const many = Array.from({ length: 50 }, (_, i) => `[worker] line ${i}`).join('\n');
    const lines = parseLogChunk(many, { limit: 3 });
    expect(lines.map((l) => l.text)).toEqual([
      '[worker] line 47',
      '[worker] line 48',
      '[worker] line 49',
    ]);
    expect(lines.map((l) => l.n)).toEqual([1, 2, 3]);
  });

  it('reads a timestamp when the line carries one', () => {
    const [line] = parseLogChunk('[seedance-worker 2026-08-21T05:44:00.452Z] tick done');
    expect(line?.ts).toBe('2026-08-21T05:44:00.452Z');
  });
});

describe('launchd agents', () => {
  it('takes an id only from a label of ours', () => {
    expect(agentIdFromLabel('com.percho.render-worker-cpu-2')).toBe('render-worker-cpu-2');
    expect(agentIdFromLabel('com.apple.Finder')).toBeNull();
    expect(agentIdFromLabel('com.percho.')).toBeNull();
    expect(agentIdFromLabel('com.percho.a; rm -rf')).toBeNull();
    expect(agentIdFromLabel('com.percho.Upper')).toBeNull();
  });

  it('names an agent from its id', () => {
    expect(agentName('render-worker')).toBe('Render worker');
    expect(agentName('render-worker-cpu-2')).toBe('Render worker CPU 2');
    expect(agentName('share-cuts')).toBe('Share cuts');
    expect(agentName('litellm')).toBe('LiteLLM proxy');
    expect(agentName('fmls-refresh')).toBe('FMLS refresh');
  });

  it('knows which queues an agent drains', () => {
    expect(agentFamily('render-worker')).toBe('render');
    expect(agentFamily('render-worker-6')).toBe('render');
    expect(agentFamily('render-worker-cpu-1')).toBe('render');
    expect(agentFamily('seedance-worker')).toBe('seedance');
    expect(agentFamily('share-cuts')).toBeNull();
  });

  it('reads the run count from launchctl print', () => {
    const text = '\tstate = not running\n\truns = 33\n\tlast exit code = 0\n';
    expect(parseLaunchctlRuns(text)).toBe(33);
    expect(parseLaunchctlRuns('Could not find service')).toBeNull();
  });
});

describe('describeSchedule', () => {
  it('is null for a job that is meant to stay up', () => {
    expect(describeSchedule({})).toBeNull();
  });

  it('reads an interval', () => {
    expect(describeSchedule({ StartInterval: 300 })).toEqual({
      label: 'every 5 min',
      maxGapSec: 300,
    });
    expect(describeSchedule({ StartInterval: 7200 })?.label).toBe('every 2 h');
  });

  it('reads daily times and the longest wait between them', () => {
    expect(
      describeSchedule({
        StartCalendarInterval: [
          { Hour: 13, Minute: 17 },
          { Hour: 1, Minute: 17 },
          { Hour: 7, Minute: 17 },
          { Hour: 19, Minute: 17 },
        ],
      }),
    ).toEqual({ label: '01:17 · 07:17 · 13:17 · 19:17', maxGapSec: 6 * 3600 });
  });

  it('takes one daily time as a day apart', () => {
    expect(describeSchedule({ StartCalendarInterval: { Hour: 3, Minute: 0 } })).toEqual({
      label: '03:00',
      maxGapSec: 86_400,
    });
  });

  it('takes a weekday as a week apart', () => {
    // com.percho.community-facts, called 59 hours late two days after its run.
    expect(
      describeSchedule({ StartCalendarInterval: { Weekday: 0, Hour: 4, Minute: 47 } }),
    ).toEqual({ label: 'Sun 04:47', maxGapSec: 7 * 86_400 });
    expect(
      describeSchedule({
        StartCalendarInterval: [
          { Weekday: 5, Hour: 9, Minute: 0 },
          { Weekday: 1, Hour: 9, Minute: 0 },
        ],
      }),
    ).toEqual({ label: 'Mon 09:00 · Fri 09:00', maxGapSec: 4 * 86_400 });
    // launchd takes 7 for Sunday too.
    expect(describeSchedule({ StartCalendarInterval: { Weekday: 7, Hour: 0 } })?.label).toBe(
      'Sun 00:00',
    );
  });

  it('takes an entry with no hour as hourly', () => {
    expect(describeSchedule({ StartCalendarInterval: { Minute: 5 } })?.maxGapSec).toBe(3600);
  });
});

describe('withReclaimable', () => {
  const df = { totalBytes: 500e9, freeBytes: 18e9, usedPct: 96.4 };

  it('takes what macOS can give back as free', () => {
    const disk = withReclaimable(df, '212000000000\n');
    expect(disk.freeBytes).toBe(212e9);
    expect(disk.usedPct).toBeCloseTo(57.6);
    expect(disk.nowBytes).toBe(18e9);
  });

  it('keeps df’s reading where macOS gives none, or one that makes no sense', () => {
    expect(withReclaimable(df, null)).toEqual(df);
    expect(withReclaimable(df, '')).toEqual(df);
    expect(withReclaimable(df, 'undefined')).toEqual(df);
    expect(withReclaimable(df, '1000')).toEqual(df);
  });
});
