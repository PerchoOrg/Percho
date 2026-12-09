import { jsonIn } from '@/lib/cities/ask';
import { describe, expect, it } from 'vitest';
import { figuresIn, unknownFigures } from './city-script';

describe('figuresIn', () => {
  it('reads figures with their separators closed, and skips single digits', () => {
    expect(figuresIn('$567,100 in 2024, 1.7× the state, #3')).toEqual(['567100', '2024', '1.7']);
  });
});

describe('unknownFigures', () => {
  const facts = {
    stats: [{ value: '92,833' }],
    history: [{ year: '1854' }],
    compare: { city: { display: '$567,100' } },
  };
  it('passes figures the facts hold, in a line or on a callout', () => {
    expect(
      unknownFigures(
        [
          {
            say: 'Roswell was incorporated in 1854.',
            shots: [{ photo: 'aaaaaaaa', callout: { big: '92,833', label: 'residents' } }],
          },
        ],
        facts,
      ),
    ).toEqual([]);
  });
  it('names a figure the facts do not hold', () => {
    expect(unknownFigures([{ say: 'Founded in 1836, it has 95,000 people.' }], facts)).toEqual([
      'line 1 states 1836, which is not in the facts',
      'line 1 states 95000, which is not in the facts',
    ]);
  });
});

describe('jsonIn', () => {
  it('finds the object in a fenced or a bare answer', () => {
    expect(jsonIn('Here it is:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(jsonIn('{"a":{"b":2}} trailing')).toEqual({ a: { b: 2 } });
    expect(jsonIn('no object')).toBeNull();
  });
});
