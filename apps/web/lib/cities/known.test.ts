import { describe, expect, it } from 'vitest';
import { KNOWN_MAX, parseKnownPlaces } from './known';

describe('parseKnownPlaces', () => {
  it('reads names and their sentence out of a fenced answer', () => {
    expect(
      parseKnownPlaces(
        '```json\n{"known":[{"name":" Catch Air ","kind":"do","highlight":"Indoor play  park for small children."},{"name":"Sugo","kind":"eat"}]}\n```',
      ),
    ).toEqual([
      { name: 'Catch Air', highlight: 'Indoor play park for small children.' },
      { name: 'Sugo', highlight: null },
    ]);
  });

  it('reads the list off a parsed research answer, once per name, and stops at the cap', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ name: `Place ${i}`, highlight: 'x' }));
    expect(parseKnownPlaces({ known: [...many, { name: 'place 0' }] })).toHaveLength(KNOWN_MAX);
    expect(
      parseKnownPlaces({ known: [{ name: 'A' }, { name: 'a' }, { highlight: 'no name' }, null] }),
    ).toEqual([{ name: 'A', highlight: null }]);
  });

  it('keeps no sentence that runs past a line, and nothing from an answer that is not one', () => {
    expect(parseKnownPlaces({ known: [{ name: 'A', highlight: 'x'.repeat(200) }] })).toEqual([
      { name: 'A', highlight: null },
    ]);
    expect(parseKnownPlaces('sorry')).toEqual([]);
    expect(parseKnownPlaces({ pois: [] })).toEqual([]);
    expect(parseKnownPlaces(null)).toEqual([]);
  });
});
