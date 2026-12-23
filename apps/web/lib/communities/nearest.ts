import type { NearestKind } from '@percho/shared/community-profile';
import { isGrocer } from '../poi/chains';

/**
 * The nearest grocery and the nearest park among the places researched around
 * a community (phase1210) — the comparison's Convenience rows.
 *
 * Until now the comparison took "the closest of each kind" from the film's
 * own stops, so its Errands row could be a mall and its Outdoors a swim club:
 * the film shows what is particular to a place, not where the weekly shop is
 * done. `community_pois` holds every place research resolved near the
 * community, the film's or not, with its distance by straight line.
 *
 * A grocery is a supermarket by Google's type, or one of the chains the
 * weekly shop is done at (`isGrocer`): "grocery_store" alone is also a deli
 * and an importer. A park is a park — not a dog run or a playground.
 */

export interface NearRow {
  name: string;
  primaryType: string | null;
  types: readonly string[] | null;
  /** Straight line from the community's point; null where it was never measured. */
  distanceM: number | null;
  /** `community_pois.intent_bucket`: "amenities" is the community's own. */
  bucket: string;
  status: string;
  businessStatus?: string | null;
}

const METRES_A_MILE = 1609.34;
/** Nearer than this is the community's own ground, not somewhere to go. */
const OWN_GROUND_M = 150;
/** Farther than this is not "the nearest" of anything a buyer would count. */
const TOO_FAR_M = 10 * METRES_A_MILE;
const PARKS = new Set(['park', 'city_park', 'state_park', 'national_park']);

const KINDS: ReadonlyArray<{ kind: NearestKind; is: (r: NearRow) => boolean }> = [
  {
    kind: 'groceries',
    is: (r) =>
      r.primaryType === 'supermarket' ||
      (r.types ?? []).includes('supermarket') ||
      isGrocer(r.name),
  },
  { kind: 'park', is: (r) => r.primaryType !== null && PARKS.has(r.primaryType) },
];

/** The nearest of each kind, groceries first; a kind with no place is left out. PURE. */
export function nearestOf(
  rows: readonly NearRow[],
): Array<{ kind: NearestKind; name: string; miles: number }> {
  const open = rows.filter(
    (r) =>
      r.status !== 'rejected' &&
      r.bucket !== 'amenities' &&
      r.distanceM !== null &&
      r.distanceM >= OWN_GROUND_M &&
      r.distanceM <= TOO_FAR_M &&
      !/CLOSED/.test(r.businessStatus ?? ''),
  );
  return KINDS.flatMap(({ kind, is }) => {
    const first = open.filter(is).sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0))[0];
    return first
      ? [
          {
            kind,
            name: first.name.slice(0, 80),
            miles: Math.round(((first.distanceM ?? 0) / METRES_A_MILE) * 10) / 10,
          },
        ]
      : [];
  });
}
