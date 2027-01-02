import { describe, expect, it } from 'vitest';
import { type NearRow, nearestOf, withMapped } from './nearest';

const row = (name: string, primaryType: string | null, distanceM: number | null, more = {}) =>
  ({
    name,
    primaryType,
    types: null,
    distanceM,
    bucket: 'daily_errands',
    status: 'approved',
    ...more,
  }) satisfies NearRow;

describe('nearestOf', () => {
  it('names the nearest grocery and the nearest park, groceries first', () => {
    expect(
      nearestOf([
        row('Webb Bridge Park', 'park', 1770),
        row('Publix Super Market at Abbotts Village at Ocee', 'supermarket', 1127),
        row('ALDI', 'supermarket', 2736),
        row('Union Hill Park', 'city_park', 322),
      ]),
    ).toEqual([
      { kind: 'groceries', name: 'Publix Super Market at Abbotts Village at Ocee', miles: 0.7 },
      { kind: 'park', name: 'Union Hill Park', miles: 0.2 },
    ]);
  });

  it('takes a grocery chain filed as a grocery store, and not a deli filed the same', () => {
    expect(
      nearestOf([row('Il Bottegone', 'grocery_store', 1900), row('Kroger', 'grocery_store', 2250)]),
    ).toEqual([{ kind: 'groceries', name: 'Kroger', miles: 1.4 }]);
  });

  it('does not count a dog run or a playground as the park', () => {
    expect(
      nearestOf([
        row('Newtown Dream Dog Park', 'dog_park', 800),
        row('Play Lot', 'playground', 300),
      ]),
    ).toEqual([]);
  });

  it("leaves out the community's own, the rejected, the closed, the unmeasured and the far", () => {
    expect(
      nearestOf([
        row('Windward Park', 'park', 400, { bucket: 'amenities' }),
        row('Pocket Park', 'park', 90),
        row('Old Park', 'park', 500, { status: 'rejected' }),
        row('Shut Market', 'supermarket', 600, { businessStatus: 'CLOSED_PERMANENTLY' }),
        row('Somewhere Market', 'supermarket', null),
        row('Far Market', 'supermarket', 20000),
      ]),
    ).toEqual([]);
  });
});

describe('withMapped', () => {
  const at = { lat: 34, lng: -84 };
  /** About `miles` north of the community. */
  const north = (name: string, miles: number) => ({ name, lat: 34 + miles / 69.1, lng: -84 });
  const map = [
    { kind: 'Groceries', places: [north('Kroger', 2), north('Publix', 1)] },
    { kind: 'Pharmacy', places: [north('CVS Pharmacy', 3)] },
    { kind: 'Park', places: [north('Entrance Green', 0.05), north('Town Park', 4)] },
    { kind: 'Library', places: [north('County Library', 12)] },
  ];

  it('takes the nearest on the map of each kind, not its own ground nor one too far', () => {
    expect(withMapped([], map, at)).toEqual([
      { kind: 'groceries', name: 'Publix', miles: 1 },
      { kind: 'pharmacy', name: 'CVS Pharmacy', miles: 3 },
      { kind: 'park', name: 'Town Park', miles: 4 },
    ]);
  });

  it('keeps what research found', () => {
    const found = [{ kind: 'park' as const, name: 'Webb Bridge Park', miles: 1.1 }];
    expect(withMapped(found, map, at)[2]).toEqual(found[0]);
  });
});
