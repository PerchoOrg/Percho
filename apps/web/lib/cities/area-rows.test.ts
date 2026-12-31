import { describe, expect, it } from 'vitest';
import { cityNamed, partRows } from './area-rows';

const city = (name: string, county: string | null, lat: number | null, lng: number | null) => ({
  slug: `${name.toLowerCase().replace(/ /g, '-')}-ga`,
  name,
  state: 'GA',
  county,
  lat,
  lng,
});
const slugs = (rows: ReturnType<typeof partRows>) => rows.map((r) => r.map((c) => c.name));

const EAST_POINT = city('East Point', 'Fulton', 33.68, -84.443);
const AVONDALE = city('Avondale Estates', 'DeKalb', 33.776, -84.267);
const ROSWELL = city('Roswell', 'Fulton', 34.023, -84.362);
const CUMMING = city('Cumming', 'Forsyth', 34.207, -84.14);
const DULUTH = city('Duluth', 'Gwinnett', 34.003, -84.145);
const STONE_MOUNTAIN = city('Stone Mountain', 'DeKalb', 33.808, -84.17);
const JONESBORO = city('Jonesboro', 'Clayton', 33.522, -84.354);
const NAMED = [[EAST_POINT, AVONDALE], [ROSWELL, CUMMING], [DULUTH, STONE_MOUNTAIN], [JONESBORO]];

describe('the row of cities under each part of an area', () => {
  it('is the named cities in the part’s order, then the others in theirs', () => {
    const suwanee = city('Suwanee', 'Gwinnett', 34.051, -84.071);
    const norcross = city('Norcross', 'Gwinnett', 33.941, -84.213);
    expect(slugs(partRows(NAMED, [norcross, DULUTH, suwanee]))).toEqual([
      ['East Point', 'Avondale Estates'],
      ['Roswell', 'Cumming'],
      ['Duluth', 'Stone Mountain', 'Norcross', 'Suwanee'],
      ['Jonesboro'],
    ]);
  });

  it('goes by the county before the distance', () => {
    // Nearer to Cumming, and Gwinnett's.
    const sugarHill = city('Sugar Hill', 'Gwinnett', 34.106, -84.1);
    expect(slugs(partRows(NAMED, [sugarHill]))[2]).toContain('Sugar Hill');
  });

  it('goes by the nearest city where the county is in several parts, or in none', () => {
    // Fulton's, as Roswell and East Point are; Riverdale, placed by its county, is nearer.
    const unionCity = city('Union City', 'Fulton', 33.587, -84.542);
    const riverdale = city('Riverdale', 'Clayton', 33.573, -84.513);
    const dahlonega = city('Dahlonega', 'Lumpkin', 34.533, -83.985);
    const rows = slugs(partRows(NAMED, [riverdale, unionCity, dahlonega]));
    expect(rows[3]).toEqual(['Jonesboro', 'Riverdale', 'Union City']);
    expect(rows[1]).toContain('Dahlonega');
  });

  it('keeps Clarkston on its own side of the Perimeter', () => {
    const clarkston = city('Clarkston', 'DeKalb', 33.81, -84.24);
    expect(slugs(partRows(NAMED, [clarkston]))[2]).toContain('Clarkston');
  });

  it('leaves out a city with neither a county nor a point', () => {
    expect(slugs(partRows(NAMED, [city('Nowhere', null, null, null)])).flat()).not.toContain(
      'Nowhere',
    );
  });
});

describe('a city by its name', () => {
  it('is the area’s own state’s first', () => {
    const cities = [
      { name: 'Vancouver', state: 'WA' },
      { name: 'vancouver', state: 'OR' },
    ];
    expect(cityNamed('Vancouver', { state: 'OR', states: ['WA', 'OR'] }, cities)?.state).toBe('OR');
    expect(cityNamed('Vancouver', { state: 'ID', states: ['ID'] }, cities)).toBeUndefined();
  });
});
