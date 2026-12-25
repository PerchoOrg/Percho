import type { FilmScript } from '@/lib/cities/film-draft';
import { describe, expect, it } from 'vitest';
import { readScript, retellingRun, scriptOntoRow, storeScript } from './city-draft';
import { CITY_TOUR, COMMUNITY_TOUR } from './scope';
import type { RunRow, TourDb } from './shared';

type Row = Record<string, unknown>;

/**
 * Tables in memory, for the few filters these reads and writes use. `->>`
 * reaches one key into a JSON column, as PostgREST does.
 */
function db(tables: Record<string, Row[]>) {
  let made = 0;
  const at = (row: Row, column: string): unknown => {
    const [col, key] = column.split('->>');
    return key ? (row[col as string] as Row | undefined)?.[key] : row[column];
  };
  const from = (table: string) => {
    if (!tables[table]) tables[table] = [];
    const rows = tables[table] as Row[];
    const filters: Array<(r: Row) => boolean> = [];
    let op: 'select' | 'update' | 'insert' = 'select';
    let payload: Row = {};
    let sort: { column: string; ascending: boolean } | null = null;
    let cap: number | null = null;
    const run = (): Row[] => {
      if (op === 'insert') {
        made += 1;
        const row = { id: `made-${made}`, created_at: `2027-01-0${made}T00:00:00Z`, ...payload };
        rows.push(row);
        return [row];
      }
      let kept = rows.filter((r) => filters.every((f) => f(r)));
      if (op === 'update') {
        for (const r of kept) Object.assign(r, payload);
        return kept;
      }
      if (sort) {
        const { column, ascending } = sort;
        kept = [...kept].sort(
          (a, b) =>
            String(at(a, column)).localeCompare(String(at(b, column))) * (ascending ? 1 : -1),
        );
      }
      return cap === null ? kept : kept.slice(0, cap);
    };
    const q = {
      select: () => q,
      eq: (column: string, value: unknown) => {
        filters.push((r) => at(r, column) === value);
        return q;
      },
      in: (column: string, values: unknown[]) => {
        filters.push((r) => values.includes(at(r, column)));
        return q;
      },
      order: (column: string, opts: { ascending: boolean }) => {
        sort = { column, ascending: opts.ascending };
        return q;
      },
      limit: (n: number) => {
        cap = n;
        return q;
      },
      update: (next: Row) => {
        op = 'update';
        payload = next;
        return q;
      },
      insert: (next: Row) => {
        op = 'insert';
        payload = next;
        return q;
      },
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      single: async () => ({ data: run()[0] ?? null, error: null }),
      // biome-ignore lint/suspicious/noThenProperty: a query is awaited, as supabase-js's is
      then: (resolve: (v: { data: Row[]; error: null }) => unknown) =>
        resolve({ data: run(), error: null }),
    };
    return q;
  };
  return { sb: { from } as unknown as TourDb, tables };
}

const line = (say: string, ...photos: string[]) => ({
  say,
  shots: photos.map((photo) => ({ photo })),
});
const film = (first: string): FilmScript => ({
  lines: [
    line(first, 'aaaaaaaa'),
    line('Its schools sit on one road.', 'bbbbbbbb'),
    line('Homes climb the ridge.', 'cccccccc'),
    line('The square fills on Fridays.', 'dddddddd'),
  ],
});
const fundamentals = (summary: string) => ({
  tagline: 'A river town.',
  summary,
  locationNote: 'North of Atlanta',
  rankings: [],
  stats: [],
  compare: { against: 'Georgia', rows: [], source: { name: 'U.S. Census Bureau' } },
  history: [],
  growth: { series: [], takeaway: '', source: { name: 'U.S. Census Bureau' } },
  education: { schools: [], measure: 'Graduate in 4 years', rows: [], note: '' },
  gettingAround: [],
  planning: [],
  sources: [],
});

const CITY = 'city-1';
const row = (firstLine: string, summary = 'As the page says.') => ({
  id: CITY,
  name: 'Milltown',
  description: summary,
  profile: { ...fundamentals(summary), film: film(firstLine) },
});
const runOf = (id: string, stepResults: Row, createdAt = '2026-12-20T00:00:00Z') => ({
  id,
  city_id: CITY,
  status: 'tagging',
  created_at: createdAt,
  step_results: stepResults,
});
const asRun = (r: { id: string; step_results: Row }): RunRow => ({
  id: r.id,
  entity_id: CITY,
  scope: CITY_TOUR,
  status: 'tagging',
  step_results: r.step_results as RunRow['step_results'],
});
const firstLine = (profile: unknown) => (profile as { film: FilmScript }).film.lines[0]?.say;

