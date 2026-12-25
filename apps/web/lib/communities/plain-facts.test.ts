import { describe, expect, it } from 'vitest';
import type { OwnLines } from './own-lines';
import { type FactsToPlain, factsKey, inPlainWords } from './plain-facts';

const fact = (line: string, why = 'One plain sentence.', source = 'https://example-hoa.org') => ({
  line,
  why,
  source,
});
const place = (slug: string, lines: Partial<OwnLines>): FactsToPlain => ({
  slug,
  name: slug,
  lines: { good: [], watch: [], ...lines },
});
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

const LAKE = place('lake', {
  good: [fact('Private 200-acre lake')],
  watch: [fact('Rentals capped at 15 lots'), fact('Extra access cards cost money')],
});

describe('inPlainWords', () => {
  it('keeps the reworded line with the page it came from, and drops what is not worth one', async () => {
    const { ask } = says(
      [
        {
          id: 'lake/good/0',
          keep: true,
          side: 'good',
          line: 'Sail on a private lake',
          why: 'It covers 200 acres.',
        },
        {
          id: 'lake/watch/0',
          keep: true,
          side: 'watch',
          line: "You can't rent it out the first year",
          why: 'Only 15 homes can be rented out.',
        },
        { id: 'lake/watch/1', keep: false, reason: 'key cards rarely matter' },
      ],
      [
        { id: 'lake/good/0', verdict: 'ok' },
        {
          id: 'lake/watch/0',
          verdict: 'fix',
          line: 'Only 15 homes can be rented out',
          why: 'You need a permit from the HOA.',
        },
      ],
    );
    expect((await inPlainWords([LAKE], ask)).get('lake')).toEqual({
      good: [fact('Sail on a private lake', 'It covers 200 acres.')],
      watch: [fact('Only 15 homes can be rented out', 'You need a permit from the HOA.')],
    });
  });

  it('drops what the check drops, and moves a fact that was on the wrong side', async () => {
    const { ask } = says(
      [
        {
          id: 'a/watch/0',
          keep: true,
          side: 'good',
          line: 'You can skip the dues',
          why: 'Joining is optional.',
        },
        {
          id: 'a/watch/1',
          keep: true,
          side: 'watch',
          line: 'The road is loud',
          why: 'It has four lanes.',
        },
      ],
      [
        { id: 'a/watch/0', verdict: 'ok' },
        { id: 'a/watch/1', verdict: 'drop', wrong: 'the source does not say loud' },
      ],
    );
    const a = place('a', { watch: [fact('Voluntary dues'), fact('Four-lane road at edge')] });
    expect((await inPlainWords([a], ask)).get('a')).toEqual({
      good: [fact('You can skip the dues', 'Joining is optional.')],
      watch: [],
    });
  });

  it('says a community had nothing worth a line, and does not ask for a check of nothing', async () => {
    const { ask, prompts } = says([{ id: 'a/good/0', keep: false, reason: 'an egg hunt' }]);
    const said = await inPlainWords([place('a', { good: [fact('Annual egg hunt')] })], ask);
    expect(said.get('a')).toEqual({ good: [], watch: [] });
    expect(prompts).toHaveLength(1);
  });

  it('leaves out a community whose facts were not all answered by both runs', async () => {
    const two = [
      place('a', { good: [fact('One'), fact('Two')] }),
      place('b', { good: [fact('Three')] }),
      place('c', { good: [fact('Four')] }),
    ];
    const { ask } = says(
      [
        { id: 'a/good/0', keep: true, side: 'good', line: 'One', why: 'One.' },
        { id: 'b/good/0', keep: true, side: 'good', line: 'Three', why: 'Three.' },
        { id: 'c/good/0', keep: true, side: 'good', line: 'Four', why: 'Four.' },
      ],
      [
        { id: 'a/good/0', verdict: 'ok' },
        { id: 'c/good/0', verdict: 'ok' },
      ],
    );
    expect([...(await inPlainWords(two, ask)).keys()]).toEqual(['c']);
    expect(await inPlainWords(two, says('no JSON here').ask)).toEqual(new Map());
  });

  it('holds the reworded lines to the rules for a line, a playground in one apart', async () => {
    const a = place('a', { good: [fact('Bell-Boles Park next door'), fact('Quiet streets')] });
    const { ask } = says(
      [
        {
          id: 'a/good/0',
          keep: true,
          side: 'good',
          line: 'Walk to a park with a playground',
          why: 'It is 0.3 miles away.',
        },
        {
          id: 'a/good/1',
          keep: true,
          side: 'good',
          line: 'Walk on safe streets',
          why: 'Few cars.',
        },
      ],
      [
        { id: 'a/good/0', verdict: 'ok' },
        { id: 'a/good/1', verdict: 'ok' },
      ],
    );
    expect((await inPlainWords([a], ask)).get('a')?.good.map((g) => g.line)).toEqual([
      'Walk to a park with a playground',
    ]);
  });
});

describe('factsKey', () => {
  it('changes with the lines and the name, not with the slug', () => {
    const key = factsKey(LAKE);
    expect(factsKey({ ...LAKE, slug: 'other' } as FactsToPlain)).toBe(key);
    expect(factsKey({ ...LAKE, name: 'Other' })).not.toBe(key);
    expect(factsKey({ ...LAKE, lines: { ...LAKE.lines, watch: [] } })).not.toBe(key);
  });
});
