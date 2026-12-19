import { describe, expect, it } from 'vitest';
import { chainBrand, chainOf, chainsToSay } from './chains';

describe('chainOf', () => {
  it('names the chain of a store, whatever its branch is called', () => {
    expect(chainOf('Publix Super Market at Shakerag Shopping Center')).toBe('publix');
    expect(chainOf('Publix Super Market at The Village Shoppes at Windermere')).toBe('publix');
    expect(chainOf('The Home Depot')).toBe('homedepot');
    expect(chainOf('Chick-fil-A')).toBe('chickfila');
    expect(chainOf('Trader Joe’s')).toBe('traderjoes');
  });

  it('is null for a place that is not a known chain', () => {
    expect(chainOf('Brunch at Peony')).toBeNull();
    expect(chainOf('Onelife Fitness - Windermere Gym')).toBeNull();
  });

  it('knows the chains the Need photos boards held (phase1065)', () => {
    expect(chainOf("Morgan's Ace Hardware")).toBe('acehardware');
    expect(chainOf('Golden Krust Caribbean Restaurant')).toBe('goldenkrust');
    expect(chainOf('United States Postal Service')).toBe('unitedstatespostalservice');
    expect(chainOf('Snap Fitness Atlanta (Glenwood Park)')).toBe('snapfitness');
    expect(chainOf('The UPS Store')).toBe('upsstore');
    expect(chainOf('Ingles Markets')).toBe('ingles');
  });

  it('leaves a place that is only here, and one whose name merely starts alike', () => {
    for (const name of [
      'H Mart Suwanee',
      'StillFire Brewing',
      'Ponce City Market',
      'Grant Park Farmers Market',
      'Cavender’s Horsetown West',
      'Belkin Park',
    ]) {
      expect(chainOf(name)).toBeNull();
    }
  });
});

describe('chainBrand', () => {
  it('is the brand as the place writes it', () => {
    expect(chainBrand('Publix Super Market at Sandtown Crossing')).toBe('Publix');
    expect(chainBrand('The Home Depot')).toBe('The Home Depot');
    expect(chainBrand("Morgan's Ace Hardware")).toBe('Ace Hardware');
    expect(chainBrand('Sandtown Pub')).toBeNull();
  });
});

describe('chainsToSay', () => {
  const MILE = 1609;
  const places = [
    { name: 'Kohl’s', distance_m: 0.6 * MILE },
    { name: 'T.J. Maxx & HomeGoods', distance_m: 0.4 * MILE },
    { name: 'Publix Super Market at Cruse Marketplace', distance_m: 1.9 * MILE },
    { name: 'Publix Super Market at Cumming 400 Shopping Center', distance_m: 0.9 * MILE },
    { name: 'The Home Depot', distance_m: 0.8 * MILE },
    { name: 'Marie’s Italian Deli, Bakery & Market', distance_m: 0.7 * MILE },
    { name: 'Costco Wholesale', distance_m: 6 * MILE },
    { name: 'Starbucks', distance_m: null },
  ];

  it('says the nearest grocer first, then the nearest of the other chains', () => {
    expect(chainsToSay(places, 4 * MILE).map((c) => c.name)).toEqual([
      'Publix',
      'T.J. Maxx',
      "Kohl's",
    ]);
  });

  it('counts one store of a chain, the nearest, by its distance', () => {
    const publix = chainsToSay(places, 4 * MILE)[0];
    expect(publix?.miles).toBeCloseTo(0.9, 5);
  });

  it('leaves out a chain beyond the reach, one with no distance, and every local place', () => {
    const said = chainsToSay(places, 4 * MILE, 10).map((c) => c.name);
    expect(said).toEqual(['Publix', 'T.J. Maxx', "Kohl's", 'The Home Depot']);
  });

  it('is empty when no chain is near', () => {
    expect(chainsToSay([{ name: 'Sandtown Pub', distance_m: 900 }], 4 * MILE)).toEqual([]);
  });
});
