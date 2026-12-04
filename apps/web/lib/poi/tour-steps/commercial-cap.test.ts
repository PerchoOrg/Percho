import { describe, expect, it } from 'vitest';
import { capCommercialPois } from './photos';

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

describe('capCommercialPois', () => {
  it('cuts Avensong from ten commercial places to four, one of each kind, nearest first', () => {
    const out = capCommercialPois({ surrounding: Object.keys(AVENSONG), bucketOf, distanceOf });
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

  it('allows no more commercial places than the film has other places', () => {
    const out = capCommercialPois({
      surrounding: ['Freedom Park', 'Halcyon', 'Publix', "Brooklyn Joe's"],
      bucketOf,
      distanceOf,
    });
    expect(out).toEqual(['Freedom Park', "Brooklyn Joe's"]);
  });

  it('keeps a hand-approved place whatever the cap', () => {
    const out = capCommercialPois({
      surrounding: ['Freedom Park', 'Regal Avalon', 'Publix'],
      bucketOf,
      distanceOf,
      handPicked: new Set(['Regal Avalon']),
    });
    expect(out).toEqual(['Freedom Park', 'Regal Avalon']);
  });

  it('leaves a list under the cap as it was', () => {
    const list = ['Cambridge High', 'Freedom Park', 'Publix', 'Planet Fitness'];
    expect(capCommercialPois({ surrounding: list, bucketOf, distanceOf })).toEqual(list);
  });
});
