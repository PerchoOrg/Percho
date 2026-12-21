import { describe, expect, it } from 'vitest';
import {
  type MeasuredCity,
  estimate,
  fitFactors,
  leaveOneOut,
  measuredFrom,
  settled,
} from './commute';

/** A city due north of downtown, `n` tenths of a degree up, whose traffic adds half again at rush. */
function city(name: string, n: number, freeFlow: number): MeasuredCity {
  return {
    name,
    lat: 33.75 + n / 10,
    lng: -84.39,
    freeFlow: { downtown: freeFlow },
    measured: { downtown: { offPeak: freeFlow, rush: Math.round(freeFlow * 1.5) } },
  };
}

describe('measuredFrom', () => {
  it('reads the four places by the names the city pages give them, and only measured rows', () => {
    expect(
      measuredFrom([
        { label: 'Downtown Atlanta · 33 mi', minutes: { min: 49, max: 74 } },
        { label: 'Hartsfield-Jackson · 41 mi', minutes: { min: 53, max: 78 } },
        { label: 'Buckhead · 29 mi', minutes: { min: 42, max: 68 } },
        { label: 'Perimeter Center · 27 mi', minutes: { min: 36, max: 66 } },
        { label: 'MARTA Doraville · 20 mi', minutes: { min: 30, max: 52 } },
        { label: 'Average trip to work' },
      ]),
    ).toEqual({
      downtown: { offPeak: 49, rush: 74 },
      airport: { offPeak: 53, rush: 78 },
      buckhead: { offPeak: 42, rush: 68 },
      perimeter: { offPeak: 36, rush: 66 },
    });
  });
});

describe('estimate', () => {
  const cities = [city('A', 2, 20), city('B', 4, 40), city('C', 6, 60)];

  it('moves the nearby cities’ measured drive by the difference in free flow', () => {
    const factors = fitFactors(cities);
    // Rush grows half again as fast as free flow here, so f is 1.5 at rush and 1 off-peak.
    expect(factors.downtown.rush).toBeCloseTo(1.5, 5);
    expect(factors.downtown.offPeak).toBeCloseTo(1, 5);
    const between = estimate(
      { lat: 33.75 + 0.3, lng: -84.39, freeFlow: { downtown: 30 } },
      cities,
      factors,
    );
    expect(between.downtown).toEqual({ offPeak: 30, rush: 45 });
  });

  it('leaves out a place no measured city near it was measured to, and anything far from every city', () => {
    const factors = fitFactors(cities);
    expect(
      estimate(
        { lat: 33.95, lng: -84.39, freeFlow: { downtown: 30, airport: 40 } },
        cities,
        factors,
      ),
    ).not.toHaveProperty('airport');
    // Fripp Island, South Carolina.
    expect(
      estimate({ lat: 32.28, lng: -80.45, freeFlow: { downtown: 300 } }, cities, factors),
    ).toEqual({});
  });
});

describe('settled', () => {
  it('rounds, keeps rush no quicker than off-peak, and off-peak near the empty road', () => {
    expect(settled({ offPeak: 20.4, rush: 19.6 }, 20)).toEqual({ offPeak: 20, rush: 20 });
    expect(settled({ offPeak: 10, rush: 30 }, 20)).toEqual({ offPeak: 17, rush: 30 });
    expect(settled({ offPeak: 0.2, rush: 0.4 }, 0.3)).toEqual({ offPeak: 1, rush: 1 });
  });
});

describe('leaveOneOut', () => {
  it('works each city out from the others, for every method and both hours', () => {
    const cities = [city('A', 2, 20), city('B', 4, 40), city('C', 6, 60), city('D', 8, 80)];
    const rows = leaveOneOut(cities);
    expect(rows).toHaveLength(10);
    // Traffic here is exactly proportional, so the ratio and the neighbour methods are near exact.
    const rushOf = (m: string) => rows.find((r) => r.method === m && r.hour === 'rush');
    expect(rushOf('ratio')?.median).toBeLessThan(1);
    expect(rushOf('offset')?.median).toBeLessThan(1);
  });
});
