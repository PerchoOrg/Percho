/** The communities researched and waiting for a board (phase1297). */
import { promptKey } from '@/lib/ai/research-versions';
import { describe, expect, it } from 'vitest';
import { answerOf, countToMake, readToMake } from './research';

interface Run {
  id: string;
  community_id: string;
  status: string;
  ok: boolean | null;
  spotlight: string | null;
  prompt: string;
  ran_at: string;
  communities: { name: string; city: string | null };
}

/** The reads made, over runs in memory; `asked` is the ids whose answers were read. */
function db(runs: Run[], asked: string[] = []) {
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
  prompt: 'STEP 1 — find the site',
  ran_at: '2026-12-25T10:00:00Z',
  communities: { name: id, city: 'Suwanee' },
  ...over,
});

const mixed = [
  run('first', { community_id: 'waits', ran_at: '2026-12-23T10:00:00Z', prompt: 'STEP 1 — old' }),
  run('again', { community_id: 'waits' }),
  run('no-answer', { ok: null }),
  run('spotlight', { spotlight: 'film' }),
  run('filmed-research', { community_id: 'filmed' }),
  run('filmed', { status: 'done' }),
];

describe('researched and waiting for a board', () => {
  it('counts a community once, researched and not started', async () => {
    expect(await countToMake(db(mixed))).toBe(1);
  });

  it('lists the same ones, each with its newest answer and that prompt’s wording', async () => {
    const list = await readToMake(db(mixed));
    expect(list.map((r) => r.id)).toEqual(['again']);
    expect(list[0]?.key).toBe(promptKey('STEP 1 — find the site'));
  });

  it('reads the answers of runs whose film is not started, and of no other', async () => {
    const asked: string[] = [];
    await countToMake(
      db([run('a'), run('b-old', { community_id: 'b' }), run('b', { status: 'failed' })], asked),
    );
    expect(asked).toEqual(['a']);
  });

  it('counts past a page of a thousand', async () => {
    expect(await countToMake(db(Array.from({ length: 1304 }, (_, i) => run(`r${i}`))))).toBe(1304);
  });
});

describe('answerOf', () => {
  it('reads an answer from before the facts were asked for, and one that is no answer', () => {
    const old = answerOf({ narrative_angle: 'Quiet.', pois: [{ name: 'Mill', bucket: 'dining' }] });
    expect(old).toMatchObject({ narrative_angle: 'Quiet.', good: [], around: [] });
    expect(old.pois[0]).toMatchObject({ name: 'Mill', why: '', approx_miles: null });
    expect(answerOf(null).pois).toEqual([]);
  });
});
