import { describe, expect, it } from 'vitest';
import {
  FACTS_AT,
  type FactRow,
  droppedLines,
  factRows,
  factRowsOf,
  factsOfPage,
  factsToCome,
  placeOf,
  toWord,
} from './facts-store';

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

describe('a city’s and a metro area’s rows', () => {
  it('are a community’s, with the level’s own column for the place', () => {
    const [city] = factRowsOf('city', 'mill', raw('one'), 'facts', '2026-12-25T00:00:00Z');
    const [area] = factRowsOf('area', 'metro', raw('one'), 'facts', '2026-12-25T00:00:00Z');
    const [community] = factRows('c', raw('one'), 'facts', '2026-12-25T00:00:00Z');
    expect(city).toMatchObject({ city_id: 'mill', line: 'one', asked_by: 'facts' });
    expect(city).not.toHaveProperty('community_id');
    expect(area && placeOf('area', area)).toBe('metro');
    // Only an area's table has a column for a fact's group.
    expect(area).toHaveProperty('topic', null);
    expect(city).not.toHaveProperty('topic');
    const grouped = { good: [{ ...raw('one').good[0], topic: 'weather' }], watch: [] };
    expect(factRowsOf('area', 'metro', grouped, 'facts', '2026-12-25T00:00:00Z')[0]?.topic).toBe(
      'weather',
    );
    expect(
      factRowsOf('city', 'mill', grouped, 'facts', '2026-12-25T00:00:00Z')[0],
    ).not.toHaveProperty('topic');
    // The same answer is the same answer at any level.
    expect(city?.answer).toBe(community?.answer);
    expect(Object.values(FACTS_AT).map((l) => l.table)).toEqual([
      'community_facts',
      'city_facts',
      'metro_area_facts',
    ]);
  });

  it('shows an area’s facts group by group in the groups’ order, each group a list of its own', () => {
    // Six of schools before six of weather in the answer, twelve under Good to know: more than a side holds elsewhere.
    const facts = (topic: string) =>
      Array.from({ length: 6 }, (_, i) => ({
        line: `${topic} ${i + 1}`,
        why: 'Why.',
        source: 'https://a.org',
        topic,
      }));
    const rows = factRowsOf(
      'area',
      'metro',
      { good: [...facts('schools'), ...facts('weather')] },
      'facts',
      '2026-12-28T00:00:00Z',
    );
    const shown = factsToCome(rows).good.map((f) => f.line);
    expect(shown).toHaveLength(12);
    expect(shown[0]).toBe('weather 1');
    expect(shown[6]).toBe('schools 1');
  });

  it('keep a reviewer’s mark by the fact’s two wordings', () => {
    const rows = factRowsOf('city', 'mill', raw('one', 'two'), 'facts', '2026-12-25T00:00:00Z');
    const marked = rows.map((r, i) =>
      i === 0 ? { ...r, plain_line: 'Plain one', dropped_at: '2026-12-25T01:00:00Z' } : r,
    );
    expect(droppedLines(marked)).toEqual(['one', 'Plain one']);
    expect(droppedLines(rows)).toEqual([]);
  });
});
