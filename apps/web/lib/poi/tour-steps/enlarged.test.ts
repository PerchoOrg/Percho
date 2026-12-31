import { describe, expect, it } from 'vitest';
import { askEnlarged, enlargeShown, stillEnlarging, waitForEnlarged } from './enlarged';
import type { TourDb } from './shared';

const MINUTE = 60_000;

/** A clock that only `pause` moves, over a line of photographs told minute by minute. */
function mac(at: (minute: number) => { own: number; first: string | null; down?: boolean }) {
  let ms = 0;
  const minute = () => Math.floor(ms / MINUTE);
  const answer = (own: boolean) => {
    const { own: left, first, down } = at(minute());
    if (down) return { data: null, error: { message: 'no answer' } };
    if (own)
      return { data: Array.from({ length: left }, (_, i) => ({ id: `own-${i}` })), error: null };
    return { data: first === null ? [] : [{ id: first }], error: null };
  };
  const from = () => {
    let own = false;
    const q = {
      select: () => q,
      eq: () => q,
      neq: () => q,
      order: () => q,
      in: (column: string) => {
        if (column === 'poi_id') own = true;
        return q;
      },
      limit: () => Promise.resolve(answer(own)),
      // biome-ignore lint/suspicious/noThenProperty: a query is awaited, as supabase-js's is
      then: (done: (r: unknown) => unknown) => Promise.resolve(answer(own)).then(done),
    };
    return q;
  };
  return {
    sb: { from } as unknown as TourDb,
    minute,
    clock: {
      now: () => ms,
      pause: async (by: number) => {
        ms += by;
      },
    },
  };
}

describe('a tour’s wait for its photographs', () => {
  it('ends when the last of them is done', async () => {
    const m = mac((t) => ({ own: Math.max(0, 40 - t), first: 'own-0' }));
    expect(await waitForEnlarged(m.sb, { places: ['pool'] }, m.clock)).toBe(0);
    expect(m.minute()).toBe(40);
  });

  it('goes on past an hour while the places before it are being done', async () => {
    // Its turn comes after two and a half hours (the end of a line of 51 places).
    const m = mac((t) => ({ own: t < 150 ? 40 : Math.max(0, 190 - t), first: `photo-${t}` }));
    expect(await waitForEnlarged(m.sb, { places: ['pool'] }, m.clock)).toBe(0);
    expect(m.minute()).toBe(190);
  });

  it('gives up on a line that has stood still for an hour', async () => {
    const m = mac(() => ({ own: 12, first: 'photo-1' }));
    expect(await waitForEnlarged(m.sb, { places: ['pool'] }, m.clock)).toBe(12);
    expect(m.minute()).toBe(60);
  });

  it('does not take a database that does not answer for a line that stands still', async () => {
    const m = mac((t) => ({ own: t < 90 ? 5 : 0, first: 'photo-1', down: t >= 30 && t < 90 }));
    expect(await waitForEnlarged(m.sb, { places: ['pool'] }, m.clock)).toBe(0);
    expect(m.minute()).toBe(90);
  });
});

interface Row {
  id: string;
  enhanced_status: string;
  width_px?: number;
  height_px?: number;
  enhanced_meta?: Record<string, unknown> | null;
  status?: string;
  reviewed_by?: string | null;
}

/** The photo table, and a worker that takes `perMinute` of its queue as the clock runs. */
function table(rows: Row[], done: (row: Row) => Partial<Row>, perMinute = 60) {
  let ms = 0;
  const work = (by: number) => {
    ms += by;
    const n = Math.floor((by / MINUTE) * perMinute);
    for (const row of rows.filter((r) => r.enhanced_status === 'queued').slice(0, n)) {
      Object.assign(row, done(row));
    }
  };
  const from = () => {
    const tests: Array<(r: Row) => boolean> = [];
    let write: Partial<Row> | null = null;
    const run = () => {
      const hit = rows.filter((r) => tests.every((t) => t(r)));
      for (const r of hit) if (write) Object.assign(r, write);
      return { data: hit.map((r) => ({ ...r })), error: null };
    };
    const q = {
      select: () => q,
      update: (w: Partial<Row>) => {
        write = w;
        return q;
      },
      eq: (c: keyof Row, v: unknown) => {
        tests.push((r) => r[c] === v);
        return q;
      },
      in: (c: keyof Row, v: unknown[]) => {
        tests.push((r) => v.includes(r[c]));
        return q;
      },
      order: () => q,
      limit: (n: number) => {
        const { data } = run();
        return Promise.resolve({ data: data.slice(0, n), error: null });
      },
      // biome-ignore lint/suspicious/noThenProperty: a query is awaited, as supabase-js's is
      then: (f: (r: unknown) => unknown) => Promise.resolve(run()).then(f),
    };
    return q;
  };
  return {
    sb: { from } as unknown as TourDb,
    status: (id: string) => rows.find((r) => r.id === id)?.enhanced_status,
    clock: { now: () => ms, pause: async (by: number) => work(by) },
  };
}

