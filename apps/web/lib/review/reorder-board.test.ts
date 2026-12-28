/** A board answered in the order its reviewer put its photos in (phase1392), and a film on show sent back changed (phase1404). */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  changeShown,
  cutBack,
  type passBoard,
  reorderBoard,
  retryBoard,
  tellAgain,
} from './boards';
import { type Order, orderOf, putFirst } from './order';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;

const NEW = {
  state: 'review',
  held_by: null,
  held_at: null,
  error: null,
  created_at: '2026-12-28',
};

/** The PostgREST calls these functions make, over rows in memory. */
function db(tables: Tables) {
  const from = (table: string) => {
    let kept = tables[table] ?? [];
    let change: Row | null = null;
    const run = () => {
      if (change) for (const r of kept) Object.assign(r, change);
      return { data: kept.map((r) => ({ ...r })), error: null };
    };
    const one = () => Promise.resolve({ ...run(), data: run().data[0] ?? null });
    const chain = {
      select: (what = '') => {
        if (what.includes('photos:step_results->photos'))
          kept = kept.map((r) => ({ ...r, photos: (r.step_results as Row).photos }));
        return chain;
      },
      order: () => chain,
      limit: () => chain,
      eq: (k: string, v: unknown) => {
        const [column = '', key] = k.split('->>');
        kept = kept.filter((r) => (key ? (r[column] as Row)[key] : r[column]) === v);
        return chain;
      },
      neq: (k: string, v: unknown) => {
        kept = kept.filter((r) => r[k] !== v);
        return chain;
      },
      is: (k: string, v: unknown) => {
        kept = kept.filter((r) => (r[k] ?? null) === v);
        return chain;
      },
      or: () => chain,
      overlaps: (k: string, v: unknown[]) => {
        kept = kept.filter((r) => (r[k] as unknown[]).some((x) => v.includes(x)));
        return chain;
      },
      in: (k: string, v: unknown[]) => {
        kept = kept.filter((r) => v.includes(r[k]));
        return chain;
      },
      update: (v: Row) => {
        change = v;
        return chain;
      },
      insert: (v: Row | Row[]) => {
        kept = [v].flat();
        // What the table fills in by itself.
        if (table === 'film_boards') for (const r of kept) Object.assign(r, { id: 'b2', ...NEW });
        if (table === 'city_tour_runs') for (const r of kept) Object.assign(r, { id: 'r2' });
        tables[table] = [...(tables[table] ?? []), ...kept];
        return chain;
      },
      upsert: (v: Row[]) => {
        tables[table] = [...(tables[table] ?? []), ...v];
        return Promise.resolve({ error: null });
      },
      maybeSingle: one,
      single: one,
      // biome-ignore lint/suspicious/noThenProperty: a PostgREST query is awaited as it stands
      then: (done: (r: ReturnType<typeof run>) => unknown) => Promise.resolve(run()).then(done),
    };
    return chain;
  };
  return { from } as unknown as Parameters<typeof passBoard>[0];
}

const ids = ['gate', 'homes', 'school', 'park'];
let t: Tables;
const photos = () =>
  ((t.community_tour_runs?.[0]?.step_results as Row).photos ?? {}) as {
    shots: Array<{ photo_id: string }>;
    narration: { voice: string; segments: Array<{ text: string; startClip: number }> };
    story: { key: string; retold: { regroup: boolean } };
    bgm: string;
  };
const boardRow = () => t.film_boards?.[0] as Row;
const order: Order = orderOf({
  shots: ids.map((photoId) => ({ photoId })),
  groups: [
    { say: 'One.', from: 1, to: 2 },
    { say: 'Two.', from: 3, to: 4 },
  ],
});

beforeEach(() => {
  t = {
    film_boards: [
      {
        id: 'b1',
        kind: 'community',
        community_id: 'c1',
        run_id: 'r1',
        state: 'review',
        photo_ids: [...ids],
        held_by: null,
        held_at: null,
        error: null,
      },
    ],
    community_tour_runs: [
      {
        id: 'r1',
        community_id: 'c1',
        status: 'review',
        step_results: {
          research: { kept: true },
          photos: {
            bgm: 'track',
            shots: ids.map((photo_id, i) => ({ photo_id, duration_s: 4, stop: i < 2 ? 1 : 2 })),
            narration: {
              voice: 'v',
              segments: [
                { index: 0, text: 'One.', startClip: 0, endClip: 1 },
                { index: 1, text: 'Two.', startClip: 2, endClip: 3 },
              ],
            },
            story: { key: 'guide', retold: { regroup: true } },
          },
        },
      },
    ],
    poi_photos: ids.map((id) => ({ id, status: 'approved' })),
  };
});

