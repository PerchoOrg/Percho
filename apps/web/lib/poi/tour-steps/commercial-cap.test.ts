import { describe, expect, it } from 'vitest';
import { capCommercialPois, commercialAllowance } from './photos';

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

  it("keeps a place this community's review approved, whatever the cap", () => {
    const out = capCommercialPois({
      surrounding: ['Freedom Park', 'Regal Avalon', 'Publix'],
      bucketOf,
      distanceOf,
      handPicked: new Set(['Regal Avalon']),
      max: 1,
    });
    expect(out).toEqual(['Freedom Park', 'Regal Avalon']);
  });
});
