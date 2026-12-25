/** How many communities are researched and wait for a board (phase1295). */
import { describe, expect, it } from 'vitest';
import { countToMake } from './boards';

interface Run {
  id: string;
  community_id: string;
  status: string;
  ok: boolean | null;
  spotlight: string | null;
}

/** The two reads `countToMake` makes, over runs in memory; `asked` is the ids of the second. */
function db(runs: Run[], asked: string[]) {
  const query = (rows: Run[]) => ({
    order: () => ({
      range: (from: number, to: number) =>
        Promise.resolve({ data: rows.slice(from, to + 1), error: null }),
    }),
    in: (_: string, ids: string[]) => {
      asked.push(...ids);
      return query(rows.filter((r) => ids.includes(r.id)));
    },
  });
  return { from: () => ({ select: () => query(runs) }) } as unknown as Parameters<
    typeof countToMake
  >[0];
}

const run = (id: string, over: Partial<Run> = {}): Run => ({
  id,
  community_id: id,
  status: 'researching',
  ok: true,
  spotlight: null,
  ...over,
});

describe('countToMake', () => {
  it('counts a community once, researched and not started', async () => {
    const runs = [
      run('waits'),
      run('waits-again', { community_id: 'waits' }),
      run('no-answer', { ok: null }),
      run('spotlight', { spotlight: 'film' }),
      run('filmed-research', { community_id: 'filmed' }),
      run('filmed', { status: 'done' }),
    ];
    expect(await countToMake(db(runs, []))).toBe(1);
  });

  it('reads the answers of runs whose film is not started, and of no other', async () => {
    const asked: string[] = [];
    await countToMake(
      db([run('a'), run('b-old', { community_id: 'b' }), run('b', { status: 'failed' })], asked),
    );
    expect(asked).toEqual(['a']);
  });

  it('counts past a page of a thousand', async () => {
    expect(
      await countToMake(
        db(
          Array.from({ length: 1304 }, (_, i) => run(`r${i}`)),
          [],
        ),
      ),
    ).toBe(1304);
  });
});