describe('a board’s photos put in another order', () => {
  it('are in it on the run and on the board, the lines and all else as they were', async () => {
    await reorderBoard(db(t), 'b1', 'me', putFirst(order, 'park'));
    const now = ['park', 'gate', 'homes', 'school'];
    expect(boardRow().photo_ids).toEqual(now);
    expect(photos().shots.map((s) => s.photo_id)).toEqual(now);
    expect(photos().narration.segments.map((s) => [s.text, s.startClip])).toEqual([
      ['One.', 0],
      ['Two.', 3],
    ]);
    expect(photos()).toMatchObject({ bgm: 'track', narration: { voice: 'v' } });
    expect((t.community_tour_runs?.[0]?.step_results as Row).research).toEqual({ kept: true });
  });

  it('are not put together by kind again when the film is told again', async () => {
    await reorderBoard(db(t), 'b1', 'me', putFirst(order, 'park'));
    expect(photos().story).toEqual({ key: 'guide', retold: { regroup: false } });
  });

  it('may be sent twice: the second time changes nothing', async () => {
    const wanted = putFirst(order, 'school');
    await reorderBoard(db(t), 'b1', 'me', wanted);
    const once = JSON.stringify(photos().shots);
    await reorderBoard(db(t), 'b1', 'me', wanted);
    expect(JSON.stringify(photos().shots)).toBe(once);
  });

  it('are left alone when the film was planned again since the page was opened', async () => {
    photos().shots.reverse();
    await expect(reorderBoard(db(t), 'b1', 'me', putFirst(order, 'park'))).rejects.toThrow(
      /reload/,
    );
    expect(boardRow().photo_ids).toEqual(ids);
  });

  it('are not another reviewer’s to move, nor a passed board’s', async () => {
    const moved = putFirst(order, 'park');
    Object.assign(boardRow(), { held_by: 'other', held_at: new Date().toISOString() });
    await expect(reorderBoard(db(t), 'b1', 'me', moved)).rejects.toThrow(/someone else/);
    Object.assign(boardRow(), { held_by: null, state: 'rendering' });
    await expect(reorderBoard(db(t), 'b1', 'me', moved)).rejects.toThrow(/not waiting/);
  });
});

describe('new lines for the order', () => {
  it('are asked of the Mac, and asked again when that failed', async () => {
    await tellAgain(db(t), 'b1', 'me', 'user');
    expect(boardRow().state).toBe('fixing');
    expect(t.host_commands?.map((c) => c.target)).toEqual(['retell']);
    boardRow().error = 'retell … FAILED';
    await retryBoard(db(t), 'b1', 'user');
    expect(t.host_commands?.map((c) => c.target)).toEqual(['retell', 'retell']);
  });
});

