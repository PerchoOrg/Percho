import type { CodexLimits } from '@/lib/insights/codex';
import { describe, expect, it } from 'vitest';
import {
  type RunMark,
  boardQueue,
  keptForBoards,
  limitsLine,
  researchQueue,
  researchWait,
  researchedOf,
  startedOf,
} from './research-queue';
import type { QueueRow, QueueTarget } from './target-queue';

const row = (id: string, name = 'Hamilton Mill'): QueueRow => ({
  id,
  slug: id,
  name,
  lat: 34.05,
  lng: -83.9,
  source: 'nextdoor',
});
const target = (
  rank: number,
  r: QueueRow | null,
  over: Partial<QueueTarget> = {},
): QueueTarget => ({
  fmlsKey: 'hamilton mill',
  name: r?.name ?? 'No Row',
  city: 'Dacula',
  form: 'amenity',
  rank,
  lat: 34.05,
  lng: -83.9,
  row: r,
  ...over,
});
const run = (over: Partial<RunMark>): RunMark => ({
  community_id: 'a',
  status: 'researching',
  ok: null,
  spotlight: null,
  ...over,
});
const none = new Set<string>();
const noIssue = () => null;

describe('startedOf / researchedOf', () => {
  it('does not count a run that only researched as a film started', () => {
    const runs = [
      run({ community_id: 'a', ok: true }),
      run({ community_id: 'b', status: 'fetching_photos', ok: true }),
      run({ community_id: 'c', status: 'failed' }),
      run({ community_id: 'd', spotlight: 'film-1' }),
      run({ community_id: 'e' }),
    ];
    expect([...startedOf(runs)].sort()).toEqual(['b', 'c', 'd']);
    expect([...researchedOf(runs)].sort()).toEqual(['a', 'b']);
  });
});

describe('researchQueue', () => {
  it('takes the targets by rank, whatever their form or city', () => {
    const { ready } = researchQueue({
      targets: [
        target(9, row('c'), { form: 'building', city: 'Nowhere' }),
        target(2, row('a'), { form: 'plain' }),
        target(5, row('b')),
      ],
      researched: none,
      started: none,
      nameIssue: noIssue,
    });
    expect(ready.map((t) => t.rank)).toEqual([2, 5, 9]);
  });

  it('passes over a target with no row, one researched, one filmed, one under a plat name', () => {
    const { ready, held } = researchQueue({
      targets: [
        target(1, null),
        target(2, row('a')),
        target(3, row('b')),
        target(4, row('c', 'Polo Fields Phase 6 Sheet 2')),
        target(5, row('d')),
      ],
      researched: new Set(['a']),
      started: new Set(['b']),
      nameIssue: (name) => (/Sheet/.test(name) ? 'a plat' : null),
    });
    expect(ready.map((t) => t.rank)).toEqual([5]);
    expect(held.map((h) => h.why)).toEqual(['no_row', 'researched', 'started', 'name']);
  });

  it('researches a row two targets share once', () => {
    const shared = row('a');
    const { ready } = researchQueue({
      targets: [target(1, shared), target(2, shared)],
      researched: none,
      started: none,
      nameIssue: noIssue,
    });
    expect(ready.map((t) => t.rank)).toEqual([1]);
  });
});

describe('boardQueue', () => {
  it('takes what is researched and not yet a film started, by rank, a shared row once', () => {
    const shared = row('a');
    const boards = boardQueue({
      targets: [
        target(7, row('d', 'Polo Fields Phase 6 Sheet 2')),
        target(5, row('c')),
        target(3, row('b')),
        target(2, shared),
        target(1, shared),
        target(4, null),
        target(6, row('e')),
      ],
      researched: new Set(['a', 'b', 'd', 'e']),
      started: new Set(['b']),
      nameIssue: (name) => (/Sheet/.test(name) ? 'a plat' : null),
    });
    expect(boards.map((t) => t.rank)).toEqual([1, 6]);
  });
});

describe('researchWait', () => {
  const now = Date.UTC(2026, 11, 23, 9, 30);
  const inHours = (h: number) => Math.round((now + h * 3_600_000) / 1000);
  const limits = (five: number, week: number, weekEndsIn = 150): CodexLimits => ({
    primary: { usedPercent: five, windowDurationMins: 300, resetsAt: inHours(4) },
    secondary: { usedPercent: week, windowDurationMins: 10080, resetsAt: inHours(weekEndsIn) },
    allowed: true,
  });
  /** The plan above Plus: the week alone. */
  const weekOnly = (week: number): CodexLimits => ({
    primary: { usedPercent: week, windowDurationMins: 10080, resetsAt: inHours(150) },
    secondary: null,
    allowed: true,
  });

  it('asks while both windows have room', () => {
    expect(researchWait(limits(21, 8))).toBeNull();
    expect(researchWait(limits(99, 80))).toBeNull();
  });

  it('waits out a spent five hours', () => {
    expect(researchWait(limits(100, 8))).toEqual({
      why: 'the 5h is spent',
      until: inHours(4) * 1000,
    });
    expect(researchWait({ ...limits(60, 8), allowed: false })?.until).toBe(inHours(4) * 1000);
  });

  it('keeps none of the week back', () => {
    expect(researchWait(limits(10, 99))).toBeNull();
  });

  it('waits out a spent week', () => {
    expect(researchWait(limits(10, 100, 23))?.until).toBe(inHours(23) * 1000);
    expect(researchWait(limits(100, 100, 23))?.until).toBe(inHours(23) * 1000);
  });

  it('reads a plan whose only window is the week', () => {
    expect(researchWait(weekOnly(64))).toBeNull();
    expect(researchWait(weekOnly(100))).toEqual({
      why: 'the week is spent',
      until: inHours(150) * 1000,
    });
    expect(limitsLine(weekOnly(64))).toBe('week 64%');
    expect(limitsLine(limits(41, 11))).toBe('5h 41% · week 11%');
  });

  it('leaves the boards their share of the longest window', () => {
    expect(keptForBoards(0)).toBe(0);
    expect(keptForBoards(200)).toBe(29);
    expect(researchWait(weekOnly(70), 29)).toBeNull();
    expect(researchWait(weekOnly(71), 29)?.until).toBe(inHours(150) * 1000);
    expect(researchWait(limits(10, 75), 29)?.why).toContain('kept for the boards');
    // The boards themselves ask to the end.
    expect(researchWait(weekOnly(99))).toBeNull();
  });

  it('asks when the plan reports nothing', () => {
    expect(researchWait({ primary: null, secondary: null, allowed: null })).toBeNull();
  });
});
