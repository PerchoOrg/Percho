import { describe, expect, it } from 'vitest';
import {
  EVERYDAY,
  covers,
  namedPoint,
  rampsOf,
  roadName,
  takesEmergencies,
  within,
} from './osm-region';

const area = { s: 30, w: -86, n: 36, e: -80 };

describe('covers', () => {
  it('is the file only when all of what is asked for is inside it', () => {
    expect(covers(area, { s: 33.4, w: -84.3, n: 33.9, e: -83.8 })).toBe(true);
    // Charlotte, NC: the box around it runs past the eastern edge.
    expect(covers(area, { s: 35.0, w: -81.1, n: 35.5, e: -79.9 })).toBe(false);
  });
});

describe('within', () => {
  it('keeps the points inside the box', () => {
    const inside = { lat: 33.7, lng: -84.1 };
    expect(
      within([inside, { lat: 32.1, lng: -81.1 }], { s: 33.4, w: -84.3, n: 33.9, e: -83.8 }),
    ).toEqual([inside]);
  });
});

describe('namedPoint', () => {
  it('keeps an https website and leaves out what is not one name', () => {
    expect(namedPoint({ name: ' Publix ', website: 'https://publix.com' }, 1, 2)).toEqual({
      name: 'Publix',
      lat: 1,
      lng: 2,
      site: 'https://publix.com',
    });
    expect(namedPoint({ name: 'CVS', website: 'http://cvs.com' }, 1, 2)).toEqual({
      name: 'CVS',
      lat: 1,
      lng: 2,
    });
    expect(namedPoint({ name: 'Abbotts Bridge Unit;CRNRA' }, 1, 2)).toBeNull();
    expect(namedPoint({ name: null }, 1, 2)).toBeNull();
  });
});

describe('EVERYDAY', () => {
  const kindsOf = (tags: Record<string, string>) =>
    EVERYDAY.filter((k) => k.is(tags)).map((k) => k.kind);

  it("takes a chain's store and a household's warehouse club, not a butcher or a supplier", () => {
    expect(kindsOf({ shop: 'supermarket', brand: 'Kroger' })).toEqual(['Groceries']);
    expect(kindsOf({ shop: 'supermarket', name: 'The Meat Counter' })).toEqual([]);
    expect(kindsOf({ shop: 'wholesale', name: 'Costco' })).toEqual(['Wholesale']);
    expect(kindsOf({ shop: 'wholesale', name: 'Restaurant Depot' })).toEqual([]);
  });
});

describe('roadName', () => {
  it('names interstates, GA-400 and GA-316, and nothing else', () => {
    expect(roadName('I 985;US 23')).toBe('I-985');
    expect(roadName('US 19;GA 400')).toBe('GA-400');
    expect(roadName('GA 141')).toBeNull();
  });
});

describe('takesEmergencies', () => {
  it('counts a general hospital without the tag, not a rehabilitation or long-term one', () => {
    expect(takesEmergencies({ emergency: 'yes' })).toBe(true);
    expect(takesEmergencies({ emergency: 'no', healthcare: 'hospital' })).toBe(false);
    expect(
      takesEmergencies({ emergency: null, healthcare: 'hospital', name: 'Northside Duluth' }),
    ).toBe(true);
    expect(takesEmergencies({ healthcare: 'hospital', name: 'Emory Rehabilitation' })).toBe(false);
    expect(
      takesEmergencies({
        healthcare: 'hospital',
        name: 'Select Specialty Hospital - Midtown Atlanta',
      }),
    ).toBe(false);
    expect(
      takesEmergencies({ healthcare: 'hospital', 'healthcare:speciality': 'psychiatry' }),
    ).toBe(false);
  });
});

describe('rampsOf', () => {
  const i85 = {
    ref: 'I 85',
    points: [
      [-84.1, 33.9],
      [-84.0, 34.0],
      [-83.9, 34.1],
    ],
  } as const;

  it('is where a link ends on a highway, not where an exit leaves it', () => {
    const on = {
      ref: null,
      points: [
        [-84.02, 33.98],
        [-84.0, 34.0],
      ],
    } as const;
    const off = {
      ref: null,
      points: [
        [-84.0, 34.0],
        [-83.98, 34.02],
      ],
    } as const;
    expect(rampsOf([on, off], [i85])).toEqual([{ lat: 34.0, lng: -84.0, road: 'I-85' }]);
  });

  it('leaves out a freeway stretch nobody calls the highway', () => {
    const on = { ref: null, points: [[-84.0, 34.0]] } as const;
    expect(rampsOf([on], [{ ...i85, ref: 'GA 141' }])).toEqual([]);
  });
});
