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
        if (!k.includes('->')) kept = kept.filter((r) => r[k] === v);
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

  it('are not another reviewer’s to move, nor a city’s, nor a passed board’s', async () => {
    const moved = putFirst(order, 'park');
    Object.assign(boardRow(), { held_by: 'other', held_at: new Date().toISOString() });
    await expect(reorderBoard(db(t), 'b1', 'me', moved)).rejects.toThrow(/someone else/);
    Object.assign(boardRow(), { held_by: null, kind: 'city' });
    await expect(reorderBoard(db(t), 'b1', 'me', moved)).rejects.toThrow(/community/);
    Object.assign(boardRow(), { kind: 'community', state: 'rendering' });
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
