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
  // Avignon's chains on 2026-12-18, with a deli that is only there.
  const places = [
    { name: 'Kohl’s', distance_m: 0.6 * MILE },
    { name: 'T.J. Maxx & HomeGoods', distance_m: 0.4 * MILE },
    { name: 'Publix Super Market at Cruse Marketplace', distance_m: 1.9 * MILE },
    { name: 'Publix Super Market at Cumming 400 Shopping Center', distance_m: 0.9 * MILE },
    { name: 'ALDI', distance_m: 2.1 * MILE },
    { name: 'The Home Depot', distance_m: 0.8 * MILE },
    { name: 'Planet Fitness', distance_m: 1.3 * MILE },
    { name: 'Marie’s Italian Deli, Bakery & Market', distance_m: 0.7 * MILE },
    { name: 'Costco Wholesale', distance_m: 6 * MILE },
    { name: 'Starbucks', distance_m: null },
  ];

  it('says the grocer first, then one chain of each other kind of errand, nearest first', () => {
    expect(chainsToSay(places, 4 * MILE).map((c) => c.name)).toEqual([
      'Publix',
      'T.J. Maxx',
      'The Home Depot',
    ]);
  });

  it('counts one store of a chain, the nearest, by its distance', () => {
    const publix = chainsToSay(places, 4 * MILE)[0];
    expect(publix?.miles).toBeCloseTo(0.9, 5);
  });

  it('says one of a kind: not a second supermarket, not a second clothes shop', () => {
    const said = chainsToSay(places, 4 * MILE, 10).map((c) => c.name);
    expect(said).toEqual(['Publix', 'T.J. Maxx', 'The Home Depot', 'Planet Fitness']);
  });

  it('does not say a restaurant, a cinema, a department store, the post office or a parcel shop', () => {
    // West Highlands' line read "Publix, Ace, and USPS"; Bedford Estates' named Golden Krust.
    const said = chainsToSay(
      [
        { name: 'United States Postal Service', distance_m: 0.3 * MILE },
        { name: 'The UPS Store', distance_m: 0.4 * MILE },
        { name: 'Golden Krust Caribbean Restaurant', distance_m: 0.5 * MILE },
        { name: 'Chick-fil-A', distance_m: 0.6 * MILE },
        { name: 'AMC Camp Creek 14', distance_m: 0.7 * MILE },
        { name: 'Dillard’s', distance_m: 0.8 * MILE },
        { name: 'Bates Ace Hardware', distance_m: 2.1 * MILE },
        { name: 'Publix Super Market at Moores Mill Center', distance_m: 2.4 * MILE },
      ],
      4 * MILE,
    ).map((c) => c.name);
    expect(said).toEqual(['Publix', 'Ace Hardware']);
  });

  it('is empty when no chain is near', () => {
    expect(chainsToSay([{ name: 'Sandtown Pub', distance_m: 900 }], 4 * MILE)).toEqual([]);
  });
});
