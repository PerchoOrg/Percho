import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => ({ createUncachedServiceClient: () => ({}) }));
const { aroundKind, filmShots, groupAround, isHotel, isRatingLine, pagePhotoRank, typeLabel } =
  await import('./around');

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
    // The nearest three; the two chains after the one that is only here.
    expect(kinds[0]?.places.map((p) => p.name)).toEqual(['India Plaza', 'Target', 'Home Depot']);
    expect(kinds[0]?.places[1]).toMatchObject({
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

describe('groupAround — errand stores are shown, last in their kind (phase712)', () => {
  it('keeps the nearest places of a kind and moves the big-box stores behind the rest', () => {
    const kinds = groupAround(
      [
        { ...c('1', 'Target', 'shop', 1.8), type: 'department_store' },
        { ...c('2', 'Dollar Tree', 'shop', 1.8), type: 'discount_store' },
        { ...c('3', 'Alpharetta City Center', 'shop', 3.5), type: 'shopping_mall' },
        { ...c('4', 'Walmart Supercenter', 'shop', 3.7), type: 'department_store' },
        { ...c('5', 'Johns Creek Town Center', 'shop', 4.4), type: 'shopping_mall' },
        { ...c('6', 'ALDI', 'errands', 1.9), type: 'supermarket' },
        { ...c('7', 'The Home Depot', 'errands', 1.2), type: 'home_improvement_store' },
      ],
      new Set(),
      url,
    );
    expect(kinds[0]?.places.map((p) => p.name)).toEqual(['ALDI', 'The Home Depot']);
    expect(kinds[1]?.places.map((p) => p.name)).toEqual([
      'Alpharetta City Center',
      'Johns Creek Town Center',
      'Target',
      'Dollar Tree',
      'Walmart Supercenter',
    ]);
  });
});

describe('groupAround — chains are shown, after the rest (phase721)', () => {
  it('keeps the nearest six and moves the chains behind the places that are only here', () => {
    const kinds = groupAround(
      [
        { ...c('1', 'Chick-fil-A', 'eat', 0.4), type: 'fast_food_restaurant' },
        c('2', 'Shibam Coffee', 'eat', 0.9),
        c('3', 'Main Event Alpharetta', 'eat', 1.1),
        c('4', 'Jerusalem Bakery & Grill', 'eat', 1.6),
        // Google writes it with a curly apostrophe.
        c('5', 'Cooper’s Hawk Winery & Restaurant', 'eat', 1.8),
        c('6', 'Publix Super Market at McGinnis Crossing', 'errands', 0.5),
        c('7', 'India Plaza', 'errands', 0.9),
      ],
      new Set(),
      url,
    );
    expect(kinds[0]?.places.map((p) => p.name)).toEqual([
      'India Plaza',
      'Publix Super Market at McGinnis Crossing',
    ]);
    expect(kinds[1]?.places.map((p) => p.name)).toEqual([
      'Shibam Coffee',
      'Jerusalem Bakery & Grill',
      'Chick-fil-A',
      'Main Event Alpharetta',
      'Cooper’s Hawk Winery & Restaurant',
    ]);
  });
});

describe('groupAround — a city shows the best known of a kind (phase722)', () => {
  it('picks by how many have rated a place, not by how near the centre it is', () => {
    const rated = (id: string, name: string, miles: number, reviews: number) => ({
      ...c(id, name, 'do', miles),
      reviews,
    });
    const places = [
      rated('1', 'Iron Tribe Fitness', 0.3, 249),
      rated('2', 'Regal Medlock Crossing', 2.1, 3419),
      rated('3', 'Catch Air', 3.4, 2068),
    ];
    const names = (pick: 'near' | 'known') =>
      groupAround(places, new Set(), url, 2, { pick, maxM: null })[0]?.places.map((p) => p.name);
    // The two best known; Regal, a chain, after the one that is only here.
    expect(names('known')).toEqual(['Catch Air', 'Regal Medlock Crossing']);
    expect(names('near')).toEqual(['Iron Tribe Fitness', 'Regal Medlock Crossing']);
  });
});

describe('groupAround — the film’s places, then research’s, then the rest (phase1345)', () => {
  const places = [
    { ...c('near', 'Holiday Inn Fitness', 'do', 0.2), reviews: 9000 },
    { ...c('second', 'Bentwater Golf Club', 'do', 3), named: 1, reviews: 40 },
    { ...c('first', 'The Bowl', 'do', 4), named: 0, reviews: 10 },
    { ...c('film', 'Town Green', 'do', 4.9), film: true },
  ];
  const ids = (pick: 'near' | 'known', cap: number) =>
    groupAround(places, new Set(), url, cap, { withFilm: true, pick })[0]?.places.map((p) => p.id);

  it('puts what research named ahead of a nearer or a better-known place', () => {
    // A community's by distance; a city's in research's own order.
    expect(ids('near', 6)).toEqual(['film', 'second', 'first', 'near']);
    expect(ids('known', 6)).toEqual(['film', 'first', 'second', 'near']);
  });

  it('lets the filled places go first when a kind is full', () => {
    expect(ids('near', 3)).toEqual(['film', 'second', 'first']);
  });

  it('puts a chain last among its own, and a discount store last of all', () => {
    const kinds = groupAround(
      [
        { ...c('chain', 'Life Time', 'do', 0.5), named: 0 },
        { ...c('own', 'The Bowl', 'do', 3), named: 1 },
        c('filled', 'Ninja Kidz', 'do', 1),
        c('filledChain', 'Crunch Fitness', 'do', 0.2),
        { ...c('discount', 'Dollar Tree', 'do', 0.1), type: 'discount_store', named: 2 },
      ],
      new Set(),
      url,
    );
    expect(kinds[0]?.places.map((p) => p.id)).toEqual([
      'own',
      'chain',
      'filled',
      'filledChain',
      'discount',
    ]);
  });
});

describe('aroundKind — an indoor play park is somewhere to go', () => {
  it('is not the outdoors, whatever its record says', () => {
    expect(aroundKind('park', ['park'], 'kids', 'Ninja Kidz Action Park')).toBe('do');
    expect(
      aroundKind('playground', ['playground'], 'kids', 'Funville Factory Indoor Playground'),
    ).toBe('do');
    expect(aroundKind('park', ['park'], 'outdoor', 'Newtown Park')).toBe('outdoors');
  });
});

describe('pagePhotoRank — a tile may be an interior when there is no exterior (phase727)', () => {
  const photo = (category: string, over: Record<string, unknown> = {}) =>
    ({
      poi_id: 'p',
      storage_path: 'poi/p/x.jpg',
      enhanced_path: null,
      enhanced_status: null,
      enhanced_meta: null,
      ai_tags: { primary_category: category, description: 'A place.', usable: true },
      ai_score: 0.8,
      width_px: 1920,
      height_px: 1080,
      source: 'google_places',
      status: 'pending',
      ...over,
    }) as Parameters<typeof pagePhotoRank>[0];

  it('ranks an exterior over an interior, and takes the interior when it is all there is', () => {
    const front = pagePhotoRank(photo('storefront')) ?? -1;
    const inside = pagePhotoRank(photo('interior')) ?? -1;
    expect(front).toBeGreaterThan(inside);
    expect(inside).toBeGreaterThanOrEqual(0);
  });

  it('takes an interior the film filter stamped rejected, never one a person rejected', () => {
    expect(pagePhotoRank(photo('interior', { status: 'rejected' }))).not.toBeNull();
    expect(pagePhotoRank(photo('interior', { status: 'rejected', reviewed_by: 'u1' }))).toBeNull();
    expect(pagePhotoRank(photo('storefront', { status: 'rejected' }))).toBeNull();
  });

  it('takes the front of a sight that is a house, and no other house', () => {
    const house = photo('landscape', {
      ai_tags: {
        primary_category: 'landscape',
        description: 'Exterior view of Barrington Hall, a historic mansion with white columns.',
        residential_scope: 'single_home',
        usable: true,
      },
    });
    const hall = { display_name: 'Barrington Hall', primary_type: 'museum' };
    expect(pagePhotoRank(house, hall)).not.toBeNull();
    expect(pagePhotoRank(house)).toBeNull();
  });

  it('still keeps food, pets, logos and the unusable off the page', () => {
    expect(pagePhotoRank(photo('food'))).toBeNull();
    expect(
      pagePhotoRank(
        photo('interior', {
          ai_tags: { primary_category: 'interior', description: 'A dog on a sofa.', usable: true },
        }),
      ),
    ).toBeNull();
    expect(
      pagePhotoRank(
        photo('interior', { ai_tags: { primary_category: 'interior', usable: false } }),
      ),
    ).toBeNull();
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
    expect(aroundKind('discount_store', [], 'shopping', 'Dollar Tree')).toBe('shop');
    expect(aroundKind('home_improvement_store', [], 'daily_errands', 'The Home Depot')).toBe(
      'errands',
    );
    expect(aroundKind('italian_restaurant', [], 'other', 'Eclipse di Luna')).toBe('eat');
    expect(aroundKind('asian_grocery_store', [], 'other', 'Patel Brothers')).toBe('errands');
    // phase735: a fill pass for Sugar Hill's shopping came back with three of these.
    expect(aroundKind('auto_parts_store', [], 'shopping', 'AutoZone Auto Parts')).toBeNull();
    expect(aroundKind('movie_theater', [], 'nightlife', 'Regal Avalon')).toBe('do');
    expect(aroundKind('shopping_mall', [], 'shopping', 'Avalon')).toBe('shop');
  });

  it('lists a trail filed as a road in the outdoors (phase964)', () => {
    expect(aroundKind(null, ['route'], 'other', 'Atlanta Beltline Eastside Trail')).toBe(
      'outdoors',
    );
    expect(aroundKind('route', ['route'], 'other', 'Peachtree Parkway')).toBeNull();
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

  it('does not say where a place is for what it is', () => {
    expect(typeLabel(null, ['route'])).toBeUndefined();
    expect(typeLabel(null, ['premise', 'street_address'])).toBeUndefined();
    expect(typeLabel('route', ['route', 'hiking_area'])).toBe('Hiking area');
  });
});

describe('isHotel', () => {
  it('knows a hotel by its own type, not by a pool or rooms it also has', () => {
    for (const t of ['hotel', 'motel', 'lodging', 'resort_hotel']) expect(isHotel(t)).toBe(true);
    for (const t of ['golf_course', 'campground', 'hotel_bar', null])
      expect(isHotel(t)).toBe(false);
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

describe("groupAround — the film's own places are listed (phase714)", () => {
  const film = (id: string, name: string, kind: string, miles: number) => ({
    ...c(id, name, kind, miles),
    film: true,
  });

  it("leads a kind with the film's places and keeps them all, whatever the cap and the distance", () => {
    const kinds = groupAround(
      [
        film('f1', 'Lambert High', 'schools', 6.5),
        film('f2', 'Town Center Park', 'outdoors', 0.6),
        film('f3', 'Sims Lake Park', 'outdoors', 1.9),
        c('1', 'George Pierce Park', 'outdoors', 1.1),
        c('2', 'Suwanee Creek Park', 'outdoors', 0.2),
      ],
      new Set(['f1', 'f2', 'f3']),
      url,
      2,
      { withFilm: true },
    );
    expect(kinds.map((k) => k.key)).toEqual(['outdoors', 'schools']);
    // Two film places fill a cap of two: the nearer park that is not in the film waits.
    expect(kinds[0]?.places.map((p) => p.name)).toEqual(['Town Center Park', 'Sims Lake Park']);
    expect(kinds[1]?.places.map((p) => p.name)).toEqual(['Lambert High']);
  });

  it('fills what the film leaves of the cap with the nearest of the rest, in the order given', () => {
    const kinds = groupAround(
      [
        film('f2', 'Freedom Park', 'outdoors', 1.5),
        c('1', 'North Park', 'outdoors', 2.6),
        c('2', 'Cogburn Road Park', 'outdoors', 1.2),
        c('3', 'Wills Park', 'outdoors', 3.6),
      ],
      new Set(['f2']),
      url,
      3,
      { withFilm: true, kinds: [{ key: 'outdoors', label: 'Parks' }] },
    );
    expect(kinds.map((k) => k.label)).toEqual(['Parks']);
    expect(kinds[0]?.places.map((p) => p.name)).toEqual([
      'Freedom Park',
      'Cogburn Road Park',
      'North Park',
    ]);
  });

  it("still leaves the film's places out for an app that did not ask for them", () => {
    const kinds = groupAround(
      [c('f2', 'Freedom Park', 'outdoors', 1.5), c('1', 'North Park', 'outdoors', 2.6)],
      new Set(['f2']),
      url,
    );
    expect(kinds[0]?.places.map((p) => p.name)).toEqual(['North Park']);
  });

  it('lists a place past five miles when the scope is not a radius', () => {
    const far = [c('1', 'George Pierce Park', 'outdoors', 7)];
    expect(groupAround(far, new Set(), url)).toEqual([]);
    expect(groupAround(far, new Set(), url, 6, { maxM: null })).toHaveLength(1);
  });
});

describe('isRatingLine', () => {
  it('is a line that only says a score, and no other', () => {
    expect(isRatingLine('Well regarded nearby: 4.5 from 1438 reviews')).toBe(true);
    expect(isRatingLine('Top-rated nearby: 4.7★ (408 reviews)')).toBe(true);
    expect(isRatingLine('Walk the shaded paths and let your dog drink from the fountain.')).toBe(
      false,
    );
    expect(isRatingLine('Reviews old films every Thursday.')).toBe(false);
  });
});
