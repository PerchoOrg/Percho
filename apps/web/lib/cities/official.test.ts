import { describe, expect, it } from 'vitest';
import {
  type CityOfficial,
  countyDistrict,
  graduationOf,
  joinYears,
  placeKey,
  yearlyPeople,
} from './official';

describe('placeKey', () => {
  it('is the place without what kind of place it is', () => {
    expect(placeKey('Peachtree City city')).toBe('peachtree city');
    expect(placeKey('South Fulton city, GA')).toBe('south fulton');
    expect(placeKey('Redan CDP, GA')).toBe('redan');
    expect(placeKey('Tyrone town')).toBe('tyrone');
    expect(placeKey('Macon-Bibb County')).toBe('macon-bibb county');
    expect(placeKey('Peachtree City')).toBe('peachtree city');
  });
});

describe('joinYears', () => {
  it('runs two decades together', () => {
    const before = { from: 2008, counts: [34_301, 34_183] };
    expect(joinYears(before, { from: 2010, counts: [34_577, 34_782] })).toEqual({
      from: 2008,
      counts: [34_301, 34_183, 34_577, 34_782],
    });
  });

  it('begins again where the city took in its neighbours', () => {
    const after = { from: 2010, counts: [27_000, 27_157] };
    expect(joinYears({ from: 2008, counts: [9_764, 9_856] }, after)).toEqual(after);
  });

  it('begins again where a year is missing between them', () => {
    const after = { from: 2020, counts: [39_485, 39_728] };
    expect(joinYears({ from: 2000, counts: [39_000, 39_100] }, after)).toEqual(after);
    expect(joinYears(undefined, after)).toEqual(after);
  });
});

describe('yearlyPeople', () => {
  it('says the newest count and the change since the first', () => {
    const made = yearlyPeople({ from: 2023, counts: [40_000, 41_000, 42_000] });
    expect(made?.stat).toEqual({ label: 'Population', value: '42,000', note: '2025 estimate' });
    expect(made?.growth.takeaway).toBe('+5% since 2023');
    expect(made?.growth.series[2]).toEqual({ label: '2025', value: 42_000 });
  });

  it('says a loss as one', () => {
    expect(yearlyPeople({ from: 2023, counts: [100, 99, 94] })?.growth.takeaway).toBe(
      '-6% since 2023',
    );
  });

  it('is nothing from too few years, or none', () => {
    expect(yearlyPeople({ from: 2024, counts: [10, 11] })).toBeNull();
    expect(yearlyPeople(undefined)).toBeNull();
  });
});

describe('graduationOf', () => {
  const file: CityOfficial['graduation'] = {
    classOf: 2025,
    schools: {
      'GA-656-0182': { pct: 98.2, pupils: 449 },
      'GA-656-0398': { pct: 89.5, pupils: 371 },
      'GA-656-0001': { pct: 95, pupils: 300 },
      'GA-656-0002': { pct: 94, pupils: 200 },
      'GA-656-0009': { pct: 100, pupils: 12 },
      'GA-761-0003': { pct: 100, pupils: 900 },
    },
    districts: { 'GA-656': { name: 'Fayette County', pct: 95.3, pupils: 1712 } },
    state: { GA: { pct: 87.2, pupils: 142_070 } },
  };
  const school = (name: string, n: string) => ({ name, id: `GA-656-${n}` });

  it("sets the city's high schools beside their district, the largest classes first", () => {
    const made = graduationOf(
      file,
      'GA',
      [
        school('Fourth High School', '0002'),
        school('Third High School', '0001'),
        school('Fayette County High School', '0398'),
        school('McIntosh High School', '0182'),
        school('Open Campus', '0009'),
        // Atlanta's, over the line.
        { name: 'Therrell High School', id: 'GA-761-0003' },
      ],
      'GA-656',
    );
    expect(made?.measure).toBe('Graduate in 4 years · class of 2025');
    expect(made?.rows).toEqual([
      { label: 'McIntosh HS', pct: 98.2, display: '98.2%' },
      { label: 'Fayette County HS', pct: 89.5, display: '89.5%' },
      { label: 'Third HS', pct: 95, display: '95.0%' },
      { label: 'Fayette district', pct: 95.3, display: '95.3%', baseline: true },
    ]);
  });

  it('leaves the program off a school’s name', () => {
    const made = graduationOf(
      file,
      'GA',
      [school('Arabia Mountain High School - Academy of Engineering', '0182')],
      'GA-656',
    );
    expect(made?.rows[0]?.label).toBe('Arabia Mountain HS');
  });

  it('sets the district beside the state where the city has no high school', () => {
    expect(graduationOf(file, 'GA', [], 'GA-656')?.rows).toEqual([
      { label: 'Fayette district', pct: 95.3, display: '95.3%' },
      { label: 'Georgia', pct: 87.2, display: '87.2%', baseline: true },
    ]);
    expect(graduationOf(file, 'GA', [], undefined)).toBeNull();
  });

  it('sets a district’s only high school beside the state (phase1690)', () => {
    const one = {
      ...file,
      schools: { 'GA-763-0201': { pct: 99.5, pupils: 190 } },
      districts: { 'GA-763': { name: 'Bremen City', pct: 99.5, pupils: 190 } },
    };
    expect(
      graduationOf(one, 'GA', [{ name: 'Bremen High School', id: 'GA-763-0201' }], 'GA-763')?.rows,
    ).toEqual([
      { label: 'Bremen HS', pct: 99.5, display: '99.5%' },
      { label: 'Georgia', pct: 87.2, display: '87.2%', baseline: true },
    ]);
  });

  it('finds a county’s own district by its name', () => {
    expect(countyDistrict(file, 'GA', 'Fayette')).toBe('GA-656');
    expect(countyDistrict(file, 'GA', 'Pike')).toBeUndefined();
    expect(countyDistrict(file, 'WA', 'Fayette')).toBeUndefined();
  });
});