describe('where a city film’s script is read', () => {
  it('is the run’s draft, not the row a film on show was cut from', async () => {
    const run = runOf('run-1', { script: { lines: 4, film: film('Told again.') } });
    const { sb } = db({ cities: [row('On show.')], city_tour_runs: [run] });
    expect(await readScript(sb, asRun(run))).toMatchObject({ from: 'draft', name: 'Milltown' });
    expect((await readScript(sb, asRun(run)))?.film.lines[0]?.say).toBe('Told again.');
  });

  it('is the row for a run from before drafts were kept, as it always was', async () => {
    const run = runOf('run-1', { script: { lines: 4, said: [] } });
    const { sb } = db({ cities: [row('Only ever in the row.')], city_tour_runs: [run] });
    const script = await readScript(sb, asRun(run));
    expect(script?.from).toBe('row');
    expect(script?.film.lines[0]?.say).toBe('Only ever in the row.');
  });

  it('is the run as it stands, not the copy the caller took before a send-back’s swap', async () => {
    const run = runOf('run-1', { script: { film: film('Before the swap.') } });
    const { sb } = db({ cities: [row('On show.')], city_tour_runs: [run] });
    const stale = asRun(run);
    await storeScript(sb, stale, 'draft', film('After the swap.'));
    expect((await readScript(sb, stale))?.film.lines[0]?.say).toBe('After the swap.');
  });

  it('is nothing for a place with neither', async () => {
    const run = runOf('run-1', {});
    const { sb } = db({
      cities: [{ id: CITY, name: 'Milltown', profile: null }],
      city_tour_runs: [run],
    });
    expect(await readScript(sb, asRun(run))).toBeNull();
  });
});

describe('where a change to the script is written', () => {
  it('is the run for a draft: the row a film is on show from is not touched', async () => {
    const run = runOf('run-1', {
      photos: { shots: [] },
      script: { lines: 4, ran_at: '2026-12-25T10:00:00Z', film: film('First draft.') },
    });
    const { sb, tables } = db({ cities: [row('On show.')], city_tour_runs: [run] });
    await storeScript(sb, asRun(run), 'draft', film('Swapped.'));
    const stored = (tables.city_tour_runs?.[0]?.step_results as Row).script as Row;
    expect((stored.film as FilmScript).lines[0]?.say).toBe('Swapped.');
    // What the step said beside the film, and the run's other steps, are kept.
    expect(stored).toMatchObject({ lines: 4, ran_at: '2026-12-25T10:00:00Z' });
    expect(tables.city_tour_runs?.[0]?.step_results).toHaveProperty('photos');
    expect(firstLine(tables.cities?.[0]?.profile)).toBe('On show.');
  });

  it('is the row for a run that has no draft, with the page’s parts kept', async () => {
    const run = runOf('run-1', { script: { lines: 4 } });
    const { sb, tables } = db({ cities: [row('In the row.')], city_tour_runs: [run] });
    await storeScript(sb, asRun(run), 'row', film('Mended in the row.'));
    expect(firstLine(tables.cities?.[0]?.profile)).toBe('Mended in the row.');
    expect((tables.cities?.[0]?.profile as Row).summary).toBe('As the page says.');
    expect(tables.city_tour_runs?.[0]?.step_results).toEqual({ script: { lines: 4 } });
  });
});

describe('the row when a cut is asked for', () => {
  it('takes the draft’s film, keeps its own page, and the run notes when', async () => {
    const run = runOf('run-2', {
      carried_from: 'run-1',
      profile: { fundamentals: fundamentals('An older run’s.'), carried_from: 'run-1' },
      script: { film: film('Passed on the board.') },
    });
    const { sb, tables } = db({ cities: [row('On show.')], city_tour_runs: [run] });
    expect(await scriptOntoRow(sb, asRun(run))).toEqual({ written: true, fundamentals: 'row' });
    expect(firstLine(tables.cities?.[0]?.profile)).toBe('Passed on the board.');
    expect((tables.cities?.[0]?.profile as Row).summary).toBe('As the page says.');
    expect(tables.cities?.[0]?.description).toBe('As the page says.');
    const script = (tables.city_tour_runs?.[0]?.step_results as Row).script as Row;
    expect(typeof script.adopted_at).toBe('string');
  });

  it('gives a city’s first film its page too', async () => {
    const run = runOf('run-1', {
      profile: { fundamentals: fundamentals('Its first page.'), ran_at: '2026-12-25T10:00:00Z' },
      script: { film: film('Its first film.') },
    });
    const { sb, tables } = db({
      cities: [{ id: CITY, name: 'Milltown', profile: null, description: null }],
      city_tour_runs: [run],
    });
    expect(await scriptOntoRow(sb, asRun(run))).toEqual({ written: true, fundamentals: 'run' });
    expect((tables.cities?.[0]?.profile as Row).summary).toBe('Its first page.');
    expect(tables.cities?.[0]?.description).toBe('Its first page.');
  });

  it('leaves the row alone for a run from before drafts: a board in flight renders as it would have', async () => {
    const run = runOf('run-1', { script: { lines: 4 }, photos: { shots: [{ photo_id: 'a' }] } });
    const { sb, tables } = db({
      cities: [row('Written by the old script step.')],
      city_tour_runs: [run],
    });
    expect(await scriptOntoRow(sb, asRun(run))).toEqual({ written: false });
    expect(firstLine(tables.cities?.[0]?.profile)).toBe('Written by the old script step.');
    expect(tables.city_tour_runs?.[0]?.step_results).toEqual(run.step_results);
  });

  it('is nothing to a community’s film', async () => {
    const { sb } = db({});
    const run = { ...asRun(runOf('run-1', {})), scope: COMMUNITY_TOUR };
    expect(await scriptOntoRow(sb, run)).toEqual({ written: false });
  });
});

