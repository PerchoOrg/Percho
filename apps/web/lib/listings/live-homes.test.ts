import { highKey } from '@percho/shared/finder';
import { traitBits } from '@percho/shared/finder-homes';
import { describe, expect, it } from 'vitest';
import { type LiveHomeRow, highSchools, homeCommunityOf, liveHomeOf } from './live-homes';

const row: LiveHomeRow = {
  status: 'active',
  price: 812_500,
  beds: 4,
  baths: 3.5,
  sqft: 3_120,
  lot_size: '0.347',
  year_built: 2004,
  kind: 'house',
  main_beds: 1,
  stories: ['Two'],
  basement: ['Finished', 'Full'],
  garage: 3,
  private_pool: null,
  pool: null,
  shared: ['Gated', 'Pool'],
  condition: ['Resale'],
  hoa: { annualUsd: 1_800 },
  high: 'Milton - Fulton',
};

describe('liveHomeOf', () => {
  it('reads the numbers as they are and what the home has off its listing', () => {
    expect(liveHomeOf(row)).toEqual({
      price: 812_500,
      beds: 4,
      baths: 3.5,
      sqft: 3_120,
      acres: 0.35,
      built: 2004,
      kind: 'house',
      hoa: 150,
      traits: traitBits(['mainBedroom', 'basement', 'garage3', 'gated']),
      pending: false,
      high: null,
    });
  });

  it('keeps a home under contract, a fee of nothing, and a fee not said, apart', () => {
    expect(liveHomeOf({ ...row, status: 'pending' })?.pending).toBe(true);
    expect(liveHomeOf({ ...row, hoa: { none: true } })?.hoa).toBe(0);
    expect(liveHomeOf({ ...row, hoa: null })?.hoa).toBeNull();
  });

  it('reads an empty listing as not known, and leaves out one without a price', () => {
    const empty = Object.fromEntries(Object.keys(row).map((k) => [k, null]));
    const bare = { ...empty, status: 'active', price: 500_000 } as unknown as LiveHomeRow;
    expect(liveHomeOf(bare)).toMatchObject({ beds: 0, sqft: 0, acres: 0, built: 0, traits: 0 });
    expect(liveHomeOf({ ...bare, price: null })).toBeNull();
  });
});

describe('homeCommunityOf', () => {
  it('has the usual fee, none where sales named none, and not known where none were counted', () => {
    expect(homeCommunityOf({ search_amenities: ['gated'] }, { duesMonthly: 120 })).toEqual({
      gated: true,
      dues: 120,
    });
    expect(homeCommunityOf({ search_amenities: [] }, { sales: 12 })).toEqual({
      gated: false,
      dues: 0,
    });
    expect(homeCommunityOf(null, null)).toEqual({ gated: false, dues: null });
  });
});

describe('highSchools', () => {
  const keyOf = highSchools([
    { high: 'Walton', county: 'Cobb' },
    { high: 'Walton High', county: 'Cobb' },
    { high: 'WALTON', county: 'Cobb' },
    { high: 'Walton', county: 'Cobb' },
    { high: 'Woodland - Bartow', county: 'Bartow' },
    { high: 'Woodland - Bartow', county: 'Bartow' },
    { high: 'Woodland', county: 'Henry' },
    { high: 'Woodland', county: 'Henry' },
    { high: 'Milton', county: 'Cobb' },
    { high: 'Other', county: 'Cobb' },
    { high: 'Other', county: 'Cobb' },
  ]);

  it('is one school however it is typed, spelled as most do', () => {
    const walton = highKey('Walton High School', 'Cobb');
    expect(keyOf('WALTON', 'Cobb')).toBe(walton);
    expect(keyOf('Walton High', 'Cobb')).toBe(walton);
  });
  it('tells schools of one name apart by their county', () => {
    expect(keyOf('Woodland', 'Bartow')).toBe(highKey('Woodland High School', 'Bartow'));
    expect(keyOf('Woodland', 'Henry')).toBe(highKey('Woodland High School', 'Henry'));
  });
  it('takes no single home’s word, and no "Other"', () => {
    expect(keyOf('Milton', 'Cobb')).toBeNull();
    expect(keyOf('Other', 'Cobb')).toBeNull();
    expect(keyOf('Walton', undefined)).toBeNull();
  });
});
