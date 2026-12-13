import { describe, expect, it } from 'vitest';
import { type PlatFeature, pickPlat } from './county-plats';

/** A square plat of side `d` degrees at (x, y). */
const plat = (name: string, x: number, y: number, d = 0.01): PlatFeature => ({
  name,
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [x, y],
        [x + d, y],
        [x + d, y + d],
        [x, y + d],
        [x, y],
      ],
    ],
  },
});

describe('pickPlat', () => {
  it('joins a subdivision filed in pods into one outline', () => {
    const got = pickPlat('St Ives', [
      plat('St. Ives Country Club', 0, 0),
      plat('St. Ives Country Club Pod 14', 0.01, 0),
      plat('St Ives Country Club Pods 3B & 1', 0.02, 0),
      plat('St. Ives Memory Care', 0.005, 0.005, 0.001),
      plat('Pearl At St. Ives, The', 0.03, 0),
    ]);
    expect(got?.name).toBe('ST. IVES COUNTRY CLUB');
    expect(got?.boundary.coordinates).toHaveLength(3);
  });

  it('takes the exact name over a section named after it', () => {
    expect(
      pickPlat('Sugarloaf', [plat('Stonebrier at Sugarloaf', 0, 0, 0.05), plat('SUGARLOAF', 1, 1)])
        ?.name,
    ).toBe('SUGARLOAF');
  });

  it('keeps the circle when no plat carries all the typed words', () => {
    expect(
      pickPlat('Hidden Pines', [plat('Hidden Lake', 0, 0), plat('Pine Valley', 0, 0)]),
    ).toBeNull();
    expect(pickPlat('Brookstone Lakes', [plat('Brookstone', 0, 0)])).toBeNull();
  });
});
