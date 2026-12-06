import { describe, expect, it } from 'vitest';
import { insideLimits, limitsRing, neighbourCities, regionAnchors } from './region';

const SQUARE = {
  type: 'Polygon',
  coordinates: [
    [
      [-84.1, 34.0],
      [-84.0, 34.0],
      [-84.0, 34.1],
      [-84.1, 34.1],
      [-84.1, 34.0],
    ],
  ],
};

describe('regionAnchors', () => {
  it('places the rows the page times a drive to, with their miles and minutes', () => {
    expect(
      regionAnchors([
        { label: 'Downtown Atlanta · 33 mi', value: '~50 min', minutes: { min: 49, max: 74 } },
        { label: 'MARTA Doraville · 20 mi', value: '30–50 min', minutes: { min: 30, max: 52 } },
      ]),
    ).toEqual([
      {
        name: 'Downtown Atlanta',
        lat: 33.749,
        lng: -84.388,
        miles: 33,
        minutes: { min: 49, max: 74 },
      },
      {
        name: 'MARTA Doraville',
        lat: 33.9026,
        lng: -84.2803,
        miles: 20,
        minutes: { min: 30, max: 52 },
      },
    ]);
  });

  it('leaves a road, and anything it cannot read, off the map', () => {
    expect(
      regionAnchors([
        { label: 'I-85 · Lawrenceville-Suwanee Rd', value: "the city's interstate" },
        { label: 'Georgia 400' },
        null,
        { value: 'no label' },
      ]),
    ).toEqual([]);
    expect(regionAnchors(undefined)).toEqual([]);
  });
});

describe('insideLimits', () => {
  it('says whether a point is in the city', () => {
    expect(insideLimits(SQUARE, { lat: 34.05, lng: -84.05 })).toBe(true);
    expect(insideLimits(SQUARE, { lat: 34.15, lng: -84.05 })).toBe(false);
  });

  it('reads every part of a city in several pieces', () => {
    const two = {
      type: 'MultiPolygon',
      coordinates: [
        SQUARE.coordinates,
        [SQUARE.coordinates[0]?.map(([lng, lat]) => [(lng as number) + 0.5, lat as number])],
      ],
    };
    expect(insideLimits(two, { lat: 34.05, lng: -83.55 })).toBe(true);
  });

  it('answers null when the row holds no limits', () => {
    expect(insideLimits(null, { lat: 34.05, lng: -84.05 })).toBeNull();
    expect(
      insideLimits({ type: 'Point', coordinates: [-84, 34] }, { lat: 34, lng: -84 }),
    ).toBeNull();
  });
});

describe('limitsRing', () => {
  it('thins a long ring and keeps its last point', () => {
    const long = {
      type: 'Polygon',
      coordinates: [Array.from({ length: 1000 }, (_, i) => [-84 + i / 1e4, 34 + i / 1e4])],
    };
    const ring = limitsRing(long, 100) ?? [];
    expect(ring.length).toBeLessThanOrEqual(101);
    expect(ring.at(-1)).toEqual({ lat: 34 + 999 / 1e4, lng: -84 + 999 / 1e4 });
    expect(limitsRing(null)).toBeUndefined();
  });
});

describe('neighbourCities', () => {
  it('lists the cities within twenty miles, nearest first, never the city itself', () => {
    const home = { lat: 34.0568, lng: -84.0647 };
    expect(
      neighbourCities(home, [
        { name: 'Suwanee', lat: 34.0568, lng: -84.0647 },
        { name: 'Cumming', lat: 34.2073, lng: -84.1402 },
        { name: 'Sugar Hill', lat: 34.1065, lng: -84.0335 },
        { name: 'Savannah', lat: 32.08, lng: -81.09 },
        { name: 'Nowhere', lat: null, lng: null },
      ]).map((c) => c.name),
    ).toEqual(['Sugar Hill', 'Cumming']);
  });
});
