import { describe, expect, it } from 'vitest';
import { type NearRow, nearestOf } from './nearest';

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
