import { describe, expect, it } from 'vitest';
import { type HeldRow, type SaleRow, missingRows, nameFor } from './missing-rows';

const AT = { Latitude: 34.05, Longitude: -84.2 };
let n = 0;
const sale = (SubdivisionName: string, over: Partial<SaleRow> = {}) =>
  ({
    ListingKey: `s${n++}`,
    SubdivisionName,
    City: 'Mcdonough',
    CountyOrParish: 'Henry - GA',
    ...AT,
    ...over,
  }) as SaleRow;
const row = (name: string, over: Partial<HeldRow> = {}): HeldRow => ({
  id: name,
  slug: name.toLowerCase(),
  name,
  city: 'McDonough',
  county: 'Henry',
  lat: 34.05,
  lng: -84.2,
  source: 'county_gis',
  ...over,
});
const made = (sales: SaleRow[], rows: HeldRow[] = [row('Windward')]) =>
  missingRows({ sales, rows }).make;

describe('the rows to make', () => {
  it('makes one for a name with two sales that no row holds, its city spelled as the rows spell it', () => {
    expect(made([sale('KEENELAND PH 2'), sale('Keeneland'), sale('Windward')])).toEqual([
      {
        key: 'keeneland',
        name: 'Keeneland',
        city: 'McDonough',
        county: 'Henry',
        lat: 34.05,
        lng: -84.2,
        sales: 2,
      },
    ]);
  });

  it('makes none for a single sale, a city, a person, a land office’s words or two names in one', () => {
    const two = (s: string) => [sale(s), sale(s)];
    expect(made([sale('Keeneland')])).toEqual([]);
    for (const s of ['McDonough', 'B H Propes', 'Homesite', '568 West', 'Arbor/Dunwoody Springs'])
      expect(made(two(s))).toEqual([]);
  });

  it('leaves out a section and a pod of a place there is a row for, or will be', () => {
    const two = (s: string) => [sale(s), sale(s)];
    expect(made([...two('Windward Lake Shore'), ...two('Enclave at Windward')])).toEqual([]);
    expect(made([...two('Keeneland'), ...two('Keeneland Estates')]).map((r) => r.key)).toEqual([
      'keeneland',
    ]);
  });

  it('names the row that is there but stands too far from its sales', () => {
    const far = row('Keeneland', { lat: 34.05 + 4.5 / 111, county: 'Butts' });
    const { make, there } = missingRows({
      sales: [sale('Keeneland'), sale('Keeneland')],
      rows: [far],
    });
    expect(make).toEqual([]);
    expect(there).toEqual([{ id: 'Keeneland', slug: 'keeneland', sales: 2 }]);
  });

  it('counts a name over a county line once', () => {
    const got = made([sale('Keeneland'), sale('Keeneland', { CountyOrParish: 'Butts - GA' })]);
    expect(got.map((r) => r.sales)).toEqual([2]);
  });
});

describe('what a place is called', () => {
  it('takes the feed’s spelling when it is the name alone', () => {
    expect(nameFor('oneil springs', ["O'Neil Springs Ph 2", "O'Neil Springs"])).toBe(
      "O'Neil Springs",
    );
    expect(nameFor('oakhill', ['Oakhill Townhomes'])).toBe('Oakhill Townhomes');
    expect(nameFor('saddle creek', ['Saddle creek'])).toBe('Saddle Creek');
  });

  it('writes the name out where every spelling has a phase, or is in capitals', () => {
    expect(nameFor('mill at tara', ['Mill At Tara Unit 3'])).toBe('Mill at Tara');
    expect(nameFor('mill at tara', ['MILL AT TARA'])).toBe('Mill at Tara');
  });
});
