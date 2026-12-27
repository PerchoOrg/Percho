import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => ({ createUncachedServiceClient: () => ({}) }));
vi.mock('@/lib/poi/poi-actions-core', () => ({ fetchPhotosForPoi: async () => ({}) }));
vi.mock('@/lib/poi/find-places', () => ({ findPlaces: async () => [] }));
const { aroundNames, namesToFind, pickAround } = await import('./around');

const center = { lat: 34.1069, lng: -84.2628 };
const place = (id: string, primaryType: string, extra: Record<string, unknown> = {}) => ({
  id,
  displayName: { text: `Place ${id}` },
  primaryType,
  types: [primaryType],
  location: { latitude: 34.11, longitude: -84.27 },
  rating: 4.6,
  userRatingCount: 500,
  photos: [{ name: 'p' }],
  businessStatus: 'OPERATIONAL',
  ...extra,
});

describe('pickAround', () => {
  it('takes what research named, whatever its rating, in its order', () => {
    const picks = pickAround(
      [
        place('a', 'supermarket'),
        place('b', 'restaurant', { rating: 3.8, userRatingCount: 12 }),
        place('c', 'park', { photos: [] }),
        place('d', 'cafe'),
        place('e', 'gym', { location: { latitude: 34.3, longitude: -84.27 } }),
        place('f', 'restaurant', { businessStatus: 'CLOSED_PERMANENTLY' }),
        place('g', 'hotel', { types: ['hotel', 'gym'] }),
        place('a', 'supermarket'),
      ] as never,
      { center, have: new Set(['d']) },
    );
    expect(picks.map((p) => [p.place.id, p.kind])).toEqual([
      ['a', 'errands'],
      ['b', 'eat'],
    ]);
  });

  it('adds every one of a kind: nothing is held to six', () => {
    const many = Array.from({ length: 9 }, (_, i) => place(`r${i}`, 'restaurant'));
    expect(pickAround(many as never, { center, have: new Set() })).toHaveLength(9);
  });
});

describe('what research named for the page', () => {
  it('reads the names of the page list, once each, as written', () => {
    const agents = {
      a: {
        parsed: {
          pois: [{ name: 'Wills Park' }],
          around: [{ name: ' Publix ' }, { name: 'H Mart' }],
        },
      },
      b: { parsed: { around: [{ name: 'publix' }, {}, null] } },
      c: null,
    };
    expect(aroundNames(agents)).toEqual(['Publix', 'H Mart']);
  });

  it('looks up only the names the community links no place for', () => {
    expect(
      namesToFind(
        ['Publix', 'H Mart', 'Big Creek Greenway'],
        [
          { poiId: '1', name: 'Publix Super Market at Bethany Village' },
          { poiId: '2', name: 'Big Creek Greenway' },
        ],
      ),
    ).toEqual(['H Mart']);
  });
});
