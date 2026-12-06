import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => ({ createUncachedServiceClient: () => ({}) }));
const { aroundKind, filmShots, groupAround, typeLabel } = await import('./around');

const c = (poiId: string, name: string, kind: string, miles: number) => ({
  poiId,
  name,
  kind,
  distanceM: miles * 1609.344,
  lat: 34,
  lng: -84,
  photoPath: `p/${poiId}.jpg`,
});
const url = (p: string) => `https://x/${p}`;

describe('groupAround', () => {
  it('groups by kind in page order, nearest first, three a kind', () => {
    const kinds = groupAround(
      [
        c('1', 'Trader Joe’s', 'errands', 2.5),
        c('2', 'Target', 'errands', 0.7),
        c('3', 'India Plaza', 'errands', 1.4),
        c('4', 'Home Depot', 'errands', 1.2),
        c('5', 'The Bagel Hole', 'eat', 0.8),
        c('6', 'Big Creek Greenway', 'outdoors', 4.3),
      ],
      new Set(),
      url,
      3,
    );
    expect(kinds.map((k) => k.key)).toEqual(['errands', 'eat', 'outdoors']);
    expect(kinds[0]?.places.map((p) => p.name)).toEqual(['Target', 'Home Depot', 'India Plaza']);
    expect(kinds[0]?.places[0]).toMatchObject({
      distance: '0.7 mi',
      photoUrl: 'https://x/p/2.jpg',
    });
  });

  it('leaves out what the film shows, what is far, and a second place of one name', () => {
    const kinds = groupAround(
      [
        c('1', 'Publix', 'errands', 0.8),
        c('2', 'Chick-fil-A', 'eat', 1.0),
        c('3', 'Chick-fil-A', 'eat', 0.4),
        c('4', 'Lake Lanier', 'outdoors', 9),
      ],
      new Set(['1']),
      url,
    );
    expect(kinds).toEqual([
      expect.objectContaining({ key: 'eat', places: [expect.objectContaining({ id: '3' })] }),
    ]);
  });
});

describe('groupAround — a page is not a wall of chain shopfronts (phase711)', () => {
  it('shows three groceries however many there are', () => {
    const kinds = groupAround(
      ['ALDI', 'Publix', 'Costco', 'Kroger', 'Lidl'].map((n, i) => c(`${i}`, n, 'errands', i + 1)),
      new Set(),
      url,
    );
    expect(kinds[0]?.places.map((p) => p.name)).toEqual(['ALDI', 'Publix', 'Costco']);
  });

  it('shows one department store, the nearest, among the shops', () => {
    const store = (id: string, name: string, miles: number) => ({
      ...c(id, name, 'shop', miles),
      type: 'department_store',
    });
    const kinds = groupAround(
      [
        store('1', 'Target', 1.8),
        store('2', "Kohl's", 1.9),
        { ...c('3', 'Alpharetta City Center', 'shop', 3.5), type: 'shopping_mall' },
        store('4', 'Walmart Supercenter', 3.7),
      ],
      new Set(),
      url,
    );
    expect(kinds[0]?.places.map((p) => p.name)).toEqual(['Target', 'Alpharetta City Center']);
  });
});

describe('groupAround — centres', () => {
  it('lists the places inside a centre under it, not as tiles of their own', () => {
    const at = (
      poiId: string,
      name: string,
      kind: string,
      lat: number,
      lng: number,
      complex = false,
    ) => ({
      ...c(poiId, name, kind, 2.6),
      lat,
      lng,
      complex,
    });
    const kinds = groupAround(
      [
        at('a', 'Avalon', 'shop', 34.0708, -84.2772, true),
        at('r', "Rumi's Kitchen", 'eat', 34.071, -84.2748),
        at('g', 'Regal Avalon', 'do', 34.0718, -84.2765),
        at('t', "Trader Joe's", 'errands', 34.1086, -84.2186),
      ],
      new Set(),
      url,
    );
    expect(kinds.map((k) => k.key)).toEqual(['errands', 'shop']);
    expect(kinds[1]?.places[0]?.alsoHere).toEqual(["Rumi's Kitchen", 'Regal Avalon']);
  });
});

describe('aroundKind', () => {
  it('goes by what Google says the place is, not the research bucket', () => {
    expect(aroundKind('park', [], 'other', 'Cogburn Road Park')).toBe('outdoors');
    expect(aroundKind('discount_store', [], 'shopping', 'Dollar Tree')).toBeNull();
    expect(aroundKind('home_improvement_store', [], 'daily_errands', 'The Home Depot')).toBeNull();
    expect(aroundKind('italian_restaurant', [], 'other', 'Eclipse di Luna')).toBe('eat');
    expect(aroundKind('asian_grocery_store', [], 'other', 'Patel Brothers')).toBe('errands');
    expect(aroundKind('movie_theater', [], 'nightlife', 'Regal Avalon')).toBe('do');
    expect(aroundKind('shopping_mall', [], 'shopping', 'Avalon')).toBe('shop');
  });

  it('leaves off places nobody visits a neighbourhood for', () => {
    expect(aroundKind('car_dealer', ['car_dealer'], 'other', 'United BMW')).toBeNull();
    expect(aroundKind('dentist', [], 'healthcare', 'Smile Dental')).toBeNull();
    expect(
      aroundKind(null, [], 'daily_errands', 'Old Atlanta Recycling Convenience Center'),
    ).toBeNull();
    expect(aroundKind(null, [], 'transit', 'Windward Park & Ride')).toBeNull();
  });

  it('reads every type Google gave, not only the first', () => {
    expect(aroundKind('city_park', ['city_park', 'park'], 'other', 'Cogburn Road Park')).toBe(
      'outdoors',
    );
    expect(
      aroundKind(
        'association_or_organization',
        ['golf_course', 'gym'],
        'other',
        'Olde Atlanta Golf Club',
      ),
    ).toBe('do');
  });

  it('falls back to the bucket when Google gave no type', () => {
    expect(aroundKind(null, [], 'outdoor', 'Big Creek Greenway')).toBe('outdoors');
  });
});

describe('typeLabel', () => {
  it('says the type in words', () => {
    expect(typeLabel('asian_grocery_store')).toBe('Asian grocery store');
    expect(typeLabel(null)).toBeUndefined();
    expect(typeLabel('non_profit_organization', ['non_profit_organization', 'gym'])).toBe('Gym');
  });
});

describe('filmShots', () => {
  it('keeps each place the film shows once, with its first shot', () => {
    const shots = filmShots([
      { poi_id: 'club', photo_id: 'a' },
      { poi_id: 'club', photo_id: 'b' },
      { poi_id: 'park', photo_id: 'c' },
      { photo_id: 'd' },
      null,
    ]);
    expect([...shots]).toEqual([
      ['club', 'a'],
      ['park', 'c'],
    ]);
  });

  it('is empty when there is no clip list', () => {
    expect(filmShots(undefined).size).toBe(0);
  });
});
