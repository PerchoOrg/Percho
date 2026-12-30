import { describe, expect, it } from 'vitest';
import {
  FACT_SECTIONS,
  type SectionOrNone,
  sectionPrompt,
  sectionsIn,
  sortFacts,
  toSort,
} from './fact-sections';

const row = (
  side: 'good' | 'watch',
  place: number,
  line: string,
  left_out: null | 'rule' = null,
) => ({
  answer: 'a1',
  side,
  place,
  line,
  why: `${line}, in a sentence.`,
  source: 'windwardhomesga.com',
  plain_side: side,
  plain_line: line,
  plain_why: `${line}, in a sentence.`,
  left_out,
  section: null as SectionOrNone | null,
});
const windward = { name: 'Windward', city: 'Alpharetta', state: 'GA' };

describe('the section of the page a fact goes under', () => {
  it('asks about each fact by the words its page prints, and names every section', () => {
    const prompt = sectionPrompt(windward, [
      {
        id: 'g0',
        side: 'good',
        line: 'Rent an electric pontoon on the lake',
        why: 'By the hour.',
      },
    ]);
    for (const s of FACT_SECTIONS) expect(prompt).toContain(`"${s}"`);
    expect(prompt).toContain('"none"');
    expect(prompt).toContain('Windward, a community in Alpharetta, GA');
    expect(prompt).toContain('Rent an electric pontoon on the lake');
  });

  it('reads a section for each id asked about, and no other', () => {
    const got = sectionsIn(
      'Here you go:\n{"facts":[{"id":"g0","section":"community"},{"id":"w0","section":"Getting around"},{"id":"w1","section":"amenities"},{"id":"x9","section":"price"},{"id":"g1","section":"none"}]}',
      ['g0', 'g1', 'w0', 'w1'],
    );
    expect([...got]).toEqual([
      ['g0', 'community'],
      ['w0', 'getting_around'],
      ['g1', 'none'],
    ]);
    expect(sectionsIn('no JSON at all', ['g0']).size).toBe(0);
  });

  it('asks only about what the page prints, and writes the answer on the row', async () => {
    const rows = [
      row('good', 0, 'Rent an electric pontoon on the lake'),
      row('watch', 0, 'New buyers pay the HOA $2,472 in 2027'),
      row('watch', 1, 'Homes sell for about $900K', 'rule'),
    ];
    expect(toSort(rows).map((f) => f.id)).toEqual(['g0', 'w0']);
    let asked = '';
    const done = await sortFacts(windward, rows, async (prompt) => {
      asked = prompt;
      return '{"facts":[{"id":"g0","section":"community"}]}';
    });
    expect(asked).not.toContain('Homes sell for about');
    expect(done).toEqual({ asked: 2, unanswered: 1 });
    expect(rows.map((r) => r.section)).toEqual(['community', null, null]);
  });

  it('asks nothing of a community with no fact on its page', async () => {
    const done = await sortFacts(windward, [], async () => {
      throw new Error('asked');
    });
    expect(done).toEqual({ asked: 0, unanswered: 0 });
  });
});
