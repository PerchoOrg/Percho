/**
 * The rules of an agent's film that are not I/O (phase426): which community
 * a batch of material is of, whether an item was taken inside it, what the
 * agent is told about a film, and when a film may be asked for.
 *
 * Owner decisions behind them (docs/design/agent-films.md): an agent starts
 * with the material, not by finding a community — the place is read from
 * where the photos were taken; a film needs five usable items, at least one
 * from inside the community; one film per agent per community.
 */
import { type LatLng, haversineMeters } from '@/lib/geo/distance';

/** A film needs this many items before the agent can ask for it. */
export const MIN_ITEMS = 5;

/** More than this in one film is a phone's whole camera roll, not a film. */
export const MAX_ITEMS = 40;

/**
 * Near enough to a community's point to count as taken inside it, when the
 * community has no boundary. A typical Georgia subdivision is a few hundred
 * metres across; `match_community`'s nearest fallback uses 250 m from the
 * point, and an amenity photo is often taken from its edge.
 */
export const INSIDE_RADIUS_M = 400;

/** One item's location, matched by `match_community` (null: no match). */
export type ItemMatch = {
  communityId: string | null;
};

export type PlaceVote = {
  communityId: string;
  /** Items matched to it. */
  count: number;
  /** Items that had a location at all. */
  located: number;
};

/**
 * The community most of the located items were taken in. Null when no item
 * had a location or none matched a community — the agent then names the
 * place. Ties go to the community met first, i.e. the earlier photo.
 */
export function pickPlace(matches: readonly ItemMatch[]): PlaceVote | null {
  const counts = new Map<string, number>();
  for (const m of matches) {
    if (m.communityId) counts.set(m.communityId, (counts.get(m.communityId) ?? 0) + 1);
  }
  let best: PlaceVote | null = null;
  for (const [communityId, count] of counts) {
    if (!best || count > best.count) best = { communityId, count, located: matches.length };
  }
  return best;
}

/**
 * Whether an item was taken inside the film's community: `match_community`
 * named it, or — for a community with no boundary, such as one the agent
 * just added — it is within `INSIDE_RADIUS_M` of the community's point.
 */
export function isInside(opts: {
  matchedCommunityId: string | null;
  filmCommunityId: string;
  item: LatLng | null;
  communityPoint: LatLng | null;
}): boolean {
  if (opts.matchedCommunityId === opts.filmCommunityId) return true;
  if (!opts.item || !opts.communityPoint) return false;
  return haversineMeters(opts.item, opts.communityPoint) <= INSIDE_RADIUS_M;
}

export type FilmStatus = 'draft' | 'submitted' | 'live' | 'rejected';

export type MediaSummary = {
  /** Items whose bytes arrived (`uploaded` or `ready`). */
  usable: number;
  /** Of those, how many have a location. */
  located: number;
  /** Of those, how many were taken inside the community. */
  inside: number;
};

/** What stands between a draft and asking for the film, in the agent's words. Null: nothing. */
export function missing(m: MediaSummary, communityName: string): string | null {
  if (m.usable < MIN_ITEMS) {
    const n = MIN_ITEMS - m.usable;
    return `Add ${n} more photo${n === 1 ? '' : 's'} or video${n === 1 ? '' : 's'}`;
  }
  // Material with no location at all (a screenshot, a forwarded file) cannot
  // be placed; Percho checks those films by eye rather than refusing them.
  if (m.located > 0 && m.inside === 0) return `Add one photo taken inside ${communityName}`;
  return null;
}

export type FilmLine = {
  /** The badge on the film's row. */
  state: 'needs_material' | 'checking' | 'live' | 'not_published';
  /** The line under the badge. */
  detail: string;
};

/** The row the agent sees for a film on the You tab. */
export function filmLine(
  status: FilmStatus,
  m: MediaSummary,
  communityName: string,
  rejectionReason: string | null,
): FilmLine {
  switch (status) {
    case 'live':
      return { state: 'live', detail: 'Buyers can see it in the app' };
    case 'submitted':
      return { state: 'checking', detail: 'Percho is making it — usually within a day' };
    case 'rejected':
      return { state: 'not_published', detail: rejectionReason ?? 'Percho could not publish it' };
    default: {
      const gap = missing(m, communityName);
      return gap
        ? { state: 'needs_material', detail: gap }
        : { state: 'needs_material', detail: 'Ready — tap to ask for your film' };
    }
  }
}

/**
 * Whether a new version of a live Spotlight can be asked for (phase446): the
 * photos and videos added since its current cut, and whether the agent has
 * already asked. Before the first cut there is no version to renew.
 */
export function remakeState(
  cutAt: string | null,
  media: readonly { status: string; created_at: string }[],
  requestedAt: string | null,
): { newItems: number; state: 'none' | 'available' | 'requested' } {
  if (!cutAt) return { newItems: 0, state: 'none' };
  const cut = Date.parse(cutAt);
  const newItems = media.filter(
    (m) => m.status !== 'uploading' && m.status !== 'not_used' && Date.parse(m.created_at) > cut,
  ).length;
  if (requestedAt && Date.parse(requestedAt) > cut) return { newItems, state: 'requested' };
  return { newItems, state: newItems > 0 ? 'available' : 'none' };
}
