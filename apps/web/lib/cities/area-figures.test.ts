import { describe, expect, it, vi } from 'vitest';
import {
  areaFigureCells,
  areaFigureDetail,
  countyPrices,
  fetchAreaFigures,
  parseAcsCommute,
  parseFredSeries,
  parseNoaaMonths,
  parseNoaaNormals,
  parseReporterCommute,
  parseReporterCountyCommutes,
  parseReporterCountyNames,
  readAreaCard,
  reporterLeftOut,
} from './area-figures';

const FRED = `observation_date,MEDLISPRI12060
2026-09-01,415000
2026-10-01,412000
2026-11-01,402500
2026-12-01,.
`;
const ACS = [
  ['NAME', 'S0801_C01_046E', 'metropolitan statistical area/micropolitan statistical area'],
  ['Atlanta-Sandy Springs-Roswell, GA Metro Area', '32.4', '12060'],
];
const NOAA = [
  {
    STATION: 'USW00013874',
    'ANN-TMAX-AVGNDS-GRTH090': '    47.1',
    'ANN-PRCP-AVGNDS-GE001HI': '   116.3',
  },
];

describe("FRED's series", () => {
  it('gives its newest month that has a value, with the month in words', () => {
    expect(parseFredSeries(FRED)).toEqual({
      value: 402500,
      asOf: '2026-11-01',
      source: 'Realtor.com, November 2026',
    });
  });

  it('is nothing when the answer is a page, or has no value at all', () => {
    expect(parseFredSeries('<!DOCTYPE html><title>Error - St. Louis Fed</title>')).toBeNull();
    expect(parseFredSeries('observation_date,MEDLISPRI1\n2026-11-01,.\n')).toBeNull();
  });
});

