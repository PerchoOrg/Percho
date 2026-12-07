import { describe, expect, it } from 'vitest';
import { capCommercialPois, commercialAllowance, oneStorePerChain } from './photos';

/** Avensong's surrounding places on 2026-12-04, with their distance in miles. */
const AVENSONG: Record<string, [string, number]> = {
  'Cambridge High': ['schools', 1.1],
  'Cogburn Woods Elementary': ['schools', 1.2],
  'Freedom Park': ['outdoor', 0.7],
  'North Park': ['outdoor', 1.1],
  'Eclipse di Luna': ['other', 2.3],
  "Rumi's Kitchen": ['other', 2.6],
  Halcyon: ['shopping', 2.2],
  Avalon: ['shopping', 2.6],
  Publix: ['shopping', 0.8],
  "Trader Joe's": ['daily_errands', 2.5],
  "Brooklyn Joe's": ['dining', 0.6],
  'India Plaza': ['asian_community', 1.4],
  'Planet Fitness': ['fitness', 0.5],
  'Regal Avalon': ['nightlife', 2.6],
};
const bucketOf = (id: string) => AVENSONG[id]?.[0] ?? 'other';
const distanceOf = (id: string) => (AVENSONG[id] ? AVENSONG[id][1] * 1609 : null);

describe('commercialAllowance', () => {
  it('follows the community: never more shops than its own shots', () => {
    expect(commercialAllowance({ ownShots: 5, otherShots: 20 })).toBe(5);
    expect(commercialAllowance({ ownShots: 13, otherShots: 30 })).toBe(13);
    expect(commercialAllowance({ ownShots: 3, otherShots: 12 })).toBe(3);
  });

  it('keeps shops to a third of the act outside the community', () => {
    // Avensong: 5 own; schools and parks 8 shots.
    expect(commercialAllowance({ ownShots: 5, otherShots: 8 })).toBe(4);
    expect(commercialAllowance({ ownShots: 13, otherShots: 18 })).toBe(9);
  });
});

describe('capCommercialPois', () => {
  it('cuts Avensong to four commercial places, one of each kind, nearest first', () => {
    const out = capCommercialPois({
      surrounding: Object.keys(AVENSONG),
      bucketOf,
      distanceOf,
      max: 4,
    });
    expect(out).toEqual([
      'Cambridge High',
      'Cogburn Woods Elementary',
      'Freedom Park',
      'North Park',
      'Publix',
      "Brooklyn Joe's",
      'India Plaza',
      'Planet Fitness',
    ]);
  });

  it('takes a second of a kind only when every kind has one', () => {
    const out = capCommercialPois({
      surrounding: ['Freedom Park', 'Halcyon', 'Publix', "Brooklyn Joe's"],
      bucketOf,
      distanceOf,
      max: 3,
    });
    expect(out).toEqual(['Freedom Park', 'Halcyon', 'Publix', "Brooklyn Joe's"]);
    const two = capCommercialPois({
      surrounding: ['Freedom Park', 'Halcyon', 'Publix', "Brooklyn Joe's"],
      bucketOf,
      distanceOf,
      max: 2,
    });
    expect(two).toEqual(['Freedom Park', 'Publix', "Brooklyn Joe's"]);
  });
});

describe('oneStorePerChain', () => {
  // Grand Cascades' last two shots on 2026-12-07, with a park and a restaurant.
  const PLACES: Record<string, [string, number]> = {
    shakerag: ['Publix Super Market at Shakerag Shopping Center', 2400],
    windermere: ['Publix Super Market at The Village Shoppes at Windermere', 1800],
    peony: ['Brunch at Peony', 2000],
    park: ['Settles Bridge Park', 900],
  };
  const nameOf = (id: string) => PLACES[id]?.[0] ?? null;
  const distanceOf = (id: string) => PLACES[id]?.[1] ?? null;

  it('keeps the nearest store of a chain and everything else, in order', () => {
    expect(oneStorePerChain({ surrounding: Object.keys(PLACES), nameOf, distanceOf })).toEqual([
      'windermere',
      'peony',
      'park',
    ]);
  });

  it('leaves a single store alone', () => {
    expect(oneStorePerChain({ surrounding: ['shakerag', 'park'], nameOf, distanceOf })).toEqual([
      'shakerag',
      'park',
    ]);
  });
});
