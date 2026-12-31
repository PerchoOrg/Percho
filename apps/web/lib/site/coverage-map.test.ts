import { describe, expect, it } from 'vitest';
import { coverageMap } from './coverage-map';

const roswell = { lng: -84.36, lat: 34.02 };
const seattle = { lng: -122.33, lat: 47.6 };
const phenixCity = { lng: -84.9, lat: 33.34 };
const count = (svg: string, kind: 'card' | 'tour') =>
  (svg.match(new RegExp(`class="${kind}" d="([^"]*)"`))?.[1]?.match(/M/g) ?? []).length;

describe('coverageMap', () => {
  it('draws a dot for a place in the metro and none for one outside it', () => {
    const svg = coverageMap({
      tours: [roswell, seattle],
      cards: [seattle],
      cities: [],
    });
    expect(count(svg, 'tour')).toBe(1);
    expect(count(svg, 'card')).toBe(0);
  });

  it('draws places on one spot once', () => {
    expect(
      count(
        coverageMap({
          tours: [],
          cards: [roswell, { ...roswell }],
          cities: [],
        }),
        'card',
      ),
    ).toBe(1);
  });

  it('names the cities it has room for, Atlanta larger', () => {
    const svg = coverageMap({
      tours: [],
      cards: [],
      cities: [
        { name: 'Atlanta', lng: -84.39, lat: 33.75 },
        { name: 'Marietta', lng: -84.55, lat: 33.95 },
        { name: 'Milton', ...phenixCity },
      ],
    });
    expect(svg.match(/<text[^>]*>[^<]+/g)).toHaveLength(2);
    expect(svg).toMatch(/<text class="big"[^>]*>Atlanta</);
  });
});
