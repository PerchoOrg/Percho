import { describe, expect, it } from 'vitest';
import type { StatsRow } from './build';
import { COUNTED_LIST, type StoredTarget, buildTargets, countTargets, mergeCount } from './targets';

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

describe('countTargets', () => {
  const count = (closed: StatsRow[]) =>
    countTargets({
      closed,
      lastMonth: '2026-11',
      percho: [{ id: 'p1', name: 'Windward', county: 'Fulton', lat: 34.09, lng: -84.25 }],
    });

  it('ranks every community that sells five a year together, each with its share of a year', () => {
    const c = count([
      ...many(30, { ClosePrice: 900_000 }),
      // Five to ten a year: on the one list too, below.
      ...many(18, { SubdivisionName: 'Smaller', Latitude: 34.2 }),
      // Under five a year: nobody's — but its sales are part of the year.
      ...many(12, { SubdivisionName: 'Too Small', Latitude: 34.3 }),
      // No subdivision at all: part of the year as well.
      ...many(40, { SubdivisionName: '', Latitude: 34.4 }),
    ]);
    // 27M + 7.2M + 4.8M + 16M over the three years the mean is taken of.
    expect(c.year).toEqual({ sales: 33, volume: 18_333_333 });
    expect(c.communities.map((t) => [t.rank, t.fmlsKey, t.salesPerYear])).toEqual([
      [1, 'windward', 10],
      [2, 'smaller', 6],
    ]);
    expect(c.communities[0]?.share).toBeCloseTo(9_000_000 / 18_333_333, 6);
    expect(c.communities[0]?.communityId).toBe('p1');
    // What a community off the list sells is still known, for a film it may have.
    expect(c.volumeOf('too small', 'Fulton')).toBe(1_600_000);
    expect(c.volumeOf('never heard of', 'Fulton')).toBe(0);
  });

  it('ranks the cities by their last twelve months, a name few sales carry left out', () => {
    const c = count([
      // 100 sales in the five years make a name a city; these 60 closed two years ago.
      ...many(60, { City: 'ROSWELL', SubdivisionName: 'Old', CloseDate: '2024-06-10' }),
      ...many(40, { City: 'ROSWELL', SubdivisionName: 'New', ClosePrice: 500_000 }),
      ...many(100, { City: 'ALPHARETTA', ClosePrice: 300_000 }),
      ...many(20, { City: 'TINYTOWN', ClosePrice: 2_000_000 }),
      ...many(5, { City: '', ClosePrice: 1_000_000 }),
    ]);
    expect(c.twelveMonths).toEqual({ sales: 165, volume: 95_000_000 });
    expect(c.cities).toEqual([
      { name: 'Alpharetta', rank: 1, salesPerYear: 100, volumePerYear: 30_000_000, share: 30 / 95 },
      { name: 'Roswell', rank: 2, salesPerYear: 40, volumePerYear: 20_000_000, share: 20 / 95 },
    ]);
  });
});

describe('mergeCount', () => {
  const stored = (over: Partial<StoredTarget>): StoredTarget => ({
    phase: 1,
    kind: 'community',
    fmls_key: 'windward',
    name: 'Windward',
    county: 'Fulton',
    city: 'Alpharetta',
    form: 'amenity',
    rank: 7,
    sales_per_year: 12,
    volume_per_year: 8_000_000,
    lat: 34.09,
    lng: -84.25,
    community_id: 'first-row-of-that-name',
    city_id: null,
    share: null,
    overall_rank: null,
    row_id: null,
    counted_at: null,
    ...over,
  });
  const counted = countTargets({
    closed: [
      ...many(30, { ClosePrice: 900_000 }),
      ...many(18, { SubdivisionName: 'Smaller', Latitude: 34.2 }),
      ...many(12, { SubdivisionName: 'Too Small', Latitude: 34.3 }),
      ...many(110, { City: 'ROSWELL', SubdivisionName: '', Latitude: 34.5 }),
    ],
    lastMonth: '2026-11',
    percho: [{ id: 'p1', name: 'Windward', county: 'Fulton', lat: 34.09, lng: -84.25 }],
  });
  const merged = mergeCount(
    [
      stored({}),
      stored({ phase: 3, fmls_key: 'too small', name: 'Too Small', rank: 40, community_id: null }),
      stored({ kind: 'city', fmls_key: 'duluth', name: 'Duluth', county: '', city: 'Duluth' }),
    ],
    counted,
    {
      at: '2026-12-26T04:23:00.000Z',
      rowOf: (t) => (t.fmlsKey === 'windward' ? 'settled-row' : null),
      cityId: (name) => (name === 'Roswell' ? 'c-roswell' : null),
    },
  );
  const row = (kind: string, key: string) =>
    merged.rows.find((r) => r.kind === kind && r.fmls_key === key);

  it('gives a row on the list today’s figures and keeps what it was first listed as', () => {
    expect(row('community', 'windward')).toEqual(
      expect.objectContaining({
        phase: 1,
        rank: 7,
        community_id: 'first-row-of-that-name',
        row_id: 'settled-row',
        overall_rank: 1,
        sales_per_year: 10,
        volume_per_year: 9_000_000,
        form: 'plain',
        counted_at: '2026-12-26T04:23:00.000Z',
      }),
    );
    expect(row('community', 'windward')?.share).toBeGreaterThan(0);
  });

  it('writes what the count finds new on the list of its own, by its rank among all', () => {
    expect(row('community', 'smaller')).toEqual(
      expect.objectContaining({ phase: COUNTED_LIST, rank: 2, overall_rank: 2, row_id: null }),
    );
    expect(row('city', 'roswell')).toEqual(
      expect.objectContaining({
        phase: COUNTED_LIST,
        overall_rank: 1,
        city_id: 'c-roswell',
        county: '',
        sales_per_year: 110,
      }),
    );
    expect(merged.added).toBe(2);
  });

  it('keeps a row the list no longer holds, without a rank and with what it still sells', () => {
    expect(row('community', 'too small')).toEqual(
      expect.objectContaining({ phase: 3, rank: 40, overall_rank: null, name: 'Too Small' }),
    );
    expect(row('community', 'too small')?.share).toBeCloseTo(1_600_000 / counted.year.volume, 6);
    // A city too small to count now sells nothing the list can say.
    expect(row('city', 'duluth')).toEqual(
      expect.objectContaining({ overall_rank: null, share: 0 }),
    );
    expect(merged.offList).toBe(2);
    expect(merged.rows).toHaveLength(5);
  });

  it('writes every row whole, with the same columns: one upsert takes them all', () => {
    const columns = new Set(merged.rows.map((r) => Object.keys(r).sort().join(',')));
    expect(columns.size).toBe(1);
  });
});
