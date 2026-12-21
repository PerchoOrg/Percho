import { OFF_AIR_AT } from '@/lib/poi/tour-steps/assemble';
import { describe, expect, it } from 'vitest';
import { newestOffAirCut } from './boards';
import { failedStep } from './mac';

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
