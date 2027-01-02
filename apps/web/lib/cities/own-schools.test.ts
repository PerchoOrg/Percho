import { describe, expect, it } from 'vitest';
import { isOfCity } from './own-schools';

const city = {
  name: 'South Fulton',
  lat: 33.7,
  lng: -84.6,
  boundary: {
    type: 'Polygon' as const,
    coordinates: [
      [
        [-84.7, 33.5],
        [-84.5, 33.5],
        [-84.5, 33.75],
        [-84.7, 33.75],
        [-84.7, 33.5],
      ],
    ],
  },
};

describe('isOfCity', () => {
  it('is a school with the city’s address, inside its limits or near its centre', () => {
    expect(isOfCity({ city: 'South Fulton', lat: null, lng: null }, city)).toBe(true);
    expect(isOfCity({ city: 'Fairburn', lat: 33.55, lng: -84.6 }, city)).toBe(true);
    expect(isOfCity({ city: 'Atlanta', lat: 33.7, lng: -84.6 }, { ...city, boundary: null })).toBe(
      true,
    );
  });

  it('is no other', () => {
    expect(isOfCity({ city: 'Atlanta', lat: 33.8, lng: -84.3 }, city)).toBe(false);
    expect(isOfCity({ city: 'Atlanta', lat: null, lng: null }, city)).toBe(false);
  });
});
