import { beforeAll, describe, expect, it, vi } from 'vitest';
import { areaOfCity, communitiesOf, peersOf } from './peers';

const city = (id: string, county: string | null, state = 'GA') => ({ id, name: id, state, county });
const area = {
  name: 'Greater Atlanta',
  states: ['GA'],
  counties: ['Fulton County', 'Cobb County'],
};

describe('peersOf', () => {
  const cities = [
    city('a', 'Fulton'),
    city('b', 'Fulton'),
    city('c', 'Cobb'),
    city('d', 'Cobb'),
    city('e', 'Fulton'),
    city('f', 'Hall'),
  ];
  const prices = new Map(
    ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => [id, { mid: 500_000 - i * 50_000 }]),
  );

  it('lists the area’s cities by price, lowest first, and leaves out another area’s', () => {
    const peers = peersOf(cities[0] ?? city('a', 'Fulton'), [area], cities, prices);
    expect(peers?.area).toBe('Greater Atlanta');
    expect(peers?.cities.map((c) => c.name)).toEqual(['e', 'd', 'c', 'b', 'a']);
  });

  it('is nothing for a city outside every area, without a price, or among too few', () => {
    expect(peersOf(city('f', 'Hall'), [area], cities, prices)).toBeUndefined();
    expect(peersOf(city('z', 'Fulton'), [area], cities, prices)).toBeUndefined();
    expect(peersOf(city('a', 'Fulton'), [area], cities.slice(0, 3), prices)).toBeUndefined();
  });

  it('knows a county by its state in an area of several', () => {
    const two = {
      name: 'Two',
      states: ['NY', 'NJ'],
      counties: ['Bergen County, NJ', 'Kings County, NY'],
    };
    const five = ['a', 'b', 'c', 'd', 'e'].map((id) => city(id, 'Bergen', 'NJ'));
    expect(peersOf(five[0] ?? city('a', 'Bergen', 'NJ'), [two], five, prices)?.cities).toHaveLength(
      5,
    );
  });
});

describe('areaOfCity', () => {
  it('is the area with the city’s county, however few its cities and with no price', () => {
    expect(areaOfCity(city('z', 'Fulton'), [area])?.name).toBe('Greater Atlanta');
  });

  it('is nothing in another county, another state, or with no county', () => {
    expect(areaOfCity(city('f', 'Hall'), [area])).toBeUndefined();
    expect(areaOfCity(city('f', 'Fulton', 'NY'), [area])).toBeUndefined();
    expect(areaOfCity(city('f', null), [area])).toBeUndefined();
  });
});

describe('communitiesOf', () => {
  beforeAll(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
  });

  const row = (slug: string, range: unknown, cityPrice: unknown = null) => ({
    slug,
    name: slug,
    cover_storage_path: `${slug}.jpg`,
    priceRange: range,
    cityPrice,
  });

  it('counts each once and leads with the most sold', () => {
    const out = communitiesOf([
      row('few', { basis: 'sold', mid: 400_000, count: 4, lo: 1, hi: 2 }),
      row('many', { basis: 'sold', mid: 700_000, count: 90, lo: 1, hi: 2 }),
      row('many', { basis: 'sold', mid: 700_000, count: 90, lo: 1, hi: 2 }),
      row(
        'asking',
        { basis: 'asking', mid: 900_000, count: 3, lo: 1, hi: 2 },
        { city: 'X', mid: 600_000, sales: 10 },
      ),
    ]);
    expect(out?.count).toBe(3);
    expect(out?.rows.map((r) => [r.slug, r.mid])).toEqual([
      ['many', 700_000],
      ['few', 400_000],
      ['asking', 600_000],
    ]);
    expect(out?.rows[0]?.photo).toContain('many.jpg');
  });

  it('is nothing for a city with none', () => {
    expect(communitiesOf([])).toBeUndefined();
  });
});
