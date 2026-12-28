import { describe, expect, it } from 'vitest';
import { buildFactsCheckPrompt, checkedFacts, factsToCheck } from './facts-check';
import { OWN_LINE_PRINTED_MAX } from './own-lines';

const row = (line: string, over: Record<string, unknown> = {}) => ({
  side: 'watch' as const,
  place: 0,
  line,
  why: 'It says so.',
  source: 'https://city.example/page',
  plain_side: 'watch' as 'good' | 'watch' | null,
  plain_line: line as string | null,
  plain_why: 'It says so.' as string | null,
  left_out: null as 'everywhere' | 'means nothing' | 'unclear' | 'rule' | null,
  ...over,
});
const answer = (...facts: object[]) => JSON.stringify({ facts });

describe('buildFactsCheckPrompt', () => {
  it('names the place, the three faults it may put right, and each fact with its page', () => {
    const prompt = buildFactsCheckPrompt({ name: 'Lake Heights', city: 'Atlanta', state: 'GA' }, [
      {
        id: 'f1',
        side: 'watch',
        line: 'A road is being widened',
        why: 'Since May.',
        source: 'https://a.example',
      },
    ]);
    expect(prompt).toContain('about Lake Heights, a neighbourhood in Atlanta, GA, is to go on');
    for (const part of [
      'a plan is further on',
      'a figure or a date',
      'a part of it or some people',
      '"drop"',
      '"closed"',
    ])
      expect(prompt).toContain(part);
    expect(prompt).toContain('"source": "https://a.example"');
    expect(buildFactsCheckPrompt({ name: 'Hillbrooke' }, [])).toContain(
      'about Hillbrooke is to go on',
    );
  });

  it('speaks of a city as a city, and of a community word for word as it did', () => {
    const city = buildFactsCheckPrompt({ name: 'Milltown', state: 'GA' }, [], 'city');
    expect(city).toContain('about Milltown, a city in GA, is to go on');
    expect(city).toContain('said of the whole city');
    expect(city).toContain('ties the fact to this city');
    expect(city).not.toContain('neighbourhood');
    const lake = { name: 'Lake Heights', city: 'Atlanta', state: 'GA' };
    expect(buildFactsCheckPrompt(lake, [], 'community')).toBe(buildFactsCheckPrompt(lake, []));
  });
});

describe('an area’s check', () => {
  it('speaks of the metro area around its core city, allows a worked sum and drops a fact it would turn round', () => {
    const area = buildFactsCheckPrompt(
      { name: 'Greater Milltown', city: 'Milltown', state: 'GA' },
      [],
      'area',
    );
    expect(area).toContain(
      'about Greater Milltown, the metro area around Milltown, GA, is to go on',
    );
    expect(area).toContain('said of the whole area');
    expect(area).toContain(
      "a sum worked rightly from the page's own rate on a plain example is no fault",
    );
    expect(area).toContain('putting it right would turn it round');
    expect(area).not.toContain('neighbourhood');
    expect(buildFactsCheckPrompt({ name: 'Greater Milltown' }, [], 'area')).toContain(
      'about Greater Milltown is to go on',
    );
    // Neither clause is a city's or a community's.
    const city = buildFactsCheckPrompt({ name: 'Milltown', state: 'GA' }, [], 'city');
    expect(city).not.toContain('worked rightly');
    expect(city).not.toContain('turn it round');
  });
});

describe('factsToCheck', () => {
  it('asks about the facts a page may print, not the ones already off it', () => {
    const rows = [row('One'), row('Two', { left_out: 'rule' }), row('Three')];
    expect(factsToCheck(rows).map(({ id, row: r }) => [id, r.line])).toEqual([
      ['f1', 'One'],
      ['f2', 'Three'],
    ]);
  });
});

describe('checkedFacts', () => {
  it('puts one right in a buyer’s words, takes out what its page does not say, and leaves the rest', () => {
    const rows = [
      row('Work has begun on the road'),
      row('A park is next door'),
      row('Trains pass'),
      row('Dues rise'),
    ];
    const held = checkedFacts(
      rows,
      factsToCheck(rows),
      answer(
        { id: 'f1', verdict: 'fix', line: 'Road work is planned', why: 'Due to start in 2027.' },
        { id: 'f2', verdict: 'drop', wrong: 'another town' },
        { id: 'f3', verdict: 'closed' },
        { id: 'f4', verdict: 'ok' },
      ),
    );
    expect(held).toMatchObject({ fixed: 1, dropped: 1, closed: 1 });
    expect(held.rows.map((r) => [r.line, r.plain_line, r.plain_why])).toEqual([
      ['Work has begun on the road', 'Road work is planned', 'Due to start in 2027.'],
      ['Trains pass', 'Trains pass', 'It says so.'],
      ['Dues rise', 'Dues rise', 'It says so.'],
    ]);
  });

  it('does not take a correction that would not fit a row of the phone', () => {
    const rows = [row('Work has begun on the road')];
    const held = checkedFacts(
      rows,
      factsToCheck(rows),
      answer({
        id: 'f1',
        verdict: 'fix',
        line: 'x'.repeat(OWN_LINE_PRINTED_MAX + 1),
        why: 'Too long a line.',
      }),
    );
    expect(held.fixed).toBe(0);
    expect(held.rows[0]?.plain_line).toBe('Work has begun on the road');
  });

  it('throws on an answer with no verdict in it, and passes an answer with nothing to check', () => {
    const rows = [row('One')];
    expect(() => checkedFacts(rows, factsToCheck(rows), 'I could not open the pages.')).toThrow(
      /no verdict/,
    );
    expect(checkedFacts([], [], '')).toEqual({ rows: [], fixed: 0, dropped: 0, closed: 0 });
  });
});
