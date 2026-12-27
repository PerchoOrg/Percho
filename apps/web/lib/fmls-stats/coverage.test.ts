import { describe, expect, it } from 'vitest';
import { type CoverageTarget, coverageLines, coverageOf, percent } from './coverage';
import { coverageRows, readPlaceStates } from './coverage-read';

const t = (
  overallRank: number | null,
  share: number,
  state: CoverageTarget['state'],
): CoverageTarget => ({ overallRank, share, state });

describe('coverageOf', () => {
  it('sums the shares by where each target stands', () => {
    const c = coverageOf([
      t(1, 0.1, 'show'),
      t(2, 0.06, 'board'),
      t(3, 0.05, 'researched'),
      t(4, 0.04, 'begun'),
      t(5, 0.03, 'none'),
      t(6, 0.02, 'show'),
    ]);
    expect(c.listed.n).toBe(6);
    expect(c.listed.share).toBeCloseTo(0.3);
    expect(c.show).toEqual({ n: 2, share: expect.closeTo(0.12) });
    expect(c.board).toEqual({ n: 1, share: 0.06 });
    expect(c.begun).toEqual({ n: 1, share: 0.04 });
    expect(c.researched).toEqual({ n: 1, share: 0.05 });
    expect(c.notStarted).toEqual({ n: 1, share: 0.03 });
  });

  it('says how many more films, by rank, reach each next five points', () => {
    const c = coverageOf([
      t(1, 0.12, 'show'),
      t(2, 0.02, 'none'),
      t(3, 0.02, 'researched'),
      t(4, 0.05, 'board'),
      t(5, 0.01, 'none'),
      // Out of order in the read: the ladder goes by rank, not by position.
      t(7, 0.04, 'none'),
      t(6, 0.03, 'none'),
    ]);
    // 12% on show → 15% after ranks 2 and 3 (16%), 20% after rank 4 (21%),
    // 25% after ranks 5 and 6 (25%), and the whole list is 29%.
    expect(c.ladder).toEqual([
      { to: 0.15, more: 2 },
      { to: 0.2, more: 3 },
      { to: 0.25, more: 5 },
      { to: expect.closeTo(0.29), more: 6 },
    ]);
  });

  it('one big target can pass two marks at once', () => {
    const c = coverageOf([t(1, 0.01, 'show'), t(2, 0.11, 'none')]);
    expect(c.ladder).toEqual([
      { to: 0.05, more: 1 },
      { to: 0.1, more: 1 },
      { to: expect.closeTo(0.12), more: 1 },
    ]);
    // A list that ends on a mark says so once.
    expect(coverageOf([t(1, 0.05, 'none')]).ladder).toEqual([{ to: 0.05, more: 1 }]);
  });

  it('counts a target the list let go for the film it has, and waits for it no longer', () => {
    const c = coverageOf([
      t(1, 0.1, 'none'),
      t(null, 0.02, 'show'),
      t(null, 0.03, 'researched'),
      t(null, 0.04, 'none'),
    ]);
    expect(c.listed).toEqual({ n: 1, share: 0.1 });
    expect(c.show).toEqual({ n: 1, share: 0.02 });
    expect(c.researched).toEqual({ n: 0, share: 0 });
    expect(c.notStarted).toEqual({ n: 1, share: 0.1 });
    expect(c.ladder).toEqual([
      { to: 0.05, more: 1 },
      { to: 0.1, more: 1 },
      { to: expect.closeTo(0.12), more: 1 },
    ]);
  });

  it('has no ladder when everything listed is on show', () => {
    expect(coverageOf([t(1, 0.2, 'show')]).ladder).toEqual([]);
    expect(coverageOf([]).ladder).toEqual([]);
  });
});

describe('coverageLines', () => {
  it('prints a kind’s coverage, a line for each place it can stand', () => {
    const c = coverageOf([t(1, 0.857, 'show'), t(2, 0.05, 'none')]);
    expect(coverageLines('city', c)).toEqual([
      'cities: 2 on the list hold 90.7% of what FMLS sells in a year',
      '  on show          1   85.7%',
      '  on a board       0    0.0%',
      '  begun            0    0.0%',
      '  researched       0    0.0%',
      '  not started      1    5.0%',
      '  on show reaches 90.0% with 1 more, 90.7% with 1 more',
    ]);
    expect(coverageLines('community', c)[4]).toBe('  researched       0    0.0%');
    expect(percent(0.2189)).toBe('21.9%');
  });
});

describe('readPlaceStates', () => {
  /** A database whose tables hold these rows, whatever is asked of them. */
  const db = (tables: Record<string, unknown[]>) => {
    const from = (table: string) => {
      const query: Record<string, unknown> = {
        range: (a: number, b: number) =>
          Promise.resolve({ data: (tables[table] ?? []).slice(a, b + 1), error: null }),
      };
      for (const m of ['select', 'order', 'eq', 'is', 'neq', 'in']) query[m] = () => query;
      return query;
    };
    return { from } as unknown as Parameters<typeof readPlaceStates>[0];
  };

  it('has a city researched until a later step begins its film, as a community is', async () => {
    const { city } = await readPlaceStates(
      db({
        cities: ['Jasper', 'Rome', 'Macon', 'Athens'].map((name) => ({ id: name, name })),
        city_tour_runs: [
          { city_id: 'Jasper', status: 'researching', ok: true },
          { city_id: 'Rome', status: 'researching', ok: null },
          { city_id: 'Macon', status: 'tagging', ok: true },
          { city_id: 'Athens', status: 'assembled', ok: true },
        ],
        city_tour_assemblies: [{ city_id: 'Athens' }],
      }),
    );
    expect([...city].map(([name, c]) => [name, c.state])).toEqual([
      ['jasper', 'researched'],
      ['rome', 'none'],
      ['macon', 'begun'],
      ['athens', 'show'],
    ]);
  });
});

describe('coverageRows', () => {
  const states = {
    community: new Map([
      ['row-a', 'show' as const],
      ['row-b', 'researched' as const],
    ]),
    city: new Map([
      ['mcdonough', { state: 'show' as const, row: true }],
      ['rome', { state: 'none' as const, row: true }],
    ]),
  };
  const target = (over: Record<string, unknown>) => ({
    kind: 'community',
    name: 'Windward',
    city: 'Alpharetta',
    share: 0.01,
    overall_rank: 1,
    row_id: null,
    ...over,
  });

  it('joins a community by its settled row and a city by its name, whatever its capitals', () => {
    const rows = coverageRows(
      [
        target({ overall_rank: 2, row_id: 'row-b' }),
        target({ row_id: 'row-a' }),
        target({ overall_rank: 3 }),
        target({ kind: 'city', name: 'Mcdonough', city: 'Mcdonough', overall_rank: 2 }),
        target({ kind: 'city', name: 'Rome', city: 'Rome', overall_rank: 1 }),
        target({ kind: 'city', name: 'Jasper', city: 'Jasper', overall_rank: null, share: null }),
      ],
      states,
    );
    expect(rows.map((r) => [r.kind, r.overallRank, r.state, r.row])).toEqual([
      ['city', 1, 'none', true],
      ['city', 2, 'show', true],
      ['city', null, 'none', false],
      ['community', 1, 'show', true],
      ['community', 2, 'researched', true],
      ['community', 3, 'none', false],
    ]);
    expect(rows[2]?.share).toBe(0);
  });
});
