import { describe, expect, it, vi } from 'vitest';
import {
  acsCommutes,
  acsHomeValues,
  areaFigureCells,
  areaFigureDetail,
  countyPrices,
  fetchAreaFigures,
  parseCountyNames,
  parseNoaaMonths,
  parseNoaaNormals,
  readAreaCard,
  zillowValues,
} from './area-figures';

const METRO = `RegionID,SizeRank,RegionName,RegionType,StateName,2026-10-31,2026-11-30
394347,9,"Atlanta, GA",msa,GA,401000.2,402500.4
394300,900,"Stopped, GA",msa,GA,100000,
`;
const COUNTY = `RegionID,SizeRank,RegionName,RegionType,StateName,State,Metro,StateCodeFIPS,MunicipalCodeFIPS,2026-11-30
1,1,Fulton County,county,GA,GA,"Atlanta-Sandy Springs-Alpharetta, GA",13,121,379950
2,2,Forsyth County,county,GA,GA,"Atlanta-Sandy Springs-Alpharetta, GA",13,117,615000
3,3,Autauga County,county,AL,AL,"Montgomery, AL",1,1,220000
`;
const ATLANTA = 'Atlanta-Sandy Springs-Roswell, GA';
const MINUTES = `GEO_ID|B08013_E001|B08013_M001
0100000US|4000000000|1
310M700US12060|85814413|1054266
0500000US13121|12221780|420055
0500000US13117|3300000|9
0500000US13119||
`;
const WORKERS = `GEO_ID|B08303_E001|B08303_M001
310M700US12060|2648593|23087
0500000US13121|441221|10171
0500000US13117|100000|9
`;
const TABLES = {
  metro: zillowValues(METRO),
  county: zillowValues(COUNTY),
  commutes: acsCommutes(MINUTES, WORKERS, 2025),
};
const NOAA = [
  {
    STATION: 'USW00013874',
    'ANN-TMAX-AVGNDS-GRTH090': '    47.1',
    'ANN-PRCP-AVGNDS-GE001HI': '   116.3',
  },
];

describe("Zillow's files", () => {
  it('give the newest month of an area by its first city, and no area whose line stopped', () => {
    expect([...TABLES.metro]).toEqual([
      ['atlanta|GA', { value: 402500, asOf: '2026-11-30', source: 'Zillow, November 2026' }],
    ]);
  });

  it('give a county by its code, whole', () => {
    expect([...TABLES.county.keys()]).toEqual(['13121', '13117', '01001']);
  });

  it('are refused without their months', () => {
    expect(() => zillowValues('<!DOCTYPE html>')).toThrow();
  });
});

describe("the Census Bureau's commute", () => {
  it('is the minutes over the people, of an area and of a county', () => {
    expect([...TABLES.commutes]).toEqual([
      ['31:12060', { value: 32.4, asOf: '2025', source: 'U.S. Census Bureau, ACS 2025' }],
      ['05:13121', { value: 27.7, asOf: '2025', source: 'U.S. Census Bureau, ACS 2025' }],
      ['05:13117', { value: 33, asOf: '2025', source: 'U.S. Census Bureau, ACS 2025' }],
    ]);
  });
});

describe("NOAA's normals", () => {
  it('reads the padded numbers', () => {
    const { hotDays, wetDays } = parseNoaaNormals(NOAA);
    expect(hotDays?.value).toBe(47.1);
    expect(wetDays?.value).toBe(116.3);
    expect(hotDays?.source).toBe('NOAA, 1991–2020 climate normals');
  });

  it('leaves out a normal the station does not have', () => {
    expect(parseNoaaNormals([{ 'ANN-TMAX-AVGNDS-GRTH090': '-9999', STATION: 'x' }])).toEqual({});
    expect(parseNoaaNormals([])).toEqual({});
  });
});

