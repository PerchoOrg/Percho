import { describe, expect, it } from 'vitest';
import {
  type StatsRow,
  buildStats,
  countyName,
  isNewConstruction,
  normalizeSubdivision,
} from './build';
import {
  PRICE_BANDS,
  PRICE_EDGES_K,
  bandOfBin,
  decodeCube,
  medianPrice,
  monthsEnding,
  packKey,
  priceBin,
  saleToList,
  sliceCube,
  unpackKey,
} from './cube';

const ALL = { months: 12, county: -1, place: -1, type: -1, isNew: -1, band: 0 };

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
    CommunityFeatures: ['Pool', 'Tennis Court(s)'],
    ...over,
  };
}

function build(closed: StatsRow[], active: StatsRow[] = []) {
  return buildStats({
    closed,
    active,
    lastMonth: '2026-11',
    builtAt: '2026-12-04T00:00:00Z',
    percho: [
      { id: 'p1', name: 'Windward', county: 'Fulton', lat: 34.09, lng: -84.25 },
      { id: 'p2', name: 'St. Ives Country Club', county: 'Fulton', lat: 34.027, lng: -84.179 },
    ],
    filmed: new Set(['p1']),
  });
}

describe('price bins', () => {
  it('has an edge at every price-filter boundary', () => {
    for (const b of PRICE_BANDS) {
      expect(PRICE_EDGES_K).toContain(b.loK);
      if (b.hiK !== null) expect(PRICE_EDGES_K).toContain(b.hiK);
    }
  });

  it('puts a price in the bin whose lower edge it has reached', () => {
    expect(priceBin(24_999)).toBe(0);
    expect(priceBin(25_000)).toBe(1);
    expect(PRICE_EDGES_K[priceBin(999_999)]).toBe(975);
    expect(PRICE_EDGES_K[priceBin(1_000_000)]).toBe(1000);
    expect(PRICE_EDGES_K[priceBin(1_049_000)]).toBe(1000);
    expect(PRICE_EDGES_K[priceBin(40_000_000)]).toBe(5000);
  });

  it('files every bin under exactly one price band', () => {
    expect(bandOfBin(priceBin(299_000))).toBe(1);
    expect(bandOfBin(priceBin(300_000))).toBe(2);
    expect(bandOfBin(priceBin(1_999_000))).toBe(5);
    expect(bandOfBin(priceBin(2_000_000))).toBe(6);
  });
});

describe('cell keys', () => {
  it('round-trips', () => {
    const cell = { month: 59, place: 140, isNew: 1, type: 2, bin: 64 };
    expect(unpackKey(packKey(cell, 141), 141)).toEqual(cell);
  });

  it('counts sixty months back from the last one', () => {
    const months = monthsEnding('2026-11');
    expect(months).toHaveLength(60);
    expect(months[0]).toBe('2021-12');
    expect(months[59]).toBe('2026-11');
  });
});

describe('reading the feed', () => {
  it('reads a county out of the feed spelling', () => {
    expect(countyName('Fulton - GA')).toBe('Fulton');
    expect(countyName('DEKALB - GA')).toBe('DeKalb');
    expect(countyName(null)).toBe('Unknown');
  });

  it('knows new construction in either shape the feed sends', () => {
    expect(isNewConstruction(['Under Construction'])).toBe(true);
    expect(isNewConstruction('To Be Built')).toBe(true);
    expect(isNewConstruction(['Resale', 'Updated/Remodeled'])).toBe(false);
    expect(isNewConstruction(null)).toBe(false);
  });

  it('gives one name to the spellings of one subdivision', () => {
    for (const written of [
      'Windward',
      'WINDWARD',
      'Windward Ph 3',
      'Windward Unit II',
      'The Windward',
    ])
      expect(normalizeSubdivision(written)).toBe('windward');
    expect(normalizeSubdivision("Martin's Landing")).toBe('martins landing');
    expect(normalizeSubdivision('St. Ives Country Club Pod 2 Phase')).toBe('st ives country club');
  });

  it('does not take a placeholder for a name', () => {
    for (const written of ['None', 'N/A', 'none - no recorded subdivision', 'Acreage', '', null])
      expect(normalizeSubdivision(written)).toBe('');
  });
});

