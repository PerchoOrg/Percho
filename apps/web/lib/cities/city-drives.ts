/**
 * A city's drives to its metro's places, for the Getting around section of its
 * page and the third figure of its card.
 *
 * Over OpenStreetMap's roads with nobody on them (`lib/communities/osrm.ts`),
 * since phase1682: they were Google's minutes at two hours of a Tuesday, which
 * may not be kept. One figure and no word of traffic with it (owner,
 * 2027-01-02: 「不用标注什么高峰不高峰的，短一点就短一点，你就换就好」).
 */
import type { CityFundamentals } from '@percho/shared/city';
import { drivesTo } from '../communities/osrm';
import { haversineMiles } from '../geo/distance';
import { anchorsAway } from './auto-profile';

/**
 * Where a metro's drives are measured to. Georgia's cities are Atlanta's;
 * Washington's are Seattle's (phase1454), until one east of the mountains is
 * made. The first is the metro's downtown: a city's page says where it sits by
 * it.
 */
export const ANCHORS: Record<string, Array<{ name: string; lat: number; lng: number }>> = {
  GA: [
    { name: 'Downtown Atlanta', lat: 33.749, lng: -84.388 },
    { name: 'Hartsfield-Jackson', lat: 33.6407, lng: -84.4277 },
    { name: 'Buckhead', lat: 33.847, lng: -84.362 },
    { name: 'Perimeter Center', lat: 33.9235, lng: -84.341 },
  ],
  WA: [
    { name: 'Downtown Seattle', lat: 47.6062, lng: -122.3321 },
    { name: 'Sea-Tac Airport', lat: 47.4435, lng: -122.3016 },
    { name: 'Downtown Bellevue', lat: 47.6154, lng: -122.1966 },
    { name: 'Redmond', lat: 47.6423, lng: -122.1391 },
  ],
};

/** A place to work further than this is none: a city there has the drive downtown and to the airport. */
const FAR_MINUTES = 90;
/** Nearer than this the city is there: East Point has its drive to the airport, 2.9 miles off. */
const THERE_MILES = 1;
/** And those are left out past this: what a profile's schema takes, and a day's drive there and back. */
const MOST_MINUTES = 240;

export async function cityDrives(city: {
  state: string;
  lat: number;
  lng: number;
}): Promise<CityFundamentals['gettingAround']> {
  const all = ANCHORS[city.state] ?? [];
  const anchors = anchorsAway(city, all, THERE_MILES);
  const found = await drivesTo(city, anchors);
  return anchors.flatMap((a, i) => {
    const d = found[i];
    if (!d || d.minutes > (all.indexOf(a) > 1 ? FAR_MINUTES : MOST_MINUTES)) return [];
    return [
      {
        label: `${a.name} · ${d.miles} mi`,
        value: `~${d.minutes} min`,
        // The two ends of a range, as the apps out there read it.
        minutes: { min: d.minutes, max: d.minutes },
      },
    ];
  });
}

/** A station further than this is no part of a city's getting around. */
const STATION_MINUTES = 40;
/** The nearest by straight line is often not the nearest by road. */
const ASKED = 3;
/** On-ramps asked about, for the same reason. */
const RAMPS_ASKED = 30;

type Near = { lat: number; lng: number };
const nearest = <P extends Near>(from: Near, places: readonly P[], n: number): P[] =>
  places
    .map((p) => ({ p, miles: haversineMiles(from, p) }))
    .sort((a, b) => a.miles - b.miles)
    .slice(0, n)
    .map(({ p }) => p);

/** The quickest of these to drive to. */
async function quickest<P extends Near>(from: Near, places: readonly P[]) {
  const found = await drivesTo(from, places);
  return (
    places
      .flatMap((p, i) => (found[i] ? [{ ...p, ...found[i] }] : []))
      .sort((a, b) => a.minutes - b.minutes)[0] ?? null
  );
}

/** The drive to the nearest rail station and to the nearest highway's ramp (phase1686). */
export async function cityConnections(
  city: Near,
  rail: ReadonlyArray<Near & { system: string; name: string }>,
  ramps: ReadonlyArray<Near & { road: string }>,
): Promise<CityFundamentals['gettingAround']> {
  const [station, ramp] = await Promise.all([
    quickest(city, nearest(city, rail, ASKED)),
    quickest(city, nearest(city, ramps, RAMPS_ASKED)),
  ]);
  return [
    ...(station && station.minutes <= STATION_MINUTES
      ? [
          {
            label: `${station.system} ${station.name} · ${station.miles} mi`.slice(0, 48),
            value: `~${Math.max(1, station.minutes)} min`,
            minutes: { min: Math.max(1, station.minutes), max: Math.max(1, station.minutes) },
          },
        ]
      : []),
    ...(ramp
      ? [{ label: ramp.road, value: `${Math.max(1, ramp.minutes)} min to the nearest on-ramp` }]
      : []),
  ];
}