const listing = { width_px: 1024, height_px: 683, enhanced_meta: null };
const doubled = () => ({
  enhanced_status: 'approved',
  enhanced_meta: { width: 2048, height: 1366 },
});

describe('a film’s photographs, enlarged once it has chosen them', () => {
  it('asks for those it shows and for no other, and waits for them', async () => {
    const t = table(
      [
        { id: 'pool', enhanced_status: 'none', ...listing },
        { id: 'gate', enhanced_status: 'approved', enhanced_meta: { width: 2048, height: 1366 } },
        { id: 'not-in-it', enhanced_status: 'none', ...listing },
      ],
      doubled,
    );
    expect(await enlargeShown(t.sb, ['pool', 'gate'], t.clock)).toEqual({ left: 0, unfit: [] });
    expect(t.status('pool')).toBe('approved');
    expect(t.status('not-in-it')).toBe('none');
  });

  it('names what came out unfit to show', async () => {
    const outcome: Record<string, Partial<Row>> = {
      broken: { enhanced_status: 'failed' },
      flyer: {
        enhanced_status: 'approved',
        enhanced_meta: { width: 2048, height: 1366, text_removed: { skipped: 'too large' } },
      },
      cropped: { enhanced_status: 'approved', enhanced_meta: { width: 2048, height: 700 } },
      pinned: {
        enhanced_status: 'approved',
        enhanced_meta: { width: 2048, height: 1366, pins_removed: 1, pins_left: 1 },
      },
      pool: doubled(),
    };
    const t = table(
      Object.keys(outcome).map((id) => ({ id, enhanced_status: 'none', ...listing })),
      (row) => outcome[row.id] ?? {},
    );
    const { unfit } = await enlargeShown(t.sb, Object.keys(outcome), t.clock);
    expect(unfit).toEqual(['broken', 'flyer', 'cropped', 'pinned']);
  });

  it('keeps a photo with words on it that a person approved, as the plan does', async () => {
    const t = table(
      [
        {
          id: 'flyer',
          enhanced_status: 'approved',
          enhanced_meta: { width: 2048, height: 1366, text_removed: { skipped: 'too large' } },
          status: 'approved',
          reviewed_by: 'owner',
        },
      ],
      doubled,
    );
    expect(await enlargeShown(t.sb, ['flyer'], t.clock)).toEqual({ left: 0, unfit: [] });
  });

  it('tries one that failed again when a film chooses it', async () => {
    const t = table([{ id: 'a', enhanced_status: 'failed', ...listing }], doubled);
    await askEnlarged(t.sb, ['a']);
    expect(t.status('a')).toBe('queued');
  });

  it('does not hold a film on the page for one that has failed, only for those still coming', async () => {
    const t = table(
      [
        { id: 'a', enhanced_status: 'failed', ...listing },
        { id: 'b', enhanced_status: 'none', ...listing },
        { id: 'c', enhanced_status: 'processing', ...listing },
        { id: 'd', enhanced_status: 'approved', enhanced_meta: { width: 2048, height: 1366 } },
      ],
      doubled,
    );
    expect(await stillEnlarging(t.sb, ['a', 'b', 'c', 'd'])).toBe(2);
    expect(t.status('a')).toBe('failed');
    expect(t.status('b')).toBe('queued');
  });
});