describe('buildStats', () => {
  it('drops sales outside the five years and below a real price', () => {
    const stats = build([
      sale({}),
      sale({ CloseDate: '2021-11-30' }),
      sale({ CloseDate: '2026-12-01' }),
      sale({ ClosePrice: 10 }),
    ]);
    expect(stats.closedCount).toBe(1);
  });

  it('keeps the totals when the cube is sliced', () => {
    const closed = [
      sale({ ClosePrice: 300_000, ListPrice: 300_000 }),
      sale({ ClosePrice: 500_000, ListPrice: 520_000, PropertySubType: 'Townhouse' }),
      sale({ ClosePrice: 700_000, ListPrice: 700_000, CloseDate: '2025-06-01' }),
      sale({ ClosePrice: 2_400_000, ListPrice: null, PropertyCondition: ['New Construction'] }),
    ];
    const stats = build(closed, [sale({ ListPrice: 450_000 }), sale({ ListPrice: null })]);
    const cube = decodeCube(stats);

    const year = sliceCube(cube, ALL);
    expect(year.current.sales).toBe(3);
    expect(year.current.volumeK).toBe(3200);
    expect(year.previous?.sales).toBe(1);
    expect(year.active).toBe(1);
    // The sale with no list price counts at its sale price.
    expect(saleToList(year.current)).toBeCloseTo(3200 / 3220, 6);

    expect(sliceCube(cube, { ...ALL, months: 60 }).current.sales).toBe(4);
    expect(sliceCube(cube, { ...ALL, months: 60 }).previous).toBeNull();
    expect(sliceCube(cube, { ...ALL, type: 1 }).current.sales).toBe(1);
    expect(sliceCube(cube, { ...ALL, isNew: 1 }).current.volumeK).toBe(2400);
    expect(sliceCube(cube, { ...ALL, band: 6 }).current.sales).toBe(1);
    expect(sliceCube(cube, { ...ALL, band: 2 }).active).toBe(1);
  });

  it('splits along a dimension without applying that dimension’s own filter', () => {
    const stats = build([
      sale({}),
      sale({ PropertySubType: 'Condominium' }),
      sale({ PropertySubType: 'Condominium' }),
    ]);
    const split = sliceCube(decodeCube(stats), { ...ALL, type: 0 });
    expect(split.current.sales).toBe(1);
    expect(split.by.type.get(0)?.sales).toBe(1);
    expect(split.by.type.get(2)?.sales).toBe(2);
  });

  it('reads a median off the histogram to within a bin', () => {
    const prices = [310_000, 355_000, 402_000, 455_000, 610_000];
    const stats = build(prices.map((p) => sale({ ClosePrice: p })));
    const median = medianPrice(sliceCube(decodeCube(stats), ALL).current);
    expect(median).not.toBeNull();
    expect(Math.abs((median ?? 0) - 402_000)).toBeLessThan(25_000);
  });

  it('files a small city under the rest of its county', () => {
    const stats = build([sale({})]);
    expect(stats.places.some((p) => p.name === 'Alpharetta')).toBe(false);
    const fulton = stats.counties.indexOf('Fulton');
    const rest = stats.places.findIndex((p) => p.name === '' && p.county === fulton);
    expect(sliceCube(decodeCube(stats), ALL).by.place.get(rest)?.sales).toBe(1);
  });

  it('ranks communities, merging spellings and marking what Percho has', () => {
    const stats = build([
      ...Array.from({ length: 6 }, (_, i) =>
        sale({ SubdivisionName: i % 2 ? 'WINDWARD PH 2' : 'Windward', ClosePrice: 900_000 }),
      ),
      ...Array.from({ length: 3 }, () =>
        sale({
          SubdivisionName: 'St Ives',
          ClosePrice: 1_200_000,
          Latitude: 34.028,
          Longitude: -84.179,
          CommunityFeatures: ['Sidewalks'],
        }),
      ),
      sale({ SubdivisionName: 'None' }),
    ]);
    expect(stats.communities.map((c) => c.name)).toEqual(['Windward', 'St Ives']);
    const [windward, stIves] = stats.communities;
    expect(windward).toMatchObject({ rank: 1, kind: 'amenity', inPercho: true, filmed: true });
    expect(windward?.sales).toEqual([0, 0, 0, 0, 6]);
    expect(windward?.perYear).toBe(2);
    // 6 × $900K over three years, at 5%.
    expect(windward?.pool).toBe(90_000);
    // Matched to "St. Ives Country Club" by its position and the start of its name.
    expect(stIves).toMatchObject({ kind: 'plain', inPercho: true, filmed: false });
  });

  it('calls a community new when new homes are selling there now', () => {
    const stats = build(
      Array.from({ length: 12 }, () =>
        sale({ SubdivisionName: 'Harvest Park', PropertyCondition: ['New Construction'] }),
      ),
    );
    expect(stats.communities[0]).toMatchObject({ kind: 'new', newShare: 1, topAgentShare: null });
  });

  it('counts one office under its spellings', () => {
    const stats = build([
      sale({ ListOfficeName: 'D.R. Horton Realty of Georgia Inc' }),
      sale({ ListOfficeName: 'D.R.. Horton Realty of Georgia, Inc' }),
      sale({ ListOfficeName: 'D.R.. Horton Realty of Georgia, Inc' }),
      sale({ ListOfficeName: null }),
    ]);
    expect(stats.offices).toHaveLength(1);
    expect(stats.offices[0]).toMatchObject({
      name: 'D.R.. Horton Realty of Georgia, Inc',
      county: 'Fulton',
      sales: [0, 0, 0, 0, 3],
      volume: 1_200_000,
    });
  });
});