describe('a film on show changed and sent back to be reviewed', () => {
  const newBoard = () => t.film_boards?.[1] as Row;
  const asked = () => (t.host_commands ?? []).map((c) => [c.target, c.args]);
  beforeEach(() => {
    Object.assign(boardRow(), { state: 'show', version: 3, assembly_id: 'a1' });
    t.agents = [{ id: 'me', name: 'Roy Xue' }];
    t.tour_assemblies = [
      { id: 'a1', run_id: 'r1', status: 'ready', created_at: '2026-12-27', bgm: { path: 'old' } },
    ];
    Object.assign(photos(), { bgm: { path: 'old' } });
  });

  it('waits in To review in the order it was put in, nothing asked of the Mac', async () => {
    await changeShown(db(t), 'b1', 'me', 'user', { order: putFirst(order, 'park') });
    expect(boardRow().state).toBe('closed');
    expect(newBoard()).toMatchObject({
      state: 'review',
      version: 4,
      run_id: 'r1',
      photo_ids: ['park', 'gate', 'homes', 'school'],
      note: 'Roy changed the order of its photos on the film on show.',
    });
    expect(photos().shots.map((s) => s.photo_id)).toEqual(newBoard().photo_ids);
    expect(asked()).toEqual([]);
  });

  it('has its marked photos replaced first, found by where they stand in the new order', async () => {
    await changeShown(db(t), 'b1', 'me', 'user', {
      order: putFirst(order, 'park'),
      marks: [{ position: 1, reason: 'Blurry' }],
    });
    expect(newBoard().state).toBe('fixing');
    expect(asked()).toEqual([['replan', { boardId: 'b2' }]]);
    expect(t.film_board_marks).toMatchObject([
      { board_id: 'b2', photo_id: 'park', reason: 'Blurry', marked_by: 'me' },
    ]);
    expect(t.poi_photos?.find((p) => p.id === 'park')).toMatchObject({ status: 'rejected' });
  });

  it('has its lines written again for the order when that is asked for', async () => {
    await changeShown(db(t), 'b1', 'me', 'user', { order: putFirst(order, 'park'), retell: true });
    expect(newBoard().state).toBe('fixing');
    expect(asked()).toEqual([['retell', { boardId: 'b2' }]]);
  });

  it('keeps the music it plays, given to it after it was cut', async () => {
    const swapped = { path: 'new', title: 'Given later' };
    t.tour_assemblies?.unshift({
      id: 'a2',
      run_id: 'r1',
      status: 'ready',
      created_at: '2026-12-28',
      bgm: swapped,
    });
    await cutBack(db(t), 'b1', 'me', 'the third photo');
    expect(photos().bgm).toEqual(swapped);
    expect(newBoard()).toMatchObject({ state: 'review', note: 'Roy on the cut: the third photo' });
  });

  it('is refused when nothing was changed, when it is not on show, and when its plan moved', async () => {
    const moved = { order: putFirst(order, 'park') };
    await expect(changeShown(db(t), 'b1', 'me', 'user', {})).rejects.toThrow(/nothing/);
    boardRow().state = 'closed';
    await expect(changeShown(db(t), 'b1', 'me', 'user', moved)).rejects.toThrow(/not on show/);
    boardRow().state = 'show';
    photos().shots.reverse();
    await expect(changeShown(db(t), 'b1', 'me', 'user', moved)).rejects.toThrow(/planned again/);
    expect(t.film_boards).toHaveLength(1);
  });
});

