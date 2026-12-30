import { OFF_AIR_AT } from '@/lib/poi/tour-steps/assemble';
import { describe, expect, it } from 'vitest';
import { newestOffAirCut, planIsTheBoards } from './boards';
import { boardTourArgs, boardsToStart, failedStep, whyStopped } from './mac';

describe('failedStep', () => {
  it('finds a failure printed behind the progress notes (Hoschton, 2026-12-21)', () => {
    const line = `assemble … \r  cutting the film…      \r  cutting the film…      FAILED — ChunkedEncodingError: ('Connection broken')  (101s)`;
    expect(failedStep(['plan … 20 shots, 0 approved, 0 unapproved', line])).toBe(
      "assemble … FAILED — ChunkedEncodingError: ('Connection broken')  (101s)",
    );
  });

  it('finds a failure printed right after the step', () => {
    expect(failedStep(['name … FAILED too short'])).toBe('name … FAILED too short');
  });

  it('passes a step that finished behind its notes', () => {
    expect(
      failedStep([
        'generate … \r  rendering 4 clip(s)…      4 clips queued, 0 requeued',
        'assemble … \r  cutting the film…      20 of 20 shots in the film',
      ]),
    ).toBeUndefined();
  });
});

type Row = Record<string, string | null>;

/** A `from(…).select(…)` chain over rows, for the filters `newestOffAirCut` uses. */
function db(rows: Row[]) {
  const chain = (kept: Row[]): object =>
    Object.assign(Promise.resolve({ data: kept }), {
      select: () => chain(kept),
      eq: (k: string, v: string) => chain(kept.filter((r) => r[k] === v)),
      is: (k: string, v: null) => chain(kept.filter((r) => (r[k] ?? null) === v)),
      gte: (k: string, v: string) => chain(kept.filter((r) => (r[k] ?? '') >= v)),
      order: () =>
        chain([...kept].sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''))),
      limit: (n: number) => chain(kept.slice(0, n)),
    });
  return { from: () => chain(rows) } as unknown as Parameters<typeof newestOffAirCut>[0];
}

describe('boardsToStart (phase1497)', () => {
  const films = (n: number) => Array.from({ length: n }, (_, id) => ({ id, target: 'render' }));

  it('puts a board sent back right while the films have all their places taken', () => {
    const back = { id: 99, target: 'replan' };
    expect(boardsToStart([back, ...films(3)], films(8))).toEqual([back]);
  });

  it('cuts eight films at once and no more, whatever boards are being put right', () => {
    const busy = [...films(6), { target: 'replan' }, { target: 'retell' }];
    expect(boardsToStart(films(5), busy)).toHaveLength(2);
    expect(boardsToStart(films(12), [])).toHaveLength(8);
  });

  it('puts six boards right at once', () => {
    const back = Array.from({ length: 9 }, (_, id) => ({ id, target: 'retell' }));
    expect(boardsToStart(back, films(8)).map((c) => c.id)).toEqual([0, 1, 2, 3, 4, 5]);
  });
});

describe('newestOffAirCut', () => {
  const city = 'hoschton';
  const run = 'run-4ffe1b8d';
  // The run's 12-12 cut, replaced that day; this morning's render failed.
  const rows = [
    {
      id: 'v2',
      city_id: city,
      run_id: run,
      status: 'ready',
      created_at: OFF_AIR_AT,
      updated_at: '2026-12-12T21:25:22Z',
    },
    {
      id: 'failed',
      city_id: city,
      run_id: run,
      status: 'failed',
      created_at: OFF_AIR_AT,
      updated_at: '2026-12-21T07:38:30Z',
    },
  ];

  it('takes no cut of the run that this render did not make', async () => {
    expect(await newestOffAirCut(db(rows), 'city', city, run, '2026-12-21T07:35:01Z')).toBeNull();
  });

  it('takes the cut this render made', async () => {
    const made = {
      id: 'v4',
      city_id: city,
      run_id: run,
      status: 'ready',
      created_at: OFF_AIR_AT,
      updated_at: '2026-12-21T07:39:00Z',
    };
    expect(
      (await newestOffAirCut(db([...rows, made]), 'city', city, run, '2026-12-21T07:35:01Z'))?.id,
    ).toBe('v4');
  });
});

describe('what the Mac runs for a board (phase1308)', () => {
  const of = { slug: 'marietta-ga', runId: 'run-1', boardId: 'board-1' };
  const steps = (args: string[]) => args[args.indexOf('--steps') + 1]?.split(',') ?? [];

  it('cuts a passed film from the plan its run holds: no kind of film plans again', () => {
    expect(steps(boardTourArgs('render', { ...of, city: true }))).toEqual([
      'generate',
      'assemble',
      'page',
    ]);
    // A person put its photos in order: told again, they are never put together by kind.
    expect(boardTourArgs('retell', { ...of, city: false }).join(' ')).toMatch(/--steps retell$/);
    expect(steps(boardTourArgs('render', { ...of, city: false }))).toEqual([
      'generate',
      'facts',
      'explore',
      'assemble',
    ]);
  });

  it('plans a send-back on the run it is given, keeping the board’s other shots', () => {
    expect(boardTourArgs('replan', { ...of, city: true, runId: 'run-2' })).toEqual([
      'tour',
      'marietta-ga',
      '--run',
      'run-2',
      '--steps',
      'plan',
      '--keep-board',
      'board-1',
    ]);
  });
});

describe('planIsTheBoards (phase1308)', () => {
  /** The one read it makes: the plan of the board's run. */
  const withPlan = (photoIds: string[]) =>
    ({
      from: () => ({
        select: () => ({
          in: async () => ({
            data: [{ id: 'run-1', photos: { shots: photoIds.map((photo_id) => ({ photo_id })) } }],
            error: null,
          }),
        }),
      }),
    }) as unknown as Parameters<typeof planIsTheBoards>[0];
  const board = { kind: 'city', run_id: 'run-1', photo_ids: ['a', 'b', 'c'] };

  it('holds while the run’s shots are the ones the reviewer passed', async () => {
    expect(await planIsTheBoards(withPlan(['a', 'b', 'c']), board)).toBe(true);
  });

  it('fails once the run has been planned again: another photo, another order, a shot fewer', async () => {
    expect(await planIsTheBoards(withPlan(['a', 'x', 'c']), board)).toBe(false);
    expect(await planIsTheBoards(withPlan(['b', 'a', 'c']), board)).toBe(false);
    expect(await planIsTheBoards(withPlan(['a', 'b']), board)).toBe(false);
  });
});

describe('whyStopped', () => {
  it("says what Kennesaw's page lacks, not the warning printed last", () => {
    const why =
      'kennesaw-ga: page after the film NOT whole — highlights without a sentence: Publix';
    expect(
      whyStopped([
        'kennesaw-ga: on show — 12a94cd6',
        'kennesaw-ga: notes … 0 place(s) without one, 0 written',
        why,
        '[around] communities near the places not read Invariant: incrementalCache missing',
      ]),
    ).toBe(why);
  });

  it('puts a stopped step and what it printed after on one line', () => {
    expect(whyStopped(['script … ', '"error": {', '"message": "credit is gone"'])).toBe(
      'script … "error": { "message": "credit is gone"',
    );
  });

  it('falls to the last error, then to the last line', () => {
    expect(whyStopped(['Error: no film', 'at main'])).toBe('Error: no film');
    expect(whyStopped(['one', 'two'])).toBe('two');
    expect(whyStopped([])).toBeUndefined();
  });
});
