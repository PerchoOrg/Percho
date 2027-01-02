import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * `listings: false` (the communities-only iOS build, phase308) must skip the
 * listing READ, not filter its result: the point is that no listing row leaves
 * the database for that app. This fake records which tables were queried.
 */
const tables: string[] = [];
/** Every `.eq()` filter, as `table.column=value`. */
const eqFilters: string[] = [];
/** Every `.or()` filter: how homes are matched. */
const orFilters: string[] = [];
/** The whole communities table's names, films or none, as `search-place.ts` reads it. */
let named: { id: string; name: string; city: string }[] = [];

/** Every read in `search.ts` ends in `.limit()`, so that is where it resolves. */
function fakeQuery(table: string): unknown {
  const chain: Record<string, unknown> = {};
  let rows: unknown[] = [];
  for (const m of ['select', 'not', 'gte', 'lte', 'order']) {
    chain[m] = () => chain;
  }
  chain.or = (filter: string) => {
    orFilters.push(filter);
    return chain;
  };
  chain.ilike = (column: string, pattern: string) => {
    const like = new RegExp(`^${pattern.replaceAll('%', '.*')}$`, 'i');
    if (table === 'communities')
      rows = named.filter((c) => like.test(column === 'city' ? c.city : c.name));
    return chain;
  };
  chain.eq = (column: string, value: unknown) => {
    eqFilters.push(`${table}.${column}=${String(value)}`);
    return chain;
  };
  chain.limit = () => Promise.resolve({ data: rows, error: null });
  return chain;
}

vi.mock('@/lib/supabase/server', () => ({
  createUncachedAnonClient: () => ({
    from: (table: string) => {
      tables.push(table);
      return fakeQuery(table);
    },
  }),
  createUncachedServiceClient: () => ({}),
}));

/** Two filmed cities, as `fetchCityFilms` keys them (by geo unit). */
const film = (slug: string, name: string) => ({
  slug,
  posterUrl: `https://videodelivery.net/${slug}/thumbnails/thumbnail.jpg?time=1s`,
  place: { name, state: 'GA', county: 'Gwinnett', lat: 34, lng: -84.1 },
});
vi.mock('@/lib/cities/detail', () => ({
  fetchCityFilms: async () =>
    new Map([
      ['city:suwanee-ga', film('suwanee-ga', 'Suwanee')],
      ['city:peachtree-corners-ga', film('peachtree-corners-ga', 'Peachtree Corners')],
    ]),
}));

/** Filmed communities, as many as were on show on 2026-12-25 and those the tests ask for. */
const card = (id: string, name: string, city: string, zip = '30005') => ({
  id,
  slug: id,
  name,
  city,
  state: 'GA',
  coverPath: null,
  zip,
  lat: 34,
  lng: -84.2,
});
const filmed = [
  ...Array.from({ length: 460 }, (_, i) => card(`plain-${i}`, `Aaaa ${i}`, 'Nowhere')),
  card('harvest-park', 'Harvest Park', 'Suwanee', '30024'),
  card('river-walk', 'River Walk', 'Johns Creek'),
  card('walden-park', 'Walden Park', 'Cumming'),
  { ...card('far-off', 'Zebulon Far', 'Savannah'), lat: 32.1, lng: -81.1 },
];
/** What a search finds with a basic card (phase1554). */
const basicRead: string[] = [];
const basicPlace = (slug: string, name: string) => ({
  id: slug,
  slug,
  name,
  city: null,
  state: 'GA',
  county: 'Bibb',
  lat: 33,
  lng: -84,
  photo: `https://x/${slug}.jpg`,
});
vi.mock('@/lib/basic-cards/search', () => ({
  searchBasic: async (_sb: unknown, q: string) => {
    basicRead.push(q);
    return q === 'macon'
      ? { city: [basicPlace('macon-ga', 'Macon')], area: [], community: [basicPlace('oak', 'Oak')] }
      : { city: [], area: [], community: [] };
  },
  closeBasic: async () => ({ city: [], area: [], community: [] }),
}));

vi.mock('@/lib/communities/list', () => ({ fetchCommunityListCards: async () => filmed }));

const { mapEntities, searchEntities } = await import('./search');

const BOUNDS = { minLat: 33.6, maxLat: 34.1, minLng: -84.6, maxLng: -84.1 };

beforeEach(() => {
  tables.length = 0;
  eqFilters.length = 0;
  orFilters.length = 0;
  named = [];
});

describe('searchEntities / mapEntities — the listings option', () => {
  it('reads listings by default', async () => {
    await searchEntities('harvest');
    expect(tables.sort()).toEqual(['k12_schools', 'listings']);
  });

  it('search with listings off never touches the listings table', async () => {
    const res = await searchEntities('harvest', { listings: false });
    expect(tables.sort()).toEqual(['k12_schools']);
    expect(res.listings).toEqual([]);
  });

  it('the map with listings off never touches the listings table', async () => {
    const res = await mapEntities(BOUNDS, { listings: false });
    expect(tables).toEqual([]);
    expect(res.listings).toEqual([]);
  });

  it('the map still reads them by default', async () => {
    await mapEntities(BOUNDS);
    expect(tables).toEqual(['listings']);
  });

  it('finds Georgia schools only, by name and by ZIP (phase1515)', async () => {
    await searchEntities('lincoln', { listings: false });
    await searchEntities('30024', { listings: false });
    expect(eqFilters.filter((f) => f === 'k12_schools.state=GA')).toHaveLength(2);
  });

  it('a listing number finds the home that carries it, and nothing by address', async () => {
    await searchEntities('7866306');
    expect(orFilters).toEqual(['mls_number.eq.7866306']);
  });
});

