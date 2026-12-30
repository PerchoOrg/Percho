import { describe, expect, it } from 'vitest';
import { stampCut } from './plan';
import type { TourDb } from './shared';

/** `poi_photos` as `stampCut` writes to it: an update, narrowed by its filters. */
function photos(rows: Array<{ id: string; status: string }>) {
  const update = (change: { status: string }) => {
    let hit = rows;
    const chain = {
      in: (_: string, ids: string[]) => {
        hit = hit.filter((r) => ids.includes(r.id));
        return chain;
      },
      eq: (_: string, status: string) => {
        hit = hit.filter((r) => r.status === status);
        return chain;
      },
      neq: (_: string, status: string) => {
        hit = hit.filter((r) => r.status !== status);
        return chain;
      },
      // biome-ignore lint/suspicious/noThenProperty: a PostgREST builder is awaited like a promise.
      then: (done: (v: { error: null }) => void) => {
        for (const r of hit) r.status = change.status;
        done({ error: null });
      },
    };
    return chain;
  };
  return { from: () => ({ update }) } as unknown as TourDb;
}

describe('stampCut', () => {
  it('approves the cut and lets go of what left it', async () => {
    const rows = [
      { id: 'in', status: 'pending' },
      { id: 'out', status: 'approved' },
      { id: 'other', status: 'approved' },
    ];
    await stampCut(photos(rows), ['in'], ['out']);
    expect(rows.map((r) => r.status)).toEqual(['approved', 'pending', 'approved']);
  });

  it('leaves a photograph refused while the plan ran refused', async () => {
    const rows = [
      { id: 'in', status: 'rejected' },
      { id: 'out', status: 'rejected' },
    ];
    await stampCut(photos(rows), ['in'], ['out']);
    expect(rows.map((r) => r.status)).toEqual(['rejected', 'rejected']);
  });
});
