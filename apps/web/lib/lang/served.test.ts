import { tx } from '@percho/shared/lang-tx';
import { describe, expect, it } from 'vitest';
import { wordsServed } from './served';

const row = (source: string, text: string) => ({ kind: 'line', source, value: { text } });

describe('wordsServed', () => {
  it('is found by the phone whatever the quotes and dashes the English was typed with', () => {
    const source = 'The city’s “old town” is a 10‑minute walk';
    const words = wordsServed([row(source, '走 10 分钟到老城')]);
    expect(tx(source, 'zh', words)).toBe('走 10 分钟到老城');
    expect(tx('The city\'s "old town" is a 10-minute walk', 'zh', words)).toBe('走 10 分钟到老城');
  });

  it('leaves out a film and an answer that cannot be read', () => {
    expect(
      wordsServed([
        { kind: 'film', source: 'A film', value: [[0, 0, '一部片子']] },
        { kind: 'line', source: 'A line', value: {} },
      ]),
    ).toEqual({});
  });
});
