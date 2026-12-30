import { describe, expect, it } from 'vitest';
import { waitForEnlarged } from './enlarged';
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
    expect(await waitForEnlarged(m.sb, ['pool'], m.clock)).toBe(0);
    expect(m.minute()).toBe(40);
  });

  it('goes on past an hour while the places before it are being done', async () => {
    // Its turn comes after two and a half hours (the end of a line of 51 places).
    const m = mac((t) => ({ own: t < 150 ? 40 : Math.max(0, 190 - t), first: `photo-${t}` }));
    expect(await waitForEnlarged(m.sb, ['pool'], m.clock)).toBe(0);
    expect(m.minute()).toBe(190);
  });

  it('gives up on a line that has stood still for an hour', async () => {
    const m = mac(() => ({ own: 12, first: 'photo-1' }));
    expect(await waitForEnlarged(m.sb, ['pool'], m.clock)).toBe(12);
    expect(m.minute()).toBe(60);
  });

  it('does not take a database that does not answer for a line that stands still', async () => {
    const m = mac((t) => ({ own: t < 90 ? 5 : 0, first: 'photo-1', down: t >= 30 && t < 90 }));
    expect(await waitForEnlarged(m.sb, ['pool'], m.clock)).toBe(0);
    expect(m.minute()).toBe(90);
  });
});
