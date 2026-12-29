import { describe, expect, it, vi } from 'vitest';
import {
  areaFigureCells,
  fetchAreaFigures,
  parseAcsCommute,
  parseFredSeries,
  parseNoaaNormals,
  parseReporterCommute,
  readAreaCard,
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
});

describe('asking the sources', () => {
  const answer = (url: string): Response => {
    if (url.includes('fred.stlouisfed.org')) return new Response(FRED);
    // The newest year is not out yet: the Census API sends a page.
    if (url.includes('/data/2025/')) return new Response('<html>', { status: 404 });
    if (url.includes('/data/2024/')) return new Response(JSON.stringify(ACS));
    if (url.includes('ncei.noaa.gov')) return new Response(JSON.stringify(NOAA));
    return new Response('', { status: 500 });
  };

  it('finds all four, the commute from the newest year that answers', async () => {
    const fetcher = vi.fn(async (url: string | URL | Request) => answer(String(url)));
    const found = await fetchAreaFigures({ cbsa_code: '12060' }, { fetcher, thisYear: 2026 });
    expect(found.missing).toEqual([]);
    expect(areaFigureCells(found.card).map((c) => c.value)).toEqual([
      '$403K',
      '32 min',
      '47',
      '116',
    ]);
    expect(found.card.commute?.asOf).toBe('2024');
  });

  it('says which figures an area without a station, or a source that fails, goes without', async () => {
    const fetcher = vi.fn(async (url: string | URL | Request) =>
      String(url).includes('census') ? Promise.reject(new Error('down')) : answer(String(url)),
    );
    const found = await fetchAreaFigures({ cbsa_code: '38060' }, { fetcher, thisYear: 2026 });
    expect(Object.keys(found.card)).toEqual(['price']);
    expect(found.missing).toHaveLength(2);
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
