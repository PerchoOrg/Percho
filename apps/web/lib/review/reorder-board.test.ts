/** A board answered in the order its reviewer put its photos in (phase1392). */
import { beforeEach, describe, expect, it } from 'vitest';
import { type passBoard, reorderBoard, retryBoard, tellAgain } from './boards';
import { type Order, orderOf, putFirst } from './order';

type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;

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
      select: () => chain,
      order: () => chain,
      limit: () => chain,
      eq: (k: string, v: unknown) => {
        if (!k.includes('->')) kept = kept.filter((r) => r[k] === v);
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
      insert: (v: Row) => {
        tables[table] = [...(tables[table] ?? []), v];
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
