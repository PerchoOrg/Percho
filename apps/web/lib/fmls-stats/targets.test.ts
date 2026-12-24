import { describe, expect, it } from 'vitest';
import type { StatsRow } from './build';
import { buildTargets } from './targets';

function sale(over: Partial<StatsRow>): StatsRow {
  return {
    ListingKey: Math.random().toString(36),
    ClosePrice: 400_000,
    ListPrice: 410_000,
    CloseDate: '2026-11-10',
    ListAgentMlsId: 'A1',
    ListOfficeName: 'Example Realty, LLC',
    SubdivisionName: 'Windward',
    CountyOrParish: 'Fulton - GA',
    City: 'ALPHARETTA',
    PropertyCondition: ['Resale'],
    PropertySubType: 'Single Family Residence',
    DaysOnMarket: 20,
    Latitude: 34.09,
    Longitude: -84.25,
    CommunityFeatures: ['Sidewalks'],
    ...over,
  };
}

/** `n` sales of one subdivision, laid `stepKm` apart on a line. */
function many(n: number, over: Partial<StatsRow>, stepKm = 0.01): StatsRow[] {
  return Array.from({ length: n }, (_, i) =>
    sale({ ...over, Latitude: (over.Latitude ?? 34.09) + (i * stepKm) / 111 }),
  );
}

const build = (closed: StatsRow[]) =>
  buildTargets({
    closed,
    lastMonth: '2026-11',
    percho: [{ id: 'p1', name: 'Windward', county: 'Fulton', lat: 34.09, lng: -84.25 }],
  });

describe('buildTargets', () => {
  it('takes a community that sells ten a year and files it under its city', () => {
    const t = build([
      ...many(30, { ClosePrice: 900_000 }),
      ...many(29, { SubdivisionName: 'Too Small', Latitude: 34.2 }),
      ...many(14, { SubdivisionName: 'Smaller Still', Latitude: 34.3 }),
    ]);
    // Under ten a year and five or more: the third list's; under five, nobody's.
    expect(t.smaller.map((c) => [c.rank, c.fmlsKey])).toEqual([[1, 'too small']]);
    expect(t.communities).toEqual([
      expect.objectContaining({
        fmlsKey: 'windward',
        name: 'Windward',
        county: 'Fulton',
        city: 'Alpharetta',
        form: 'plain',
        rank: 1,
        salesPerYear: 10,
        volumePerYear: 9_000_000,
        communityId: 'p1',
      }),
    ]);
    expect(t.cities).toEqual([
      { name: 'Alpharetta', rank: 1, communities: 1, salesPerYear: 10, volumePerYear: 9_000_000 },
    ]);
  });

  it('leaves out a city’s own name typed as the subdivision', () => {
    const t = build([
      // 100 sales carry the city name, so "Decatur" is known as a city.
      ...many(70, { SubdivisionName: 'Oakhurst', City: 'Decatur', Latitude: 33.76 }),
      ...many(30, { SubdivisionName: 'Decatur', City: 'Decatur', Latitude: 33.77 }, 0.2),
    ]);
    expect(t.communities.map((c) => c.name)).toEqual(['Oakhurst']);
    expect(t.dropped).toEqual([
      expect.objectContaining({ name: 'Decatur', why: 'a city or district' }),
    ]);
  });

  it('keeps a subdivision that shares a city’s name but sits in one spot', () => {
    const t = build([
      ...many(70, { SubdivisionName: 'Elsewhere', City: 'Oakwood', Latitude: 34.3 }),
      ...many(30, { SubdivisionName: 'Oakwood', City: 'Dallas', Latitude: 33.9 }),
    ]);
    expect(t.communities.map((c) => c.name)).toContain('Oakwood');
  });

  it('leaves out a plain name scattered over the county, and a non-name', () => {
    const t = build([
      ...many(30, { SubdivisionName: 'Riverside' }, 0.5),
      ...many(30, { SubdivisionName: 'Homesite', Latitude: 34.3 }),
    ]);
    expect(t.communities).toEqual([]);
    expect(t.dropped.map((d) => d.why).sort()).toEqual(['not a name', 'scattered']);
  });

  it('keeps an amenity community however far it reaches', () => {
    const t = build(
      many(30, { SubdivisionName: 'Bridgemill', CommunityFeatures: ['Golf', 'Pool'] }, 0.5),
    );
    expect(t.communities[0]).toMatchObject({ name: 'Bridgemill', form: 'amenity' });
  });

  it('counts "Historic X" and "X Village" into X when they are the same place', () => {
    const t = build([
      ...many(24, { SubdivisionName: 'West End', City: 'Atlanta' }),
      ...many(9, { SubdivisionName: 'Historic West End', City: 'Atlanta' }),
      ...many(30, { SubdivisionName: 'Vickery Village', City: 'Cumming', Latitude: 34.2 }),
    ]);
    expect(t.communities.map((c) => [c.name, c.salesPerYear])).toEqual([
      ['West End', 11],
      // No "Vickery" to be counted into: it stands as written.
      ['Vickery Village', 10],
    ]);
  });

  it('calls one address of condominiums a building', () => {
    const t = build(
      many(30, { SubdivisionName: 'Spire', PropertySubType: 'Condominium', City: 'Atlanta' }, 0),
    );
    expect(t.communities[0]?.form).toBe('building');
  });

  it('keeps the top cities by what their communities sell', () => {
    const closed = Array.from({ length: 22 }, (_, i) =>
      many(30, {
        SubdivisionName: `Place ${String.fromCharCode(65 + i)}x`,
        City: `City ${String.fromCharCode(65 + i)}`,
        Latitude: 33 + i * 0.1,
        ClosePrice: 300_000 + i * 10_000,
      }),
    ).flat();
    const t = build(closed);
    expect(t.cities).toHaveLength(20);
    expect(t.cities[0]?.name).toBe('City V');
    expect(t.communities).toHaveLength(20);
    expect(t.communities.some((c) => c.city === 'City A')).toBe(false);
    // The two cities left over are the list after it, ranked among themselves.
    expect(t.beyond.map((c) => [c.rank, c.city])).toEqual([
      [1, 'City B'],
      [2, 'City A'],
    ]);
  });
});