describe('searchEntities — filmed communities (phase1284)', () => {
  const found = async (q: string) =>
    (await searchEntities(q, { listings: false })).communities.map((c) => c.id);

  it('finds one by its name, its city, or both together', async () => {
    expect(await found('river walk')).toEqual(['river-walk']);
    expect(await found('johns creek')).toEqual(['river-walk']);
    expect(await found('riverwalk johns creek')).toEqual(['river-walk']);
  });

  it('forgives a misspelling whichever film it is, not only of the first hundred', async () => {
    expect(await found('harvesr')).toEqual(['harvest-park']);
    expect(tables.filter((t) => t === 'communities')).toHaveLength(2);
  });

  it('never answers a community without a film with one of a like name', async () => {
    named = [{ id: 'w', name: 'Waldon Park', city: 'Buford' }];
    const res = await searchEntities('waldon park', { listings: false });
    expect(res.communities).toEqual([]);
    expect(res.place).toMatchObject({ kind: 'community', communityId: 'w' });
    named = [];
    expect(await found('waldon park')).toEqual(['walden-park']);
  });

  it('the map draws those inside its bounds, a hundred at most', async () => {
    const res = await mapEntities(BOUNDS, { listings: false });
    expect(res.communities).toHaveLength(100);
    const south = { minLat: 32, maxLat: 32.5, minLng: -81.5, maxLng: -81 };
    expect((await mapEntities(south, { listings: false })).communities.map((c) => c.id)).toEqual([
      'far-off',
    ]);
  });
});

describe('searchEntities — cities (phase409)', () => {
  it('finds a filmed city by part of its name', async () => {
    const res = await searchEntities('peachtree', { listings: false });
    expect(res.cities.map((c) => c.slug)).toEqual(['peachtree-corners-ga']);
    expect(res.cities[0]?.posterUrl).toContain('thumbnail.jpg');
  });

  it('finds a misspelt filmed city when nothing matches exactly (phase657)', async () => {
    const res = await searchEntities('suwnee', { listings: false });
    expect(res.cities.map((c) => c.slug)).toEqual(['suwanee-ga']);
    const typo = await searchEntities('peachtre cornrs', { listings: false });
    expect(typo.cities.map((c) => c.slug)).toEqual(['peachtree-corners-ga']);
  });

  it('returns no city when none matches', async () => {
    const res = await searchEntities('oak', { listings: false });
    expect(res.cities).toEqual([]);
  });
});

describe('searchEntities — a ZIP (phase410)', () => {
  it('matches communities and schools by ZIP, and no city by name', async () => {
    const res = await searchEntities('30024', { listings: false });
    expect(res.communities.map((c) => c.id)).toEqual(['harvest-park']);
    expect(eqFilters).toContain('k12_schools.zip=30024');
    expect(res.cities).toEqual([]);
  });

  it('a name never filters by ZIP', async () => {
    await searchEntities('lambert', { listings: false });
    expect(eqFilters.some((f) => f.endsWith('.zip=lambert'))).toBe(false);
  });
});

describe('searchEntities — places with a basic card (phase1554)', () => {
  it('an app that does not ask is answered as before', async () => {
    basicRead.length = 0;
    const res = await searchEntities('macon', { listings: false });
    expect(basicRead).toEqual([]);
    expect(res.cities).toEqual([]);
    expect(res).not.toHaveProperty('areas');
  });

  it('one that asks finds them as it finds a place with a film', async () => {
    const res = await searchEntities('macon', { listings: false, basic: true });
    expect(res.cities).toEqual([
      expect.objectContaining({ slug: 'macon-ga', posterUrl: 'https://x/macon-ga.jpg' }),
    ]);
    // A row whose city was never filled in still says where it is.
    expect(res.communities).toEqual([
      expect.objectContaining({ slug: 'oak', city: 'Bibb County', heroUrl: 'https://x/oak.jpg' }),
    ]);
    expect(res.place).toBeUndefined();
    expect(res.close).toBeUndefined();
  });

  it('"metro area" after the name is not part of it (phase1684)', async () => {
    const res = await searchEntities('macon metro area', { listings: false, basic: true });
    expect(res.cities.map((c) => c.slug)).toEqual(['macon-ga']);
    // The words as typed, which the log keeps.
    expect(res.q).toBe('macon metro area');
  });

  it('misspelt words still find the films closest to them', async () => {
    const res = await searchEntities('waldon park', { listings: false, basic: true });
    expect(res.close).toBe(true);
    expect(res.communities.map((c) => c.id)).toEqual(['walden-park']);
  });
});