describe("the Census Bureau's commute", () => {
  it('is read by its variable, wherever the column stands', () => {
    expect(parseAcsCommute(ACS, 2024)).toEqual({
      value: 32.4,
      asOf: '2024',
      source: 'U.S. Census Bureau, ACS 2024',
    });
  });

  it('is nothing for a missing value, another table or no answer', () => {
    expect(parseAcsCommute([ACS[0], ['x', '-666666666', '12060']], 2024)).toBeNull();
    expect(parseAcsCommute([['NAME'], ['x']], 2024)).toBeNull();
    expect(parseAcsCommute(null, 2024)).toBeNull();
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
    price: parseFredSeries(FRED) ?? undefined,
    commute: parseAcsCommute(ACS, 2024) ?? undefined,
    ...parseNoaaNormals(NOAA),
  };

  it('are the four in order, worded as the card prints them', () => {
    expect(areaFigureCells(card)).toEqual([
      {
        value: '$403K',
        label: 'median price',
        topic: 'cost',
        source: 'Realtor.com, November 2026',
      },
      {
        value: '32 min',
        label: 'avg commute',
        topic: 'convenience',
        source: 'U.S. Census Bureau, ACS 2024',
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
  release: { id: 'acs2024_5yr', years: '2020-2024' },
  geography: {
    '05000US13121': { name: 'Fulton County, GA' },
    '05000US13117': { name: 'Forsyth County, GA' },
    '05000US13085': { name: 'Dawson County, GA' },
  },
};
const LEFT_OUT = {
  error:
    "None of the releases had all the requested geo_ids: The ACS 2024 1-year release doesn't include GeoID(s) 05000US13085.",
};
const COUNTY_COMMUTES = {
  release: { id: 'acs2024_1yr', years: '2024' },
  data: {
    '05000US13121': {
      B08013: { estimate: { B08013001: 11116395 } },
      B08303: { estimate: { B08303001: 401789 } },
    },
    '05000US13117': {
      B08013: { estimate: { B08013001: 3300000 } },
      B08303: { estimate: { B08303001: 100000 } },
    },
  },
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
    expect(parseReporterCountyNames(NAMES).get('13121')).toBe('Fulton County');
    const two = {
      geography: {
        '05000US36061': { name: 'New York County, NY' },
        '05000US34003': { name: 'Bergen County, NJ' },
        '31000US35620': { name: 'New York Metro Area' },
      },
    };
    expect([...parseReporterCountyNames(two)]).toEqual([
      ['36061', 'New York County, NY'],
      ['34003', 'Bergen County, NJ'],
    ]);
    expect(parseReporterCountyNames(null).size).toBe(0);
  });

  it('are read out of the refusal that names the ones a release lacks', () => {
    expect(reporterLeftOut(LEFT_OUT)).toEqual(['13085']);
    expect(reporterLeftOut({ error: "The acs2029_1yr release isn't supported." })).toEqual([]);
    expect(reporterLeftOut(COUNTY_COMMUTES)).toEqual([]);
  });

  it('have their commute from a 1-year release only, longest first', () => {
    const names = parseReporterCountyNames(NAMES);
    expect(parseReporterCountyCommutes(COUNTY_COMMUTES, names)).toEqual({
      rows: [
        { name: 'Forsyth County', minutes: 33 },
        { name: 'Fulton County', minutes: 27.7 },
      ],
      asOf: '2024',
      source: 'U.S. Census Bureau, ACS 2024',
    });
    expect(
      parseReporterCountyCommutes({ ...COUNTY_COMMUTES, release: NAMES.release }, names),
    ).toBeUndefined();
    expect(parseReporterCountyCommutes(LEFT_OUT, names)).toBeUndefined();
  });

  it('are priced dearest first, and only those of the newest month', () => {
    const at = (asOf: string, value: number) => ({
      value,
      asOf,
      source: `Realtor.com, ${asOf === '2026-11-01' ? 'November' : 'June'} 2026`,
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
      source: 'Realtor.com, November 2026',
    });
    expect(countyPrices([])).toBeUndefined();
  });
});

describe('asking the sources', () => {
  const answer = (url: string): Response => {
    // Dawson County has too few listings for a series.
    if (url.includes('MEDLISPRI13085')) return new Response('<html>', { status: 404 });
    if (url.includes('fred.stlouisfed.org')) return new Response(FRED);
    if (url.includes('normals-monthly')) return new Response(JSON.stringify(MONTHLY));
    if (url.includes('table_ids=B01003')) return new Response(JSON.stringify(NAMES));
    if (url.includes('acs2025_1yr'))
      return new Response(JSON.stringify({ error: "The acs2025_1yr release isn't supported." }), {
        status: 400,
      });
    if (url.includes('acs2024_1yr'))
      return url.includes('05000US13085')
        ? new Response(JSON.stringify(LEFT_OUT), { status: 400 })
        : new Response(JSON.stringify(COUNTY_COMMUTES));
    // The newest year is not out yet: the Census API sends a page.
    if (url.includes('/data/2025/')) return new Response('<html>', { status: 404 });
    if (url.includes('/data/2024/')) return new Response(JSON.stringify(ACS));
    if (url.includes('ncei.noaa.gov')) return new Response(JSON.stringify(NOAA));
    return new Response('', { status: 500 });
  };

  it('finds all four, the commute from the newest year that answers', async () => {
    const fetcher = vi.fn(async (url: string | URL | Request) => answer(String(url)));
    const found = await fetchAreaFigures(
      { cbsa_code: '12060', counties: ['13121', '13117', '13085'] },
      { fetcher, thisYear: 2026 },
    );
    expect(found.missing).toEqual([]);
    expect(areaFigureCells(found.card).map((c) => c.value)).toEqual([
      '$403K',
      '32 min',
      '47',
      '116',
    ]);
    expect(found.card.commute?.asOf).toBe('2024');
    // Behind them: the counties that have a series, the counties the 1-year
    // survey covers (asked again without Dawson), and the twelve months.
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
        source: 'Realtor.com, November 2026',
      },
      commuteByCounty: {
        rows: found.card.commuteByCounty?.rows,
        source: 'U.S. Census Bureau, ACS 2024',
      },
      months: { rows: found.card.months?.rows, source: 'NOAA, 1991–2020 climate normals' },
    });
  });

  it('says which figures an area without a station, or a source that fails, goes without', async () => {
    const fetcher = vi.fn(async (url: string | URL | Request) =>
      String(url).includes('census') ? Promise.reject(new Error('down')) : answer(String(url)),
    );
    const found = await fetchAreaFigures({ cbsa_code: '38060' }, { fetcher, thisYear: 2026 });
    expect(Object.keys(found.card)).toEqual(['price']);
    // The commute, the station, and the counties it was given none of.
    expect(found.missing).toHaveLength(3);
    expect(found.missing.join(' ')).toMatch(/no weather station is listed for 38060/);
  });

  it('asks nothing of an area with no code', async () => {
    const fetcher = vi.fn();
    const found = await fetchAreaFigures({ cbsa_code: null }, { fetcher });
    expect(fetcher).not.toHaveBeenCalled();
    expect(found.card).toEqual({});
  });
});

describe('parseReporterCommute', () => {
  const body = {
    release: { id: 'acs2024_1yr', years: '2024' },
    data: {
      '31000US12060': {
        B08013: { estimate: { B08013001: 85690430 } },
        B08303: { estimate: { B08303001: 2648593 } },
      },
    },
  };

  it('is the minutes travelled over the workers who travel, to a tenth, with its year', () => {
    expect(parseReporterCommute(body, '12060')).toEqual({
      value: 32.4,
      asOf: '2024',
      source: 'U.S. Census Bureau, ACS 2024',
    });
  });

  it('is nothing for another area, a table short or no year', () => {
    expect(parseReporterCommute(body, '42660')).toBeNull();
    expect(parseReporterCommute({ ...body, release: {} }, '12060')).toBeNull();
    expect(
      parseReporterCommute({ release: body.release, data: { '31000US12060': {} } }, '12060'),
    ).toBeNull();
    expect(parseReporterCommute(null, '12060')).toBeNull();
  });
});
