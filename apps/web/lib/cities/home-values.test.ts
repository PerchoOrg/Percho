import { describe, expect, it } from 'vitest';
import { cityPlace, csvCells, metroKey, valueLine } from './home-values';

describe('metroKey', () => {
  it('is one for the names Zillow and the Census Bureau give a metro area', () => {
    const names = [
      'Atlanta, GA',
      'Atlanta-Sandy Springs-Alpharetta, GA',
      'Atlanta-Sandy Springs-Roswell, GA',
    ];
    expect(new Set(names.map(metroKey))).toEqual(new Set(['atlanta|GA']));
    expect(metroKey('Louisville/Jefferson County, KY-IN')).toBe(metroKey('Louisville, KY'));
  });
  it('is none for a name with no state', () => {
    expect(metroKey('United States')).toBeNull();
    expect(metroKey('')).toBeNull();
  });
});

describe('csvCells', () => {
  it('keeps a comma inside quotes', () => {
    expect(csvCells('394913,1,"New York, NY",msa,NY')).toEqual([
      '394913',
      '1',
      'New York, NY',
      'msa',
      'NY',
    ]);
  });
});

describe('valueLine', () => {
  const months = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
  it('starts at the first figure and fills a month left out', () => {
    expect(valueLine(months, ['', '100000.4', '', '110000', '120000'], '2026-11')).toEqual({
      from: '2026-08',
      prices: [100000, 105000, 110000, 120000],
    });
  });
  it('is none for a line that stopped', () => {
    expect(valueLine(months, ['1', '2', '3', '4', ''], '2026-11')).toBeNull();
    expect(valueLine(months, ['', '', '', '', '5'], '2026-11')).toBeNull();
  });
});

it('names a city the same however it is written', () => {
  expect(cityPlace('LaFayette ', 'GA')).toBe(cityPlace('Lafayette', 'ga'));
});
