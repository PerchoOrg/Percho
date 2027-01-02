import { describe, expect, it } from 'vitest';
import {
  cityPeople,
  cityPeopleFigure,
  limitsPeople,
  peopleByCity,
  peopleShort,
  withPeopleStat,
  zipCityCounts,
  zipsOf,
} from './population';

const sale = (City: string, PostalCode: string, StateOrProvince = 'GA') => ({
  City,
  PostalCode,
  StateOrProvince,
});

describe('a city’s people by ZIP code (phase1113)', () => {
  it('counts the sales each ZIP files under each city, by five-digit ZIP', () => {
    const counts = zipCityCounts([
      sale('Cumming', '30040'),
      sale('Cumming', '30040-1234'),
      sale('cumming ', '30040'),
      sale('Suwanee', '30024'),
      sale('', '30024'),
      sale('Suwanee', 'n/a'),
    ]);
    expect(counts.get('30040')?.get('cumming|GA')).toBe(3);
    expect(counts.get('30024')?.get('suwanee|GA')).toBe(1);
    expect(counts.size).toBe(2);
  });

  it('shares a ZIP’s people among the cities its sales name, by their share', () => {
    const counts = zipCityCounts([
      ...Array.from({ length: 6 }, () => sale('Duluth', '30097')),
      ...Array.from({ length: 4 }, () => sale('Johns Creek', '30097')),
      ...Array.from({ length: 10 }, () => sale('Johns Creek', '30022')),
    ]);
    const people = new Map([
      ['30097', 50_000],
      ['30022', 70_000],
    ]);
    const cities = [
      { slug: 'duluth-ga', name: 'Duluth', state: 'GA' },
      { slug: 'johns-creek-ga', name: 'Johns Creek', state: 'GA' },
    ];
    expect(peopleByCity(counts, people, cities)).toEqual({
      'duluth-ga': { people: 30_000, zips: 1 },
      'johns-creek-ga': { people: 90_000, zips: 2 },
    });
  });

  it('leaves out a stray name under five per cent of a ZIP’s sales, and cities no sale names', () => {
    const counts = zipCityCounts([
      ...Array.from({ length: 99 }, () => sale('Cumming', '30041')),
      sale('Atlanta', '30041'),
    ]);
    const out = peopleByCity(counts, new Map([['30041', 80_000]]), [
      { slug: 'atlanta-ga', name: 'Atlanta', state: 'GA' },
      { slug: 'cumming-ga', name: 'Cumming', state: 'GA' },
      { slug: 'hoschton-ga', name: 'Hoschton', state: 'GA' },
    ]);
    expect(out).toEqual({ 'cumming-ga': { people: 79_200, zips: 1 } });
  });

  it('says thousands as K and a million as M; a small town’s count whole', () => {
    expect(peopleShort(151_240)).toBe('151K');
    expect(peopleShort(20_786)).toBe('21K');
    expect(peopleShort(1_480_000)).toBe('1.5M');
    expect(peopleShort(2_666)).toBe('2,666');
  });
});

describe('the card’s figure: the larger of the two counts (phase1113)', () => {
  it('takes the ZIP codes’ count where the addresses reach past the city, else the city’s own', () => {
    // Cumming: 12,494 within its limits, ~199K where its addresses are.
    expect(cityPeopleFigure(198_591, 12_494)).toEqual({ people: 198_591, basis: 'zip' });
    // Sandy Springs: its addresses mostly say "Atlanta".
    expect(cityPeopleFigure(31_133, 108_080)).toEqual({ people: 108_080, basis: 'limits' });
    expect(cityPeopleFigure(undefined, 2_666)).toEqual({ people: 2_666, basis: 'limits' });
    expect(cityPeopleFigure(26_099, undefined)).toEqual({ people: 26_099, basis: 'zip' });
    expect(cityPeopleFigure(undefined, undefined)).toBeNull();
  });

  it('reads the city’s own count from its profile — "Population", or "City of <name>"', () => {
    expect(limitsPeople([{ label: 'Population', value: '20,786' }], 'Suwanee')).toBe(20_786);
    expect(
      limitsPeople(
        [
          { label: 'Forsyth County', value: '280,096' },
          { label: 'City of Cumming', value: '12,494' },
        ],
        'Cumming',
      ),
    ).toBe(12_494);
    expect(limitsPeople([{ label: 'Median rent', value: '$1,885' }], 'Suwanee')).toBeUndefined();
    expect(limitsPeople(undefined, 'Suwanee')).toBeUndefined();
  });

  it('puts a ZIP-code count on the page first; the city’s own is there already', () => {
    const stats = [{ label: 'Population', value: '20,786', note: '2020 census' }];
    expect(
      withPeopleStat(stats, { people: 86_274, basis: 'zip', release: 'ACS 2020–2024' })[0],
    ).toEqual({
      label: 'People in its ZIP codes',
      value: '86,300',
      note: 'ACS 2020–2024 · where its addresses are',
    });
    expect(
      withPeopleStat(stats, { people: 108_080, basis: 'limits', release: 'ACS 2020–2024' }),
    ).toEqual(stats);
    expect(withPeopleStat(stats, undefined)).toEqual(stats);
  });
});

describe('a city with no film (phase1690)', () => {
  const file = {
    computedAt: '2027-01-02',
    months: 24,
    zips: {
      '30277': { 'sharpsburg|GA': 300, 'newnan|GA': 20 },
      '30265': { 'newnan|GA': 500, 'sharpsburg|GA': 400 },
      '30263': { 'newnan|GA': 900, 'sharpsburg|GA': 3 },
    },
    people: {},
    release: 'ACS 2020–2024',
  };

  it('has the ZIPs its addresses are in, the one it has most of first', () => {
    expect(zipsOf(file, { name: 'Sharpsburg', state: 'GA' })).toEqual(['30265', '30277']);
    expect(zipsOf(file, { name: 'Woolsey', state: 'GA' })).toEqual([]);
  });

  it('has its people from its row, and a filmed city from the file', () => {
    const people = {
      people: 38_000,
      basis: 'zip',
      byZip: 38_000,
      zips: 2,
      release: 'ACS 2020–2024',
    };
    expect(cityPeople('sharpsburg-ga', { people })).toEqual(people);
    expect(cityPeople('sharpsburg-ga', { people: { people: 0 } })).toBeUndefined();
    expect(cityPeople('sharpsburg-ga')).toBeUndefined();
    expect(cityPeople('alpharetta-ga', { people })?.people).not.toBe(38_000);
  });
});
