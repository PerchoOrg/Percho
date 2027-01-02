import { describe, expect, it } from 'vitest';
import {
  type CityReports,
  type Force,
  areaCrimeOf,
  countiesOf,
  forceIn,
  readAreaCrime,
  townsIn,
} from './area-crime';

const towns = townsIn({
  places: [
    'STATE|STATEFP|COUNTYFP|COUNTYNAME|PLACEFP|PLACENS|PLACENAME|TYPE|CLASSFP|FUNCSTAT',
    'MA|25|017|Middlesex County|11000|1|Cambridge city|INCORPORATED PLACE|C5|A',
    'MA|25|017|Middlesex County|37490|1|Lowell city|INCORPORATED PLACE|C5|A',
    'NY|36|061|New York County|51000|1|New York city|INCORPORATED PLACE|C7|A',
    'NY|36|081|Queens County|51000|1|New York city|INCORPORATED PLACE|C7|A',
  ].join('\n'),
  towns: [
    'STATE|STATEFP|COUNTYFP|COUNTYNAME|COUSUBFP|COUSUBNS|COUSUBNAME|CLASSFP|FUNCSTAT',
    'MA|25|017|Middlesex County|35215|1|Lexington town|T1|A',
    'AL|01|001|Autauga County|90171|1|Autaugaville CCD|Z5|S',
  ].join('\n'),
  connecticut:
    '09|001|Fairfield County|120|Greater Bridgeport Planning Region|26620|0900126620|0912026620|Fairfield town|1|43|A|T1',
});
const force = (state: string, city: string, county = ''): Force => ({ state, city, county });

describe('townsIn', () => {
  it("knows a town by its name alone, and Connecticut's by the region its county is now", () => {
    expect(towns.get('MA|lexington')).toEqual(new Set(['25017']));
    expect(towns.get('CT|fairfield')).toEqual(new Set(['09120']));
    expect(towns.has('AL|autaugaville ccd')).toBe(false);
  });
});

describe('countiesOf', () => {
  const of = countiesOf(
    [force('MA', 'CAMBRIDGE', '009'), force('MA', 'LOWELL', '009'), force('MA', 'NO SUCH', '009')],
    towns,
  );

  it("reads the FBI's county number off the towns whose county is known", () => {
    expect(of(force('MA', 'TOWN WITH ANOTHER NAME', '009'))).toEqual(['25017']);
  });

  it('goes by the name where there is no number: New York is in each of its counties', () => {
    expect(of(force('NY', 'NEW YORK', '00'))).toEqual(['36061', '36081']);
    expect(of(force('CT', 'FAIRFIELD', '00'))).toEqual(['09120']);
  });
});

describe('forceIn', () => {
  const line = (group: string) =>
    `120MA00911${group}125       Y        000000309012100012163400910600000`
      .padEnd(120)
      .concat('CAMBRIDGE'.padEnd(24));

  it("is a city's force, never a county's", () => {
    expect(forceIn(line('2 '))).toEqual({ state: 'MA', city: 'CAMBRIDGE', county: '009' });
    expect(forceIn(line('9A'))).toBeNull();
  });
});

describe('areaCrimeOf', () => {
  const city = (violent: number | null, over: Partial<CityReports> = {}): CityReports => ({
    state: 'MA',
    counties: ['25017'],
    people: 20_000,
    violent,
    ...over,
  });
  const area = { state: 'MA', counties: ['25017', '33015'] };
  const of = { year: 2025, against: 'Massachusetts', stateRate: 300, usRate: 350 };

  it('has a dot for each city of its own state big enough and with a whole year', () => {
    const crime = areaCrimeOf(
      area,
      [
        city(60),
        city(20),
        city(40),
        city(10),
        city(80),
        city(null),
        city(99, { people: 9_999 }),
        city(99, { state: 'NH', counties: ['33015'] }),
        city(99, { counties: ['25027'] }),
      ],
      of,
    );
    expect(crime).toEqual({ ...of, rates: [50, 100, 200, 300, 400], cities: 6 });
    expect(readAreaCrime({ crime })).toEqual(crime);
  });

  it('is nothing where fewer than five have one', () => {
    expect(areaCrimeOf(area, [city(1), city(2), city(3), city(4)], of)).toBeNull();
    expect(readAreaCrime({})).toBeUndefined();
  });
});
