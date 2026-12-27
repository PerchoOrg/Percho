import { describe, expect, it } from 'vitest';
import { namedPlaces, researchNames } from './named';

describe('researchNames', () => {
  it('reads a community’s film list, then what is around it, once each', () => {
    const agents = {
      gemini_a: {
        parsed: {
          around: [{ name: 'Publix' }, { name: 'Town Green' }],
          pois: [{ name: 'Town Green' }, { name: 'Rumi’s Kitchen' }],
        },
      },
    };
    expect(researchNames(agents)).toEqual(['town green', 'rumi s kitchen', 'publix']);
  });

  it('reads what a city is known for first, and an older city’s `pois`', () => {
    expect(
      researchNames({
        gemini_a: {
          parsed: { highlights: [{ name: 'City Hall' }], known: [{ name: 'Lake Lanier' }] },
        },
      }),
    ).toEqual(['lake lanier', 'city hall']);
    expect(
      researchNames({ gemini_a: { parsed: { pois: [{ name: 'Town Center Park' }] } } }),
    ).toEqual(['town center park']);
  });

  it('is empty for a run without an answer', () => {
    for (const agents of [undefined, null, {}, { gemini_a: null }, { gemini_a: { parsed: 'x' } }]) {
      expect(researchNames(agents)).toEqual([]);
    }
  });
});

describe('namedPlaces', () => {
  const at = (names: string[], ...places: string[]) =>
    Object.fromEntries(
      namedPlaces(
        names,
        places.map((name) => ({ poiId: name, name })),
      ),
    );

  it('finds a place by its name, or by whole words one begins the other with', () => {
    expect(
      at(['publix', 'newtown park', 'aldi'], 'ALDI', 'Newtown', 'Publix Super Market at Bethany'),
    ).toEqual({ ALDI: 2, Newtown: 1, 'Publix Super Market at Bethany': 0 });
    expect(at(['park'], 'Parkway Diner', 'Kroger')).toEqual({});
  });

  it('takes one place for a name: the one called that, else the first that fits', () => {
    expect(at(['rabbit hill park'], 'Rabbit Hill Park - Football', 'Rabbit Hill Park')).toEqual({
      'Rabbit Hill Park': 0,
    });
    expect(at(['publix'], 'Publix at Medlock', 'Publix at Shakerag')).toEqual({
      'Publix at Medlock': 0,
    });
  });

  it('keeps a place research names twice where it was named first', () => {
    expect(at(['avalon', 'avalon alpharetta'], 'Avalon')).toEqual({ Avalon: 0 });
  });
});
