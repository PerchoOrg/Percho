import { describe, expect, it } from 'vitest';
import { BATCH_IDS, PAGE_ROWS, readByIds } from './paginate';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `id-${i}`);

describe('readByIds', () => {
  it('never puts more than a batch of ids in one request, and joins the answers in order', async () => {
    const asked: number[] = [];
    const rows = await readByIds(ids(464), async (batch) => {
      asked.push(batch.length);
      return { data: batch.map((id) => ({ id })), error: null };
    });
    expect(Math.max(...asked)).toBe(BATCH_IDS);
    expect(rows.map((r) => r.id)).toEqual(ids(464));
  });

  it('reads a batch’s every page: a hundred communities can hold over a thousand homes', async () => {
    const rows = await readByIds(ids(1), async (_batch, from, to) => ({
      data: Array.from({ length: 1500 }, (_, i) => i).slice(from, to + 1),
      error: null,
    }));
    expect(rows).toHaveLength(1500);
    expect(rows.length).toBeGreaterThan(PAGE_ROWS);
  });

  it('asks nothing for no ids, and throws when a batch fails', async () => {
    let calls = 0;
    const read = async () => {
      calls += 1;
      return { data: null, error: { message: 'Bad Request' } };
    };
    expect(await readByIds([], read)).toEqual([]);
    expect(calls).toBe(0);
    await expect(readByIds(ids(2), read)).rejects.toThrow('Bad Request');
  });
});
