import { BREAK, fillLines, lineEm } from '@percho/shared/subtitle-lines';
import { describe, expect, it } from 'vitest';
import { breakable, sentenceStarts, sentencesOf } from './sentences';

const MAX = 19;
const plain = (s: string) => s.replaceAll(BREAK, '');

describe('sentenceStarts', () => {
  it('finds the line each sentence of the script starts on', () => {
    expect(
      sentenceStarts(
        [
          'Old Town Suwanee pairs',
          'blue basketball courts',
          'Outdoor picnic tables sit',
          'the court',
        ],
        [
          'Old Town Suwanee pairs blue basketball courts. Outdoor picnic tables sit beside the court.',
        ],
      ),
    ).toEqual([0, 2]);
  });

  it('finds one that starts with a figure by how the one before it ends', () => {
    expect(
      sentenceStarts(
        ['The lake is a short', 'walk away', '22 minutes to Buckhead'],
        ['The lake is a short walk away. Twenty-two minutes to Buckhead.'],
      ),
    ).toEqual([0, 2]);
  });

  it('keeps every line apart when there is no script', () => {
    expect(sentenceStarts(['a', 'b'], [])).toEqual([0, 1]);
  });
});

describe('sentencesOf', () => {
  it('gathers the lines of one sentence, a line standing for several among them', () => {
    const subs = [0, 1, 2].map((i) => ({ from: i / 10, to: (i + 1) / 10, text: `${i}` }));
    expect(
      sentencesOf(
        subs,
        [
          [0, 1, 'uno'],
          [2, 2, 'dos'],
        ],
        [0, 2],
        'es',
      ),
    ).toEqual(
      [[[0, 0.2, 'uno']], [[0.2, 0.3, 'dos']]]
        .map((s) => s.map((l) => [...l]))
        .map((s) =>
          s.map((l) => [expect.closeTo(l[0] as number), expect.closeTo(l[1] as number), l[2]]),
        ),
    );
  });
});

describe('breakable', () => {
  it('marks where Chinese may be broken, and leaves names whole', () => {
    const said = breakable('George Pierce Park 的木栈道');
    expect(plain(said)).toBe('George Pierce Park 的木栈道');
    expect(said).toContain('George Pierce Park');
    expect(breakable('照亮多层广场').split(BREAK)).not.toContain('层广场');
  });
});

describe('fillLines', () => {
  const lay = (texts: string[], spoken = true) =>
    fillLines(
      texts.map((t, i) => [i / 10, (i + 1) / 10, t]),
      lineEm,
      MAX,
      spoken,
    );

  it('fills a line to the width and never past it', () => {
    const lines = lay([
      'Old Town Suwanee combina',
      'canchas de básquetbol azules',
      'y pabellones en el césped',
    ]);
    for (const [, , text] of lines) expect(lineEm(text)).toBeLessThanOrEqual(MAX);
    for (const [, , text] of lines.slice(0, -1)) expect(lineEm(text) / MAX).toBeGreaterThan(0.6);
    expect(lines.map((l) => l[2]).join(' ')).toBe(
      'Old Town Suwanee combina canchas de básquetbol azules y pabellones en el césped',
    );
  });

  it('keeps a figure with what it counts, or with the name before it', () => {
    const [a, b] = lay([
      'Roberts Elementary School is 1.9',
      'miles North Gwinnett Middle 2.0',
      'North Gwinnett High 2.3',
    ]);
    expect(a?.[2]).not.toMatch(/1\.9$/);
    expect(b?.[2]).toMatch(/2\.0$/);
  });

  it('runs on without a gap, from the sentence’s first moment to its last', () => {
    for (const spoken of [true, false]) {
      const lines = lay(
        ['Settles Bridge Park has fenced', 'dog yards and gravel trails', 'through quiet woods'],
        spoken,
      );
      expect(lines[0]?.[0]).toBe(0);
      expect(lines.at(-1)?.[1]).toBeCloseTo(0.3);
      for (const [i, l] of lines.slice(1).entries()) expect(l[0]).toBeCloseTo(lines[i]?.[1] ?? -1);
    }
  });

  it('says nothing of an empty sentence', () => {
    expect(fillLines([], lineEm, MAX, true)).toEqual([]);
  });
});
