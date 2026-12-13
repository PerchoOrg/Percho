/**
 * The rules of an agent's film that are not I/O (phase426): which community
 * a batch of material is of, whether an item was taken inside it, what the
 * agent is told about a film, and when a film may be asked for.
 *
 * Owner decisions behind them (docs/design/agent-films.md): an agent starts
 * with the material, not by finding a community — the place is read from
 * where the photos were taken; a film needs one usable item (a photo or a video), at least one
 * from inside the community; one film per agent per community.
 */
import { type LatLng, haversineMeters } from '@/lib/geo/distance';

/** A film needs this many items before the agent can ask for it. */
export const MIN_ITEMS = 1;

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
  // One sentence, the rule itself (owner 2026-11-29: 「很多废话 say at least 5
  // photos are required to create a spotlight」); the grid shows how many.
  // One is enough, a photo or a video (owner 2026-12-02: 「改成一张！照片或视频」).
  if (m.usable < MIN_ITEMS) return 'Add a photo or video to create a spotlight';
  // Material with no location at all (a screenshot, a forwarded file) cannot
  // be placed; Percho checks those films by eye rather than refusing them.
  if (m.located > 0 && m.inside === 0) return `Add one photo taken inside ${communityName}`;
  return null;
}

/**
 * Whether Percho can publish a Spotlight (phase555): the agent has asked for
 * it and its film is made. A draft is still the agent's; a live or rejected
 * one has had its verdict.
 */
export function canPublish(status: FilmStatus, hasCut: boolean): boolean {
  return status === 'submitted' && hasCut;
}

export type FilmLine = {
  /** The badge on the film's row. */
  state: 'needs_material' | 'checking' | 'live' | 'not_published' | 'off';
  /** The line under the badge. */
  detail: string;
};

/** The row the agent sees for a film on the You tab. */
export function filmLine(
  status: FilmStatus,
  m: MediaSummary,
  communityName: string,
  rejectionReason: string | null,
  /** False when the agent switched it off (phase451). */
  active = true,
): FilmLine {
  switch (status) {
    case 'live':
      return active
        ? { state: 'live', detail: 'Buyers can see it in the app' }
        : { state: 'off', detail: 'Switched off — buyers do not see it' };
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

/**
 * The sizes an agent picks for a place Percho may not have (phase448), as the
 * radius of the circle drawn on the map: a street or two, a subdivision,
 * several. Medium is the default.
 */
export const AREA_RADIUS_M = { small: 250, medium: 500, large: 1000 } as const;

/** Words that say nothing about WHICH place it is. */
const GENERIC = new Set([
  'the',
  'at',
  'of',
  'and',
  'neighborhood',
  'neighbourhood',
  'community',
  'subdivision',
  'sub',
  'hoa',
  'area',
  'homes',
]);

function nameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((w) => (w === 'saint' ? 'st' : w === 'mount' ? 'mt' : w))
    .filter((w) => w.length > 0 && !GENERIC.has(w));
}

/**
 * How much of what the agent typed is in a community's name, 0–1: the share
 * of their words found there. "St Ives" against "St. Ives Country Club" is 1.
 * A word also counts when one is the start of the other and covers most of it
 * — "Lake" / "Lakes" — but not "Winder" inside "Windermere".
 */
export function nameScore(typed: string, candidate: string): number {
  return nameMatch(typed, candidate).recall;
}

/**
 * `recall`: the share of the agent's words in our name (`nameScore`).
 * `precision`: the share of our name's words the agent said — what tells
 * "Windermere" from "Orchards Muirfield at Windermere" when both contain it.
 */
export function nameMatch(typed: string, candidate: string): { recall: number; precision: number } {
  const want = nameTokens(typed);
  const have = nameTokens(candidate);
  if (want.length === 0 || have.length === 0) return { recall: 0, precision: 0 };
  const same = (a: string, b: string) => {
    if (a === b) return true;
    const [short, long] = a.length < b.length ? [a, b] : [b, a];
    return short.length >= 4 && short.length / long.length >= 0.75 && long.startsWith(short);
  };
  return {
    recall: want.filter((w) => have.some((h) => same(w, h))).length / want.length,
    precision: have.filter((h) => want.some((w) => same(w, h))).length / have.length,
  };
}

/**
 * The agent's name is our name, word for word (phase649): "waterside" is
 * "Waterside", "St Ives" is not "St. Ives Country Club". What lets a place
 * an agent asks to add turn out to be one Percho already has beside the pin.
 */
export function sameName(typed: string, candidate: string): boolean {
  const { recall, precision } = nameMatch(typed, candidate);
  return recall === 1 && precision === 1;
}

export type AreaCandidate = {
  id: string;
  name: string;
  /** Shared area over the smaller shape (`communities_in_area`). */
  overlap: number;
  distance_m: number;
};

/**
 * The community an agent's name, pin and size describe, or null for a place
 * Percho does not have (phase448; owner: 「根据他的输入以及地图上的标记和大小去
 * 匹配我们的社区」). Neither signal is trusted alone: a name is a guess at our
 * spelling, and a circle on a dense map covers several subdivisions. Each
 * candidate scores recall × 0.45 + precision × 0.25 + overlap × 0.3, and the
 * best must reach 0.45. A full name match beside the circle wins with no
 * overlap; the exact name beats a longer one that contains it ("Windermere"
 * over "Orchards Muirfield at Windermere", whose section the circle covers
 * whole); a subdivision with no name support never wins (overlap 1 alone is
 * 0.3 — the agent may be naming a new section of it).
 */
export function scoreArea(
  typed: string,
  candidates: readonly AreaCandidate[],
): { id: string; score: number } | null {
  let best: { id: string; score: number } | null = null;
  for (const c of candidates) {
    const { recall, precision } = nameMatch(typed, c.name);
    const score = recall * 0.45 + precision * 0.25 + Math.min(1, c.overlap) * 0.3;
    if (!best || score > best.score) best = { id: c.id, score };
  }
  return best && best.score >= 0.45 ? best : null;
}

/**
 * A circle as a GeoJSON polygon (32 sides) — the boundary a new place gets
 * from the agent's pin and size, until a county outline replaces it.
 */
export function circleBoundary(
  lat: number,
  lng: number,
  radiusM: number,
): { type: 'Polygon'; coordinates: number[][][] } {
  const dLat = radiusM / 111_320;
  const dLng = radiusM / (111_320 * Math.cos((lat * Math.PI) / 180));
  const ring: number[][] = [];
  for (let i = 0; i <= 32; i++) {
    const a = ((i % 32) / 32) * 2 * Math.PI;
    ring.push([
      Math.round((lng + dLng * Math.cos(a)) * 1e6) / 1e6,
      Math.round((lat + dLat * Math.sin(a)) * 1e6) / 1e6,
    ]);
  }
  return { type: 'Polygon', coordinates: [ring] };
}
