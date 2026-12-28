import { describe, expect, it } from 'vitest';
import type { RunRow, TourDb } from './shared';
import { citiesToName, sideOf, whereFactsOf } from './where-it-sits';

const fox = { lat: 33.9452, lng: -84.4423 };
const cities = [
  { name: 'Marietta', lat: 33.9526, lng: -84.5499 },
  { name: 'Sandy Springs', lat: 33.9304, lng: -84.3733 },
  { name: 'Smyrna', lat: 33.884, lng: -84.5144 },
  { name: 'Savannah', lat: 32.0809, lng: -81.0912 },
];

describe('where a community lies, by coordinates', () => {
  it('says which way a city is', () => {
    expect(sideOf(fox, cities[0] as (typeof cities)[number])).toBe('west');
    expect(sideOf(fox, cities[1] as (typeof cities)[number])).toBe('east');
    expect(sideOf(fox, { lat: 34.3, lng: -84.44 })).toBe('north');
  });

  it('names the nearest city first, the address’s own, and none across the state', () => {
    expect(citiesToName(fox, 'Marietta', cities).map((c) => c.name)).toEqual([
      'Sandy Springs',
      'Marietta',
      'Smyrna',
    ]);
    expect(citiesToName(fox, 'Savannah', cities).map((c) => c.name)).not.toContain('Savannah');
  });
});

describe('where a film’s community sits', () => {
  it('is told again from what its run kept, with nothing read', async () => {
    const facts = ['Downtown Marietta lies about 7 miles by road to the west.'];
    const run = { step_results: { where_facts: { facts } } } as unknown as RunRow;
    expect(await whereFactsOf({} as TourDb, run)).toEqual(facts);
  });
});
