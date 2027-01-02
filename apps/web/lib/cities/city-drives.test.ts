import { afterEach, describe, expect, it, vi } from 'vitest';
import { cityDrives } from './city-drives';

const MILE = 1609.344;
/** The Mac's server, answering with these minutes and miles in the anchors' order. */
const roads = (...drives: Array<[number, number]>) =>
  vi.stubGlobal('fetch', async () =>
    Response.json({
      durations: [[0, ...drives.map(([minutes]) => minutes * 60)]],
      distances: [[0, ...drives.map(([, miles]) => miles * MILE)]],
    }),
  );
afterEach(() => vi.unstubAllGlobals());

describe("a city's drives", () => {
  it('are one figure each, with no hour said', async () => {
    roads([41, 33], [55, 46], [34, 25], [30, 20]);
    const drives = await cityDrives({ state: 'GA', lat: 34.05, lng: -84.07 });
    expect(drives[0]).toEqual({
      label: 'Downtown Atlanta · 33 mi',
      value: '~41 min',
      minutes: { min: 41, max: 41 },
    });
    expect(drives).toHaveLength(4);
  });

  it('are the downtown and the airport alone for a city too far to work there', async () => {
    roads([150, 140], [160, 150], [165, 150], [168, 152]);
    const drives = await cityDrives({ state: 'GA', lat: 33.47, lng: -81.97 });
    expect(drives.map((d) => d.label.split(' · ')[0])).toEqual([
      'Downtown Atlanta',
      'Hartsfield-Jackson',
    ]);
  });

  it('are none in a state with no anchors', async () => {
    await expect(cityDrives({ state: 'SC', lat: 32, lng: -80 })).resolves.toEqual([]);
  });
});