describe('a city film’s photos put in another order', () => {
  const at = ['depot', 'square', 'high', 'homes', 'road'];
  const ref = (i: number) => `${i}`.repeat(8);
  const uuid = (i: number) => `${ref(i)}-0000-4000-8000-000000000000`;
  const cards = [null, null, null, { type: 'stat', big: '71%', label: 'own their home' }, null];
  const chapters = ['overview', 'schools', 'homes', 'commute'];
  const spans = [
    [0, 1],
    [2, 2],
    [3, 3],
    [4, 4],
  ] as const;
  const cityOrder = orderOf({
    shots: at.map((_, i) => ({ photoId: uuid(i) })),
    groups: spans.map(([from, to]) => ({ say: null, from: from + 1, to: to + 1 })),
  });
  const runs = () => t.city_tour_runs as Array<{ id: string; step_results: Row }>;
  const planOf = (i: number) =>
    runs()[i]?.step_results.photos as {
      shots: Array<{ photo_id: string; bucket: string; callout?: object }>;
      bgm: { path: string };
    };
  const scriptOf = (i: number) =>
    (runs()[i]?.step_results.script as { film: { lines: Array<{ shots: object[] }> } }).film.lines;
  const cityBoard = () => (t.film_boards as Row[]).at(-1) as Row;
  beforeEach(() => {
    const lines = spans.map(([from, to], i) => ({
      say: `Line ${i}.`,
      chapter: chapters[i],
      shots: at
        .map((_, n) => ({ photo: ref(n), ...(cards[n] ? { callout: cards[n] } : {}) }))
        .slice(from, to + 1),
    }));
    t = {
      film_boards: [
        {
          id: 'b1',
          kind: 'city',
          city_id: 'c1',
          run_id: 'r1',
          version: 2,
          photo_ids: at.map((_, i) => uuid(i)),
          ...NEW,
        },
      ],
      cities: [{ id: 'c1', name: 'Conyers', profile: null }],
      city_tour_runs: [
        {
          id: 'r1',
          city_id: 'c1',
          status: 'review',
          step_results: {
            script: { film: { lines } },
            assemble: { done: true },
            photos: {
              bgm: { path: 'old' },
              shots: at.map((_, i) => ({
                photo_id: uuid(i),
                poi_id: `p${i}`,
                engine: 'kenburns',
                duration_s: 5,
                bucket: chapters[spans.findIndex(([from, to]) => i >= from && i <= to)],
                ...(cards[i] ? { callout: cards[i] } : {}),
              })),
              narration: {
                voice: 'v',
                segments: spans.map(([startClip, endClip], index) => ({
                  index,
                  text: `Line ${index}.`,
                  startClip,
                  endClip,
                })),
              },
            },
          },
        },
      ],
      city_tour_assemblies: [],
      agents: [{ id: 'me', name: 'Roy Xue' }],
      poi_photos: at.map((_, i) => ({ id: uuid(i), status: 'approved' })),
    };
  });
  const wanted = putFirst(cityOrder, uuid(1));
  const cut = {
    id: 'a1',
    run_id: 'r1',
    status: 'ready',
    created_at: '2026-12-27',
    updated_at: '2026-12-27',
    bgm: { path: 'old' },
  };

  it('is written on the run’s plan and on its script, which a send-back plans again from', async () => {
    await reorderBoard(db(t), 'b1', 'me', putFirst(cityOrder, uuid(4)));
    const now = [4, 0, 1, 2, 3];
    expect(cityBoard()).toMatchObject({ run_id: 'r1', photo_ids: now.map(uuid) });
    expect(planOf(0).shots.map((s) => s.bucket)).toEqual([
      'commute',
      'overview',
      'overview',
      'schools',
      'homes',
    ]);
    expect(scriptOf(0).map((l) => l.shots.length)).toEqual([1, 2, 1, 1]);
    expect(scriptOf(0)[3]?.shots).toEqual([{ photo: ref(3), callout: cards[3] }]);
    expect(runs()).toHaveLength(1);
  });

  it('leaves the run behind the film on show as it is: the new order is on a run of its own', async () => {
    Object.assign(cityBoard(), { state: 'show', assembly_id: 'a1' });
    t.city_tour_assemblies = [cut];
    const before = JSON.stringify(runs()[0]);
    await changeShown(db(t), 'b1', 'me', 'user', { order: wanted });
    expect(JSON.stringify(runs()[0])).toBe(before);
    expect(cityBoard()).toMatchObject({
      id: 'b2',
      state: 'review',
      run_id: 'r2',
      photo_ids: [1, 0, 2, 3, 4].map(uuid),
      note: 'Roy changed the order of its photos on the film on show.',
    });
    expect(planOf(1).shots.map((s) => s.photo_id)).toEqual(cityBoard().photo_ids);
    expect(planOf(1).bgm).toEqual({ path: 'old' });
    expect(runs()[1]?.step_results).toMatchObject({ carried_from: 'r1' });
    expect(runs()[1]?.step_results.assemble).toBeUndefined();
    expect(scriptOf(1)[0]?.shots).toEqual([{ photo: ref(1) }, { photo: ref(0) }]);
  });

  it('has its marked photos replaced after, on the run the order is on', async () => {
    Object.assign(cityBoard(), { state: 'show', assembly_id: 'a1' });
    t.city_tour_assemblies = [cut];
    await changeShown(db(t), 'b1', 'me', 'user', {
      order: wanted,
      marks: [{ position: 1, reason: 'Blurry' }],
    });
    expect(cityBoard()).toMatchObject({ state: 'fixing', run_id: 'r2' });
    expect(t.film_board_marks).toMatchObject([{ photo_id: uuid(1), reason: 'Blurry' }]);
    expect((t.host_commands ?? []).map((c) => c.target)).toEqual(['replan']);
  });

  it('is left alone when its script is no longer the one it was planned from', async () => {
    scriptOf(0)[1]?.shots.push({ photo: ref(8) });
    await expect(reorderBoard(db(t), 'b1', 'me', wanted)).rejects.toThrow(/reload/);
    expect(cityBoard().photo_ids).toEqual(at.map((_, i) => uuid(i)));
  });

  it('has no new lines written for it: a city’s are its script', async () => {
    Object.assign(cityBoard(), { state: 'show' });
    await expect(
      changeShown(db(t), 'b1', 'me', 'user', { order: wanted, retell: true }),
    ).rejects.toThrow(/community/);
    expect(t.film_boards).toHaveLength(1);
  });
});
