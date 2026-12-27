import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => ({ createUncachedServiceClient: () => ({}) }));
vi.mock('@/lib/poi/poi-actions-core', () => ({ fetchPhotosForPoi: async () => ({}) }));
vi.mock('@/lib/poi/find-places', () => ({ findPlaces: async () => [] }));
const { aroundNames, namesToFind, pickAround, searchesNeeded } = await import('./around');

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
  it('takes well-regarded places with a photo that the community does not have', () => {
    const picks = pickAround(
      [
        place('a', 'supermarket'),
        place('b', 'restaurant', { rating: 3.9 }),
        place('c', 'park', { photos: [] }),
        place('d', 'cafe'),
        place('e', 'gym', { location: { latitude: 34.3, longitude: -84.27 } }),
      ] as never,
      { center, have: new Set(['d']), haveByKind: new Map() },
    );
    expect(picks.map((p) => [p.place.id, p.kind])).toEqual([['a', 'errands']]);
  });

  it('stops a kind at six, counting what the page already shows', () => {
    const many = Array.from({ length: 5 }, (_, i) => place(`r${i}`, 'restaurant'));
    const picks = pickAround(many as never, {
      center,
      have: new Set(),
      haveByKind: new Map([['eat', 3]]),
    });
    expect(picks).toHaveLength(3);
  });
});

describe('what research named for the page', () => {
  it('is added whatever its rating, ahead of the map search, and counts toward its kind', () => {
    const picks = pickAround(
      Array.from({ length: 8 }, (_, i) => place(`r${i}`, 'restaurant')) as never,
      {
        center,
        have: new Set(['linked']),
        haveByKind: new Map(),
        named: [
          place('n1', 'restaurant', { rating: 3.8, userRatingCount: 12 }),
          place('linked', 'supermarket'),
          place('n2', 'park', { photos: [] }),
          place('r0', 'restaurant'),
        ] as never,
      },
    );
    expect(picks.filter((p) => p.named).map((p) => p.place.id)).toEqual(['n1', 'r0']);
    // Six of a kind: the two named and four of the map's, none twice.
    expect(picks.map((p) => p.place.id)).toEqual(['n1', 'r0', 'r1', 'r2', 'r3', 'r4']);
  });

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

describe('searchesNeeded', () => {
  it('searches every kind when the library holds nothing', () => {
    expect(searchesNeeded([]).map((x) => x.kind)).toEqual([
      'errands',
      'eat',
      'shop',
      'outdoors',
      'do',
    ]);
  });

  it('skips a kind the library already fills', () => {
    const six = (kind: string) =>
      Array.from({ length: 6 }, (_, i) => ({
        place: place(`${kind}${i}`, 'park'),
        kind,
        bucket: 'outdoor',
        distanceM: 100,
      })) as unknown as Parameters<typeof searchesNeeded>[0];
    expect(searchesNeeded([...six('eat'), ...six('outdoors')]).map((x) => x.kind)).toEqual([
      'errands',
      'shop',
      'do',
    ]);
    expect(searchesNeeded(six('eat').slice(0, 5)).map((x) => x.kind)).toContain('eat');
  });
});
