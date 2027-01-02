import { afterEach, describe, expect, it, vi } from 'vitest';
import { cityConnections, cityDrives } from './city-drives';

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

describe('the station and the highway', () => {
  const at = { lat: 33.68, lng: -84.44 };
  const rail = [
    { system: 'MARTA', name: 'College Park', lat: 33.65, lng: -84.449 },
    { system: 'MARTA', name: 'East Point', lat: 33.677, lng: -84.441 },
  ];
  const ramps = [{ road: 'I-85', lat: 33.66, lng: -84.42 }];
  /** Each place's own minutes and miles, in the order it is asked about. */
  const answers = (station: Array<[number, number]>, ramp: Array<[number, number]>) =>
    vi.stubGlobal('fetch', async (url: string) => {
      const drives = url.split(';').length === 3 ? station : ramp;
      return Response.json({
        durations: [[0, ...drives.map(([minutes]) => minutes * 60)]],
        distances: [[0, ...drives.map(([, miles]) => miles * MILE)]],
      });
    });

  it('are the quickest of the near ones', async () => {
    answers(
      [
        [6, 3],
        [2, 1],
      ],
      [[5, 2]],
    );
    // Nearest by line first: East Point is asked about first and is the slower here.
    await expect(cityConnections(at, rail, ramps)).resolves.toEqual([
      {
        label: 'MARTA College Park · 1 mi',
        value: '~2 min',
        minutes: { min: 2, max: 2 },
      },
      { label: 'I-85', value: '5 min to the nearest on-ramp' },
    ]);
  });

  it('say no station to a city a long drive from any', async () => {
    answers(
      [
        [62, 50],
        [60, 48],
      ],
      [[5, 2]],
    );
    const said = await cityConnections(at, rail, ramps);
    expect(said.map((r) => r.label)).toEqual(['I-85']);
  });
});