describe("the card's cells", () => {
  const card = {
    price: TABLES.metro.get('atlanta|GA'),
    commute: TABLES.commutes.get('31:12060'),
    ...parseNoaaNormals(NOAA),
  };

  it('are the four in order, worded as the card prints them', () => {
    expect(areaFigureCells(card)).toEqual([
      {
        value: '$403K',
        label: 'median price',
        topic: 'cost',
        source: 'Zillow, November 2026',
      },
      {
        value: '32 min',
        label: 'avg commute',
        topic: 'convenience',
        source: 'U.S. Census Bureau, ACS 2025',
      },
      { value: '47', label: 'days at 90°F', source: 'NOAA, 1991–2020 climate normals' },
      { value: '116', label: 'wet days a year', source: 'NOAA, 1991–2020 climate normals' },
    ]);
  });

  it('leave out a figure that is missing', () => {
    expect(areaFigureCells({ commute: card.commute }).map((c) => c.label)).toEqual(['avg commute']);
  });

  it('are read back from page_data, and an empty or broken card is no card', () => {
    expect(readAreaCard({ around: {}, card })).toEqual(card);
    expect(readAreaCard({ card: {} })).toBeNull();
    expect(readAreaCard({ card: { price: { value: 'x' } } })).toBeNull();
    expect(readAreaCard(null)).toBeNull();
  });

  it('keep the card when what is behind a figure cannot be read, and have no detail without it', () => {
    expect(readAreaCard({ card: { ...card, months: { rows: [] }, priceByCounty: 'x' } })).toEqual(
      card,
    );
    expect(areaFigureDetail(card)).toBeUndefined();
  });
});

/** NOAA's monthly answer: a row a month, numbers as padded strings. */
const MONTHLY = Array.from({ length: 12 }, (_, i) => ({
  DATE: String(i + 1).padStart(2, '0'),
  STATION: 'USW00013874',
  'MLY-TMAX-NORMAL': `    ${(54 + i).toFixed(1)}`,
  'MLY-TMIN-NORMAL': `    ${(35.6 + i).toFixed(1)}`,
  'MLY-PRCP-AVGNDS-GE001HI': '    11.1',
}));
const NAMES = {
  features: [
    { attributes: { GEOID: '13121', NAME: 'Fulton County' } },
    { attributes: { GEOID: '13117', NAME: 'Forsyth County' } },
    { attributes: { GEOID: '13085', NAME: 'Dawson County' } },
  ],
};

describe("NOAA's twelve months", () => {
  it('are the high, the low and the wet days of each, January first', () => {
    const months = parseNoaaMonths([...MONTHLY].reverse());
    expect(months?.rows).toHaveLength(12);
    expect(months?.rows[0]).toEqual({ month: 1, high: 54, low: 35.6, wetDays: 11.1 });
    expect(months?.rows[11]?.month).toBe(12);
    expect(months?.source).toBe('NOAA, 1991–2020 climate normals');
  });

  it('keep a low below zero, and are nothing with a month missing or unmeasured', () => {
    const cold = MONTHLY.map((m, i) => (i === 0 ? { ...m, 'MLY-TMIN-NORMAL': '    -3.2' } : m));
    expect(parseNoaaMonths(cold)?.rows[0]?.low).toBe(-3.2);
    expect(parseNoaaMonths(MONTHLY.slice(1))).toBeUndefined();
    const gap = MONTHLY.map((m, i) => (i === 3 ? { ...m, 'MLY-TMAX-NORMAL': ' -9999.0' } : m));
    expect(parseNoaaMonths(gap)).toBeUndefined();
    expect(parseNoaaMonths(null)).toBeUndefined();
  });
});

describe('the counties of an area', () => {
  it('are named without their state where all are in one, with it where not', () => {
    expect(parseCountyNames(NAMES).get('13121')).toBe('Fulton County');
    const two = {
      features: [
        { attributes: { GEOID: '36061', NAME: 'New York County' } },
        { attributes: { GEOID: '34003', NAME: 'Bergen County' } },
      ],
    };
    expect([...parseCountyNames(two)]).toEqual([
      ['36061', 'New York County, NY'],
      ['34003', 'Bergen County, NJ'],
    ]);
    expect(parseCountyNames(null).size).toBe(0);
  });

  it('are priced dearest first, and only those of the newest month', () => {
    const at = (asOf: string, value: number) => ({
      value,
      asOf,
      source: `Zillow, ${asOf === '2026-11-01' ? 'November' : 'June'} 2026`,
    });
    expect(
      countyPrices([
        { name: 'Fulton County', figure: at('2026-11-01', 379950) },
        { name: 'Stale County', figure: at('2026-06-01', 900000) },
        { name: 'Forsyth County', figure: at('2026-11-01', 615000) },
      ]),
    ).toEqual({
      rows: [
        { name: 'Forsyth County', value: 615000 },
        { name: 'Fulton County', value: 379950 },
      ],
      asOf: '2026-11-01',
      source: 'Zillow, November 2026',
    });
    expect(countyPrices([])).toBeUndefined();
  });
});

