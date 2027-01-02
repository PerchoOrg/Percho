/**
 * A community's drive to each place of work (phase1095) — worked out, not asked
 * of a model and not bought per place.
 *
 * Owner, 2026-12-21, on the minutes to a highway on-ramp that Search had
 * offered as a filter: 「对于一个外州的的人 完全是噪音 … 我在意的是堵不堵车
 * 上班时长」. And, asked to measure every community: 不要调用Google.
 *
 * The minutes are OpenStreetMap's roads with nobody on them, from the
 * community's own point (`osrm.ts`; phase1682). Until then they were its
 * nearby cities' minutes in traffic, which were Google's and may not be kept.
 * Owner, 2027-01-02: 「不用标注什么高峰不高峰的，短一点就短一点 … 先有个大概的
 * 认知就行」. Against Google's off-peak minutes for 90 cities the new ones are
 * a minute shorter at the median, nine of ten within ten minutes.
 *
 * PURE: no I/O. The script is `scripts/admin/import-community-commute.ts`.
 */
import type { WorkPlace } from '@percho/shared/community-profile';
import type { DriveTo } from './osrm';

export interface Drive {
  /**
   * The same figure twice: the apps out there read a drive only where it has
   * both, one of them as the minutes at rush hour.
   */
  offPeak: number;
  rush: number;
}
export type Drives = Partial<Record<WorkPlace, Drive>>;

/** The names the city pages give the four places (`ANCHORS` in `lib/cities/city-drives.ts`). */
export const ANCHOR_PLACE: Readonly<Record<string, WorkPlace>> = {
  'Downtown Atlanta': 'downtown',
  'Hartsfield-Jackson': 'airport',
  Buckhead: 'buckhead',
  'Perimeter Center': 'perimeter',
};

/** A drive longer than this is not one to work: nobody in Savannah works in Buckhead. */
export const FAR_MINUTES = 90;

/** The drives worth saying, out of those found to `places`, in their order. */
export function drivesOf(places: readonly WorkPlace[], found: readonly (DriveTo | null)[]): Drives {
  return Object.fromEntries(
    places.flatMap((place, i) => {
      const minutes = found[i]?.minutes;
      if (minutes === undefined || minutes > FAR_MINUTES) return [];
      const whole = Math.max(1, minutes);
      return [[place, { offPeak: whole, rush: whole }]];
    }),
  );
}
