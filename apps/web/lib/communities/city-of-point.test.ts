import { describe, expect, it } from 'vitest';
import { type CityLimits, cityToCarry } from './city-of-point';

const square = (x0: number, y0: number, x1: number, y1: number) => ({
  type: 'Polygon' as const,
  coordinates: [
    [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
      [x0, y0],
    ],
  ],
});
const cities: CityLimits[] = [
  { name: 'Johns Creek', boundary: square(-84.25, 34.0, -84.1, 34.1) },
  { name: 'Alpharetta', boundary: square(-84.35, 34.05, -84.25, 34.15) },
];

describe('cityToCarry (phase1034)', () => {
  it('moves a row filed under its postal city to the city it is inside', () => {
    // Country Club of the South: mail says Alpharetta, the limits say Johns Creek.
    expect(cityToCarry({ city: 'Alpharetta', lat: 34.03, lng: -84.2 }, cities)).toBe('Johns Creek');
  });
  it('keeps the postal city outside every limit — unincorporated', () => {
    expect(cityToCarry({ city: 'Dacula', lat: 34.07, lng: -83.9 }, cities)).toBe('Dacula');
  });
  it('keeps a row already right, and one with no point', () => {
    expect(cityToCarry({ city: 'Alpharetta', lat: 34.1, lng: -84.3 }, cities)).toBe('Alpharetta');
    expect(cityToCarry({ city: 'Alpharetta', lat: null, lng: null }, cities)).toBe('Alpharetta');
  });
});