describe('the run a re-telling works on', () => {
  const cutOf = (runId: string, status = 'ready', updatedAt = '2026-12-21T00:00:00Z') => ({
    id: `cut-${runId}-${status}`,
    city_id: CITY,
    run_id: runId,
    status,
    updated_at: updatedAt,
  });
  const told = {
    agent_research: { ok: true },
    profile: { fundamentals: fundamentals('First run’s.'), ran_at: '2026-12-11T00:00:00Z' },
    photos: { plan: { city_film: {} }, shots: [{ photo_id: 'a' }] },
    script: { lines: 4, film: film('The film on show.') },
    generate: { clips: 4 },
    assemble: { approved: true },
  };

  it('is its own run while nothing has been cut from it', async () => {
    const { sb, tables } = db({
      cities: [row('x')],
      city_tour_runs: [runOf('run-1', told)],
      city_tour_assemblies: [cutOf('run-1', 'failed')],
    });
    expect(await retellingRun(sb, CITY_TOUR, CITY, 'run-1')).toEqual({
      runId: 'run-1',
      carriedFrom: null,
    });
    expect(tables.city_tour_runs).toHaveLength(1);
  });

  it('is a new run that carries the first once a film has been cut from it, the first left as it was', async () => {
    const first = runOf('run-1', told);
    const before = JSON.stringify(first);
    const { sb, tables } = db({
      cities: [row('x')],
      city_tour_runs: [first],
      city_tour_assemblies: [cutOf('run-1')],
    });
    const got = await retellingRun(sb, CITY_TOUR, CITY, 'run-1');
    expect(got.carriedFrom).toBe('run-1');
    expect(got.runId).not.toBe('run-1');
    expect(JSON.stringify(tables.city_tour_runs?.[0])).toBe(before);
    const carried = tables.city_tour_runs?.[1] as Row;
    expect(carried).toMatchObject({ city_id: CITY, status: 'tagging' });
    const steps = carried.step_results as Row;
    expect(steps.carried_from).toBe('run-1');
    expect(steps).not.toHaveProperty('assemble');
    expect(steps).not.toHaveProperty('generate');
    expect((steps.script as Row).film).toEqual(film('The film on show.'));
    expect(steps.photos).toEqual(told.photos);
  });

  it('is the same new run when asked again, and another once that one is cut too', async () => {
    const { sb, tables } = db({
      cities: [row('x')],
      city_tour_runs: [runOf('run-1', told)],
      city_tour_assemblies: [cutOf('run-1')],
    });
    const once = await retellingRun(sb, CITY_TOUR, CITY, 'run-1');
    const twice = await retellingRun(sb, CITY_TOUR, CITY, 'run-1');
    expect(twice).toEqual(once);
    expect(tables.city_tour_runs).toHaveLength(2);
    // The re-telling itself is never cut twice over either.
    expect(await retellingRun(sb, CITY_TOUR, CITY, once.runId)).toEqual({
      runId: once.runId,
      carriedFrom: null,
    });
    tables.city_tour_assemblies?.push(cutOf(once.runId, 'pending'));
    const next = await retellingRun(sb, CITY_TOUR, CITY, once.runId);
    expect(next.carriedFrom).toBe(once.runId);
    expect(tables.city_tour_runs).toHaveLength(3);
  });

  it('takes the script from the row for a film cut before drafts were kept', async () => {
    const { sb, tables } = db({
      cities: [row('Told again in the row, on a board.')],
      city_tour_runs: [runOf('run-1', { ...told, script: { lines: 4, said: [] } })],
      city_tour_assemblies: [cutOf('run-1')],
    });
    const got = await retellingRun(sb, CITY_TOUR, CITY, 'run-1');
    const made = tables.city_tour_runs?.find((r) => r.id === got.runId);
    const script = await readScript(sb, asRun(made as { id: string; step_results: Row }));
    expect(script).toMatchObject({ from: 'draft' });
    expect(script?.film.lines[0]?.say).toBe('Told again in the row, on a board.');
  });

  it('leaves a community’s run to itself', async () => {
    const { sb } = db({});
    expect(await retellingRun(sb, COMMUNITY_TOUR, 'c', 'run-9')).toEqual({
      runId: 'run-9',
      carriedFrom: null,
    });
  });
});
