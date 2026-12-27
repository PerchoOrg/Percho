import { beforeEach, describe, expect, it, vi } from 'vitest';

const askWords = vi.fn();
vi.mock('@/lib/ai/words', () => ({ askWords }));
const { knownLines, lineFault, parseLines, writePlaceLines } = await import('./place-lines');

const park = {
  id: 'uuid-park',
  name: 'Webb Bridge Park',
  type: 'park',
  known: ['A fenced dog run.'],
};
const mill = { id: 'uuid-mill', name: 'Family Mill', type: 'park', known: ['A mill waterfall.'] };
const ok = (o: object) => ({ ok: true, text: JSON.stringify(o) });

describe('lineFault', () => {
  it('passes a sentence of something to do, and an empty one', () => {
    expect(lineFault('Let your dog loose in the fenced dog run.', park)).toBeNull();
    expect(lineFault('', park)).toBeNull();
    // The place's own name may hold a word the rules do not allow.
    expect(lineFault('Walk to the falls at Family Mill.', mill)).toBeNull();
  });
  it('names what is wrong', () => {
    expect(lineFault('This park has a dog run.', park)).toContain('verb');
    expect(lineFault('Bring the kids to the playground.', park)).toContain('kids');
    expect(lineFault('Shop here, 4.5 from 200 reviews.', park)).toContain('rating');
    expect(lineFault(Array(17).fill('walk').join(' '), park)).toContain('17 words');
  });
});

it('knownLines drops scores and repeats', () => {
  expect(
    knownLines(['A dog run.', null, 'Well regarded nearby: 4.5 from 281 reviews', ' A dog run. ']),
  ).toEqual(['A dog run.']);
});

it('parseLines keeps strings only', () => {
  expect(parseLines('Here: {"p1": " Walk  the trail. ", "p2": 3}')).toEqual({
    p1: 'Walk the trail.',
  });
  expect(parseLines('no')).toEqual({});
});

describe('writePlaceLines', () => {
  beforeEach(() => askWords.mockReset());

  it('asks once more for a line that broke a rule, and empties what the check says is made up', async () => {
    askWords
      .mockResolvedValueOnce(ok({ p1: 'This park has a dog run.', p2: 'Swim in the mill pond.' }))
      .mockResolvedValueOnce(ok({ p1: 'Let your dog loose in the fenced dog run.' }))
      .mockResolvedValueOnce(ok({ p2: 'a pond to swim in' }));
    const { lines, refused } = await writePlaceLines([park, mill], 'Windward');
    expect(lines.get('uuid-park')).toBe('Let your dog loose in the fenced dog run.');
    expect(lines.get('uuid-mill')).toBe('');
    expect(refused).toEqual([expect.objectContaining({ name: 'Family Mill' })]);
  });

  it('leaves a place out when nobody answered, or nobody checked', async () => {
    askWords.mockResolvedValue({ ok: false, text: '', error: 'spent' });
    expect((await writePlaceLines([park], 'Windward')).lines.size).toBe(0);
    askWords.mockReset();
    askWords
      .mockResolvedValueOnce(ok({ p1: 'Let your dog loose in the fenced dog run.' }))
      .mockResolvedValueOnce({ ok: false, text: '', error: 'spent' });
    expect((await writePlaceLines([park], 'Windward')).lines.size).toBe(0);
  });
});
