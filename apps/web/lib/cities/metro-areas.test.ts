import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  type MetroAreaEntry,
  type SeededArea,
  metroAreaName,
  metroAreaRow,
  metroAreaSlug,
  seedChanges,
} from './metro-areas';

const list = JSON.parse(
  readFileSync(resolve(__dirname, '../../../../scripts/admin/data/metro-areas.json'), 'utf8'),
) as { source: string; of: number; areas: MetroAreaEntry[] };
const areas = list.areas;

const STATES =
  'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(
    ' ',
  );

describe('the country’s metro areas (phase1303: 「要cover全国范围」)', () => {
  it('is the hundred largest and the largest of each state they miss: 107', () => {
    expect(areas).toHaveLength(107);
    expect(areas.filter((a) => a.why === 'largest')).toHaveLength(100);
    expect(areas.filter((a) => a.why === 'largest').map((a) => a.rank)).toEqual(
      Array.from({ length: 100 }, (_, i) => i + 1),
    );
    expect(
      areas
        .filter((a) => a.why === 'state')
        .map((a) => a.core_state)
        .sort(),
    ).toEqual(['AK', 'ME', 'MT', 'ND', 'SD', 'VT', 'WY']);
  });

  it('reaches every state and the District', () => {
    const reached = new Set(areas.flatMap((a) => a.states));
    expect(STATES.filter((s) => !reached.has(s))).toEqual([]);
    // …and the hundred alone do not: the seven are why the list is 107.
    const byTheHundred = new Set(areas.filter((a) => a.why === 'largest').flatMap((a) => a.states));
    expect(STATES.filter((s) => !byTheHundred.has(s)).sort()).toEqual(
      ['AK', 'ME', 'MT', 'ND', 'SD', 'VT', 'WY'].sort(),
    );
  });

  it('names no area twice: not by its code, its name or its slug', () => {
    for (const key of [
      (a: MetroAreaEntry) => a.cbsa,
      (a: MetroAreaEntry) => a.census_name,
      metroAreaName,
      metroAreaSlug,
    ]) {
      const seen = areas.map(key);
      expect(seen.filter((v, i) => seen.indexOf(v) !== i)).toEqual([]);
    }
  });

  it('holds what a film needs of each: its counties, its people and a centre', () => {
    for (const a of areas) {
      expect(a.cbsa, a.census_name).toMatch(/^\d{5}$/);
      expect(a.counties.length, a.census_name).toBeGreaterThan(0);
      expect(
        a.counties.every((c) => /^\d{5}$/.test(c)),
        a.census_name,
      ).toBe(true);
      expect(a.population, a.census_name).toBeGreaterThan(50_000);
      expect(a.states, a.census_name).toContain(a.core_state);
      expect(Math.abs(a.lat), a.census_name).toBeGreaterThan(18);
      expect(a.lng, a.census_name).toBeLessThan(-66);
    }
    // Largest first, as the Census Bureau ranks them.
    expect(areas.map((a) => a.rank)).toEqual([...areas.map((a) => a.rank)].sort((x, y) => x - y));
  });

  it('keeps the two areas already filmed under their names and slugs', () => {
    const of = (cbsa: string) => areas.find((a) => a.cbsa === cbsa) as MetroAreaEntry;
    expect(metroAreaName(of('12060'))).toBe('Greater Atlanta');
    expect(metroAreaSlug(of('12060'))).toBe('greater-atlanta-ga');
    expect(metroAreaName(of('42660'))).toBe('Greater Seattle');
    expect(metroAreaSlug(of('42660'))).toBe('greater-seattle-wa');
  });

  it('says an area as people do where nobody says "Greater"', () => {
    const of = (cbsa: string) => areas.find((a) => a.cbsa === cbsa) as MetroAreaEntry;
    expect(metroAreaName(of('19100'))).toBe('Dallas–Fort Worth');
    expect(metroAreaSlug(of('19100'))).toBe('dallas-fort-worth-tx');
    expect(metroAreaName(of('34980'))).toBe('Greater Nashville');
    expect(metroAreaName(of('49180'))).toBe('Greater Winston-Salem');
    expect(metroAreaName(of('46520'))).toBe('Greater Honolulu');
    // Two Portlands: Oregon's is the larger.
    expect(metroAreaName(of('38900'))).toBe('Greater Portland');
    expect(metroAreaName(of('38860'))).toBe('Greater Portland, Maine');
  });
});

describe('seedChanges', () => {
  const atlanta = areas.find((a) => a.cbsa === '12060') as MetroAreaEntry;
  const seattle = areas.find((a) => a.cbsa === '42660') as MetroAreaEntry;
  const two = [atlanta, seattle];

  it('adds an area there is no row for: inactive, with the list’s point', () => {
    const { insert, update } = seedChanges(two, []);
    expect(update).toEqual([]);
    expect(insert.map((r) => r.slug)).toEqual(['greater-atlanta-ga', 'greater-seattle-wa']);
    expect(insert[0]).toMatchObject({
      name: 'Greater Atlanta',
      state: 'GA',
      status: 'inactive',
      cbsa_code: '12060',
      census_name: 'Atlanta-Sandy Springs-Roswell, GA',
      core_city: 'Atlanta',
      population_rank: 6,
      lat: atlanta.lat,
      lng: atlanta.lng,
    });
    expect(insert[0]?.counties.length).toBe(atlanta.counties.length);
  });

  it('finds an area made by hand by its slug and gives it the Census fields, nothing else', () => {
    const made: SeededArea = { id: 'a1', slug: 'greater-atlanta-ga', lat: 33.749, lng: -84.388 };
    const { insert, update } = seedChanges([atlanta], [made]);
    expect(insert).toEqual([]);
    expect(update).toHaveLength(1);
    expect(update[0]?.id).toBe('a1');
    expect(Object.keys(update[0]?.set ?? {}).sort()).toEqual([
      'cbsa_code',
      'census_name',
      'core_city',
      'counties',
      'population',
      'population_rank',
      'states',
    ]);
  });

  it('leaves a row that already says what the list says, and never moves a centre', () => {
    const row = { id: 'a1', ...metroAreaRow(atlanta), lat: 1, lng: 2 };
    expect(seedChanges([atlanta], [row])).toEqual({ insert: [], update: [] });
  });

  it('gives a row with no point the core city’s, and a new vintage its figures', () => {
    const row = { id: 'a1', ...metroAreaRow(atlanta), lat: null, lng: null, population: 1 };
    const { update } = seedChanges([atlanta], [row]);
    expect(update[0]?.set).toEqual({
      population: atlanta.population,
      lat: atlanta.lat,
      lng: atlanta.lng,
    });
  });

  it('takes a row by its code even when a person has renamed it', () => {
    const row = { id: 'a1', ...metroAreaRow(seattle), slug: 'puget-sound-wa' };
    expect(seedChanges([seattle], [row])).toEqual({ insert: [], update: [] });
  });
});
