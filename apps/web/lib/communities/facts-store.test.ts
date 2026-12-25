import { describe, expect, it } from 'vitest';
import { type FactRow, factRows, factsOfPage, toWord } from './facts-store';

const raw = (...lines: string[]) => ({
  good: lines.map((line) => ({ line, why: 'Why.', source: 'https://a.org' })),
});
const worded = (rows: FactRow[], off: Record<string, FactRow['left_out']> = {}): FactRow[] =>
  rows.map((r) => ({
    ...r,
    plain_side: r.side,
    plain_line: `Plain ${r.line}`,
    plain_why: 'Plain why.',
    left_out: off[r.line] ?? null,
  }));
const lines = (page: ReturnType<typeof factsOfPage>) => page?.good.map((f) => f.line);

const OLD = worded(factRows('c', raw('one', 'two'), 'research', '2026-12-24T00:00:00Z'));
const NEW = factRows('c', raw('three', 'four', 'five'), 'facts', '2026-12-25T00:00:00Z');

describe('factsOfPage', () => {
  it('prints the newest answer, without what is left out of it', () => {
    expect(lines(factsOfPage([...OLD, ...worded(NEW, { four: 'everywhere' })]))).toEqual([
      'Plain three',
      'Plain five',
    ]);
  });

  it('keeps a dropped line off by either of its two wordings, and does not fall back to an older answer', () => {
    const rows = [...OLD, ...worded(NEW)];
    expect(lines(factsOfPage(rows, ['Three', 'plain four ']))).toEqual(['Plain five']);
    expect(lines(factsOfPage(rows, ['three', 'four', 'five']))).toEqual([]);
  });

  it('says nothing of an answer not in plain words yet, and which facts wait', () => {
    expect(factsOfPage([...OLD, ...NEW])).toBeNull();
    expect(toWord([...OLD, ...NEW]).map((r) => r.line)).toEqual(['three', 'four', 'five']);
    expect(toWord(OLD)).toEqual([]);
    expect(lines(factsOfPage([]))).toEqual([]);
  });

  it('reads the time of an answer whichever way the database writes it', () => {
    const rows = [
      ...OLD.map((r) => ({ ...r, found_at: '2026-12-25T01:00:00+00:00' })),
      ...worded(NEW),
    ];
    expect(lines(factsOfPage(rows))).toEqual(['Plain one', 'Plain two']);
  });
});

describe('factRows', () => {
  it('gives an answer without a fact no rows', () => {
    expect(factRows('c', { good: [], watch: [] }, 'research', '2026-12-25T00:00:00Z')).toEqual([]);
  });
});
