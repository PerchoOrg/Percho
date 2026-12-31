/**
 * A film's shots are its own (phase1311): what `queueShots` writes on a clip
 * row another film has had rendered its own way.
 *
 * The row is one per photo and engine. Before this phase a film that found the
 * row at another film's length rendered it again — over the other film's file.
 * Now each render's file is kept under its key (`photo_clip_files`), so the
 * row is turned back to this film's kept file where there is one and rendered
 * (to a file of its own) where there is not.
 */

import { describe, expect, it } from 'vitest';
import { keptPath } from '../clip-files';
import { queueShots, renderKey } from './generate';

type Row = Record<string, unknown>;

/** The three tables `queueShots` touches, as far as it touches them. */
function fakeDb(
  tables: { photo_clips: Row[]; photo_clip_files: Row[]; poi_photos: Row[] },
  /** A clip row another film makes after this one has looked for it. */
  since?: Row,
) {
  const from = (table: keyof typeof tables) => {
    let write: { op: 'upsert' | 'update'; values: Row | Row[] } | null = null;
    const where: Array<[string, unknown]> = [];
    const matches = (r: Row) =>
      where.every(([col, v]) => (Array.isArray(v) ? v.includes(r[col]) : r[col] === v));
    const q = {
      select: () => q,
      upsert: (values: Row[], on: { onConflict: string; ignoreDuplicates: boolean }) => {
        expect(on).toEqual({ onConflict: 'photo_id,engine', ignoreDuplicates: true });
        write = { op: 'upsert', values };
        return q;
      },
      update: (values: Row) => {
        write = { op: 'update', values };
        return q;
      },
      eq: (col: string, v: unknown) => {
        where.push([col, v]);
        return q;
      },
      in: (col: string, v: unknown[]) => {
        where.push([col, v]);
        return q;
      },
      order: () => q,
      range: () => q,
      // biome-ignore lint/suspicious/noThenProperty: stands in for supabase-js's awaitable query
      then: (done: (answer: { data: Row[] | null; error: null }) => unknown) => {
        if (write?.op === 'upsert') {
          if (since) tables[table].push(since);
          for (const v of write.values as Row[]) {
            const there = tables[table].some(
              (r) => r.photo_id === v.photo_id && r.engine === v.engine,
            );
            if (!there) tables[table].push(v);
          }
        } else if (write?.op === 'update')
          for (const r of tables[table].filter(matches)) Object.assign(r, write.values);
        return Promise.resolve(
          done({ data: write ? null : tables[table].filter(matches), error: null }),
        );
      },
    };
    return q;
  };
  return { from } as unknown as Parameters<typeof queueShots>[0];
}

const mine = { photo_id: 'p1', engine: 'kenburns', duration_s: 3.2, move: 'pan_lr' };
const mineKey = renderKey({ ...mine, photoVersion: '' });
const theirsKey = renderKey({ ...mine, duration_s: 4.75, photoVersion: '' });
const theirsPath = keptPath('p1', 'kenburns', theirsKey);
const minePath = keptPath('p1', 'kenburns', mineKey);

const tables = (clip: Row | null, kept: Row[] = []) => ({
  photo_clips: clip ? [clip] : [],
  photo_clip_files: kept,
  poi_photos: [{ id: 'p1' }],
});
const theirRow = (over: Row = {}) => ({
  photo_id: 'p1',
  engine: 'kenburns',
  status: 'ready',
  duration_s: 4.75,
  move: 'pan_lr',
  render_key: theirsKey,
  storage_path: theirsPath,
  ...over,
});
const myKept = {
  photo_id: 'p1',
  engine: 'kenburns',
  render_key: mineKey,
  storage_path: minePath,
  made_at: '2026-12-20T00:00:00Z',
};

describe('queueShots', () => {
  it("turns a row back to this film's kept file instead of rendering it again", async () => {
    const t = tables(theirRow(), [myKept]);
    const out = await queueShots(fakeDb(t), [mine]);
    expect(out).toMatchObject({ created: 0, requeued: 0, kept: 1 });
    expect(t.photo_clips[0]).toMatchObject({
      status: 'ready',
      duration_s: 3.2,
      render_key: mineKey,
      storage_path: minePath,
    });
  });

  it('renders where no file of its own was kept — to a file of its own', async () => {
    const t = tables(theirRow());
    const out = await queueShots(fakeDb(t), [mine]);
    expect(out).toMatchObject({ created: 0, requeued: 1, kept: 0 });
    expect(t.photo_clips[0]).toMatchObject({ status: 'pending', render_key: mineKey });
    // The other film's file is another path: nothing is written over.
    expect(minePath).not.toBe(theirsPath);
  });

  it('takes no kept file of another length or move for its own', async () => {
    const t = tables(theirRow(), [
      { ...myKept, render_key: renderKey({ ...mine, move: 'orbit_left', photoVersion: '' }) },
    ]);
    const out = await queueShots(fakeDb(t), [mine]);
    expect(out).toMatchObject({ requeued: 1, kept: 0 });
  });

  it('renders on a click to render again, kept file or not', async () => {
    const t = tables(theirRow({ render_key: mineKey, duration_s: 3.2 }), [myKept]);
    const out = await queueShots(fakeDb(t), [mine], true);
    expect(out).toMatchObject({ requeued: 1, kept: 0 });
    expect(t.photo_clips[0]).toMatchObject({ status: 'pending' });
  });

  it('leaves a row that is already its own alone', async () => {
    const t = tables(theirRow({ render_key: mineKey, duration_s: 3.2, storage_path: minePath }));
    const out = await queueShots(fakeDb(t), [mine]);
    expect(out).toMatchObject({ created: 0, requeued: 0, kept: 0 });
    expect(t.photo_clips[0]).toMatchObject({ status: 'ready', storage_path: minePath });
  });

  it('files a row still waiting under what it will now be rendered as', async () => {
    const t = tables(theirRow({ status: 'pending', storage_path: null }));
    await queueShots(fakeDb(t), [mine]);
    expect(t.photo_clips[0]).toMatchObject({
      status: 'pending',
      duration_s: 3.2,
      render_key: mineKey,
    });
  });

  it('never sends a paid clip to be made again, and gives it no kept file', async () => {
    const paid = { ...mine, engine: 'seedance' };
    const t = tables(
      theirRow({ engine: 'seedance', render_key: 'old', storage_path: 'p1-seedance.mp4' }),
      [{ ...myKept, engine: 'seedance', render_key: renderKey({ ...paid, photoVersion: '' }) }],
    );
    const out = await queueShots(fakeDb(t), [paid]);
    expect(out).toMatchObject({ created: 0, requeued: 0, kept: 0 });
    expect(t.photo_clips[0]).toMatchObject({
      status: 'ready',
      render_key: 'old',
      storage_path: 'p1-seedance.mp4',
    });
  });

  it('makes the row where there is none, under its own key', async () => {
    const t = tables(null);
    const out = await queueShots(fakeDb(t), [mine]);
    expect(out).toMatchObject({ created: 1, requeued: 0, kept: 0 });
    expect(t.photo_clips[0]).toMatchObject({ status: 'pending', render_key: mineKey });
  });

  it('leaves the row another film made in between, and goes on', async () => {
    const t = tables(null);
    const theirs = theirRow({ status: 'processing', render_key: mineKey });
    await queueShots(fakeDb(t, theirs), [mine]);
    expect(t.photo_clips).toEqual([theirs]);
  });
});
