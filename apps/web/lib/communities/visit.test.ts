import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => ({ createUncachedServiceClient: vi.fn() }));

import { visitPoint } from './visit';

const home = (Latitude: number | null, Longitude: number | null) => ({ Latitude, Longitude });

describe('visitPoint', () => {
  it('is a home, the nearest to the middle of them, not the middle itself', () => {
    // Two streets either side of a lake: the middle is the water.
    expect(
      visitPoint([
        home(34.08, -84.24),
        home(34.081, -84.24),
        home(34.09, -84.22),
        home(34.0912, -84.22),
      ]),
    ).toEqual({ lat: 34.09, lng: -84.22, homes: 4 });
  });

  it('is not moved by one home filed far off', () => {
    const near = [home(34.0801, -84.2401), home(34.0802, -84.2402), home(34.0803, -84.2403)];
    expect(visitPoint([...near, home(34.1, -84.3)])).toMatchObject({ lat: 34.0802, lng: -84.2402 });
  });

  it('leaves out a home without a point, and is nothing where none has one', () => {
    expect(visitPoint([home(null, null), home(34.08, -84.24)])).toEqual({
      lat: 34.08,
      lng: -84.24,
      homes: 1,
    });
    expect(visitPoint([home(null, null)])).toBeNull();
    expect(visitPoint([])).toBeNull();
  });

  describe('with the ground the community is on', () => {
    // A square about 1.1 km on a side, its middle at 33.805, -84.37.
    const boundary = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [-84.375, 33.8],
          [-84.365, 33.8],
          [-84.365, 33.81],
          [-84.375, 33.81],
          [-84.375, 33.8],
        ],
      ],
    };
    const place = { lat: 33.805, lng: -84.37, boundary };
    const elsewhere = [home(33.8279, -84.3629), home(33.828, -84.363), home(33.8281, -84.3631)];

    it('is a home inside it, though more of the name stand elsewhere', () => {
      expect(visitPoint([...elsewhere, home(33.8052, -84.3712)], place)).toEqual({
        lat: 33.8052,
        lng: -84.3712,
        homes: 4,
      });
    });

    it('is the nearest home of the name where it holds none', () => {
      expect(visitPoint([...elsewhere, home(33.812, -84.37)], place)).toMatchObject({
        lat: 33.812,
        lng: -84.37,
      });
      expect(visitPoint([], place)).toBeNull();
    });
  });
});
