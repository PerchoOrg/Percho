import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { countyPages, lackedRows, readFoundLinks } from './found-links';
import { COUNTY_LINKS } from './local-links';

const mill = { redfin: 'https://www.redfin.com/city/9/GA/Milltown', site: null, district: null };
const jackson = {
  redfin: 'https://www.redfin.com/city/8/GA/Jackson',
  site: null,
  district: null,
};
const county = { site: 'https://mill.gov/', assessor: 'https://mill.gov/tax', district: null };

/** The table, answering for the keys it is asked. */
const db = (rows: Array<{ kind: string; place: string; links: unknown }>) => {
  const asked = vi.fn();
  const query = {
    select: () => query,
    in: (_: string, keys: string[]) => {
      asked(keys);
      return {
        returns: async () => ({ data: rows.filter((r) => keys.includes(r.place)), error: null }),
      };
    },
  };
  return { sb: { from: () => query } as unknown as SupabaseClient, asked };
};

describe('the rows a place needs and the tables lack', () => {
  it('is none for a place both tables have', () => {
    expect(lackedRows({ name: 'Roswell', county: 'Fulton', state: 'GA' })).toEqual({
      city: null,
      county: null,
    });
    expect(lackedRows({ name: 'Bothell', county: 'King', state: 'WA' })).toEqual({
      city: null,
      county: null,
    });
  });

  it('is named by the tables’ own key, a state’s places apart from Georgia’s', () => {
    expect(lackedRows({ name: ' Milltown ', county: 'Fulton' })).toEqual({
      city: 'milltown',
      county: null,
    });
    expect(lackedRows({ name: 'Roswell', county: 'Chaves', state: 'NM' })).toEqual({
      city: 'roswell, nm',
      county: 'chaves, nm',
    });
    expect(lackedRows({ name: null, county: null })).toEqual({ city: null, county: null });
  });
});

describe('a county’s pages', () => {
  it('are the tables’ where they have a row, whatever was found', () => {
    expect(countyPages('fulton', county)).toBe(COUNTY_LINKS.fulton);
  });

  it('are what was found where they have none, and nothing where nothing was', () => {
    expect(countyPages('mill', county)).toEqual({
      site: 'https://mill.gov/',
      assessor: 'https://mill.gov/tax',
      district: undefined,
    });
    expect(countyPages('mill', undefined)).toBeUndefined();
  });
});

describe('what was found for a place', () => {
  it('is read only for what the tables lack', async () => {
    const { sb, asked } = db([{ kind: 'city', place: 'milltown', links: mill }]);
    await expect(readFoundLinks(sb, { name: 'Roswell', county: 'Fulton' })).resolves.toEqual({});
    expect(asked).not.toHaveBeenCalled();
    await expect(readFoundLinks(sb, { name: 'Milltown', county: 'Fulton' })).resolves.toEqual({
      city: mill,
    });
    expect(asked).toHaveBeenCalledWith(['milltown']);
  });

  it('tells a city from the county of the same name', async () => {
    // Butts County's Jackson; Jackson County is in the tables.
    const { sb } = db([
      { kind: 'county', place: 'jackson', links: county },
      { kind: 'city', place: 'jackson', links: jackson },
    ]);
    await expect(readFoundLinks(sb, { name: 'Jackson', county: 'Jackson' })).resolves.toEqual({
      city: jackson,
    });
  });
});
