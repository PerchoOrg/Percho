import { describe, expect, it } from 'vitest';
import { type FoundFact, answerId, foundFacts, wordFacts } from './plain-facts';

const fact = (
  line: string,
  side: FoundFact['side'] = 'good',
  source = 'https://example-hoa.org',
): FoundFact => ({ side, place: 0, line, why: 'One plain sentence.', source });
const all = (...facts: FoundFact[]) =>
  facts.map((f, i) => ({ id: `f${i + 1}`, neighbourhood: 'Lake', fact: f }));
/** Answers the two runs in turn. */
const says = (...answers: unknown[]) => {
  const prompts: string[] = [];
  const ask = async (prompt: string) => {
    prompts.push(prompt);
    const next = answers.shift();
    return typeof next === 'string' ? next : JSON.stringify({ facts: next });
  };
  return { ask, prompts };
};

describe('foundFacts', () => {
  it('keeps every fact that says something and names its page, in its place', () => {
    expect(
      foundFacts({
        good: [{ line: 'A lake', why: 'It is private.', source: 'https://a.org' }, { line: 'x' }],
        watch: [{ line: 'One gate', why: 'On Bell Road.', source: 'https://a.org' }],
      }),
    ).toEqual([
      { side: 'good', place: 0, line: 'A lake', why: 'It is private.', source: 'https://a.org' },
      { side: 'watch', place: 0, line: 'One gate', why: 'On Bell Road.', source: 'https://a.org' },
    ]);
    expect(foundFacts({})).toEqual([]);
  });

  it('knows an answer again when its keys come back in another order', () => {
    const a = foundFacts({ good: [{ line: 'A lake', why: 'w', source: 's' }] });
    const b = foundFacts({ good: [{ why: 'w', source: 's', line: 'A lake' }] });
    expect(answerId(a)).toBe(answerId(b));
    expect(answerId(a)).not.toBe(
      answerId(foundFacts({ watch: [{ line: 'A lake', why: 'w', source: 's' }] })),
    );
  });
});

describe('wordFacts', () => {
  it('words every fact, and marks the one that is off the page instead of losing it', async () => {
    const { ask } = says(
      [
        {
          id: 'f1',
          side: 'good',
          line: 'Sail on a private lake',
          why: 'It covers 200 acres.',
          off: '',
        },
        {
          id: 'f2',
          side: 'watch',
          line: 'You pay dues four times a year',
          why: 'In January.',
          off: 'means nothing',
        },
        { id: 'f3', side: 'good', line: 'You can skip the dues', why: 'Joining is optional.' },
      ],
      [
        {
          id: 'f1',
          verdict: 'fix',
          line: 'Sail on a private 200-acre lake',
          why: 'For homeowners.',
        },
        { id: 'f2', verdict: 'ok' },
        { id: 'f3', verdict: 'unclear', wrong: 'some homes only' },
      ],
    );
    const words = await wordFacts(
      all(
        fact('Private 200-acre lake'),
        fact('Quarterly dues', 'watch'),
        fact('Voluntary dues', 'watch'),
      ),
      ask,
    );
    expect(Object.fromEntries(words)).toEqual({
      f1: {
        plain_side: 'good',
        plain_line: 'Sail on a private 200-acre lake',
        plain_why: 'For homeowners.',
        left_out: null,
      },
      f2: {
        plain_side: 'watch',
        plain_line: 'You pay dues four times a year',
        plain_why: 'In January.',
        left_out: 'means nothing',
      },
      f3: {
        plain_side: 'good',
        plain_line: 'You can skip the dues',
        plain_why: 'Joining is optional.',
        left_out: 'unclear',
      },
    });
  });

  it('does not ask for one the rules refuse as found, and refuses one as worded', async () => {
    const { ask, prompts } = says(
      [{ id: 'f2', side: 'good', line: 'Walk on safe streets', why: 'Few cars.' }],
      [{ id: 'f2', verdict: 'ok' }],
    );
    const words = await wordFacts(
      all(fact('A lake', 'good', 'https://www.zillow.com/x'), fact('Quiet streets')),
      ask,
    );
    expect(words.get('f1')?.left_out).toBe('rule');
    expect(words.get('f2')).toMatchObject({ plain_line: 'Walk on safe streets', left_out: 'rule' });
    expect(prompts[0]).not.toContain('A lake');
  });

  it('asks for a line longer than a row: it is as it was found', async () => {
    const long = 'Exterior changes always need approval from the board before work begins';
    const { ask, prompts } = says([], []);
    await wordFacts(all(fact(long, 'watch')), ask);
    expect(prompts[0]).toContain(long);
  });

  it('leaves out one not answered by both runs, for another time', async () => {
    const one = { side: 'good', line: 'One', why: 'One.' };
    const { ask } = says(
      [
        { id: 'f1', ...one },
        { id: 'f2', ...one },
      ],
      [{ id: 'f2', verdict: 'ok' }],
    );
    expect([
      ...(await wordFacts(all(fact('One'), fact('Two'), fact('Three')), ask)).keys(),
    ]).toEqual(['f2']);
    expect(await wordFacts(all(fact('One')), says('no JSON here').ask)).toEqual(new Map());
  });
});