describe('asking the sources', () => {
  const answer = (url: string): Response => {
    if (url.includes('normals-monthly')) return new Response(JSON.stringify(MONTHLY));
    if (url.includes('tigerweb')) return new Response(JSON.stringify(NAMES));
    if (url.includes('ncei.noaa.gov')) return new Response(JSON.stringify(NOAA));
    return new Response('', { status: 500 });
  };

  it('finds all four, and what is behind them', async () => {
    const fetcher = vi.fn(async (url: string | URL | Request) => answer(String(url)));
    const found = await fetchAreaFigures(
      { cbsa_code: '12060', census_name: ATLANTA, counties: ['13121', '13117', '13085'] },
      TABLES,
      { fetcher },
    );
    expect(found.missing).toEqual([]);
    expect(areaFigureCells(found.card).map((c) => c.value)).toEqual([
      '$403K',
      '32 min',
      '47',
      '116',
    ]);
    // Behind them: the counties with a price, the counties the survey covers
    // (not Dawson, of fewer than 65,000 people), and the twelve months.
    expect(found.card.priceByCounty?.rows.map((r) => r.name)).toEqual([
      'Forsyth County',
      'Fulton County',
    ]);
    expect(found.card.commuteByCounty?.rows).toHaveLength(2);
    expect(found.card.months?.rows).toHaveLength(12);
    // Every county by name, the ones with no price or commute too.
    expect(found.card.counties).toContain('Dawson County');
    expect(found.card.counties).toHaveLength(3);
    expect(areaFigureDetail(found.card)).toEqual({
      priceByCounty: {
        rows: found.card.priceByCounty?.rows,
        source: 'Zillow, November 2026',
      },
      commuteByCounty: {
        rows: found.card.commuteByCounty?.rows,
        source: 'U.S. Census Bureau, ACS 2025',
      },
      months: { rows: found.card.months?.rows, source: 'NOAA, 1991–2020 climate normals' },
    });
  });

  it('says which figures an area without a station, or a source that fails, goes without', async () => {
    const fetcher = vi.fn(async () => Promise.reject(new Error('down')));
    const found = await fetchAreaFigures({ cbsa_code: '99999', census_name: ATLANTA }, TABLES, {
      fetcher,
    });
    expect(Object.keys(found.card)).toEqual(['price']);
    // Of a code the survey does not know: the commute, the station, and the counties it was given none of.
    expect(found.missing).toHaveLength(3);
    expect(found.missing.join(' ')).toMatch(/no weather station is listed for 99999/);
  });

  it("has the survey's home value where Zillow has no row, and says so", async () => {
    const surveyed = acsHomeValues(
      'GEO_ID|B25077_E001|B25077_M001\n310M700US19430|235800|5641\n1600000US1319000|1|1',
      2025,
    );
    const found = await fetchAreaFigures(
      { cbsa_code: '19430', census_name: 'Dayton-Kettering-Beavercreek, OH' },
      { ...TABLES, surveyed },
      { fetcher: vi.fn(async () => new Response('[]')) },
    );
    expect(found.card.price).toEqual({
      value: 235800,
      asOf: '2025',
      source: 'U.S. Census Bureau, ACS 2025',
    });
  });

  it('asks nothing of an area with no code', async () => {
    const fetcher = vi.fn();
    const found = await fetchAreaFigures({ cbsa_code: null, census_name: null }, TABLES, {
      fetcher,
    });
    expect(fetcher).not.toHaveBeenCalled();
    expect(found.card).toEqual({});
  });
});
