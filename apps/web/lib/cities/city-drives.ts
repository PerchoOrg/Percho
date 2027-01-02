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
/** And those are left out past this: what a profile's schema takes, and a day's drive there and back. */
const MOST_MINUTES = 240;

export async function cityDrives(city: {
  state: string;
  lat: number;
  lng: number;
}): Promise<CityFundamentals['gettingAround']> {
  const all = ANCHORS[city.state] ?? [];
  const anchors = anchorsAway(city, all);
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
