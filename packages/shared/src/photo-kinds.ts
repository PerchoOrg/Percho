/**
 * What a place's photograph shows, in the words the side-by-side lays
 * photographs out by: a row "Pool" with each community's pool in its lane, a
 * row "Park" with each city's (phase1553; owner 2026-12-30, of
 * `/demos/compare-v9`: 「按照你建议的」).
 *
 * Read from the tags the photo reader gave the picture (`poi_photos.ai_tags`),
 * never from the name it plays under: the film calls Hillbrooke's basketball
 * pad "Hillbrooke Courts", and its first "Hillbrooke Pool" is four tennis
 * courts with a covered pool in the corner.
 */

/** A thing a community shares; the words are `HomeAmenity`'s. */
const OF_A_COMMUNITY = {
  pool: /\b(pools?|swimming|aquatic|splash)\b/,
  tennis: /\btennis\b/,
  pickleball: /\bpickleball\b/,
  clubhouse: /\b(clubhouse|club house)\b/,
  playground: /\b(playground|play area|tot lot)\b/,
  golf: /\b(golf|fairway)\b/,
  lake: /\b(lake|pond|lakefront|lakeside)\b/,
  fitness: /\b(gym|fitness|weight room)\b/,
  trails: /\b(trails?|walking path|boardwalk|greenway)\b/,
  dogpark: /\bdog park\b/,
} as const;

/** What a week in a city has. */
const OF_A_CITY = {
  downtown:
    /\b(downtown|town center|main street|city hall|cityscape|public square|midtown|streetscape)\b/,
  eat: /\b(dining|restaurants?|cafe|coffee|brewery|food hall|shopping|shops|retail|storefronts?|shopping mall|bakery)\b/,
  park: /\b(park|urban park|community park|picnic)\b/,
  trail: /\b(trails?|greenway|boardwalk|beltline|bikeway|bike path|walking path)\b/,
  arts: /\b(theatre|theater|amphitheatre|amphitheater|concert|live music|gallery|museum|exhibit)\b/,
  market: /\bfarmers'? market\b/,
} as const;

export type CommunityPhotoKind = keyof typeof OF_A_COMMUNITY;
export type CityPhotoKind = keyof typeof OF_A_CITY;

export const CITY_PHOTO_KINDS = Object.keys(OF_A_CITY) as CityPhotoKind[];

/**
 * The kinds a photograph's tags name, the one named first first: the reader
 * lists what the picture is mostly of before what else is in it. A tag is
 * read with its hyphens as spaces ("tennis-courts").
 */
function kindsIn<K extends string>(
  tags: unknown,
  rules: Readonly<Record<K, RegExp>>,
): K[] {
  if (!Array.isArray(tags)) return [];
  const found: K[] = [];
  for (const raw of tags) {
    if (typeof raw !== 'string') continue;
    const tag = raw.toLowerCase().replace(/[-_]/g, ' ');
    for (const kind of Object.keys(rules) as K[]) {
      if (rules[kind].test(tag) && !found.includes(kind)) found.push(kind);
    }
  }
  return found;
}

/** A sign with the clubhouse behind it is a picture of the way in. */
const WAY_IN = /\b(entrance|signage|monument)\b/i;

export function communityPhotoKinds(tags: unknown): CommunityPhotoKind[] {
  if (Array.isArray(tags) && tags.some((t) => typeof t === 'string' && WAY_IN.test(t))) return [];
  return kindsIn(tags, OF_A_COMMUNITY);
}
export const cityPhotoKinds = (tags: unknown): CityPhotoKind[] => kindsIn(tags, OF_A_CITY);

/**
 * The photograph that shows a kind best: the one it is named earliest on,
 * then the one that shows least else, then the film's own order. Undefined
 * where none shows it.
 */
export function bestOfKind<P extends { shows?: readonly string[] }>(
  photos: readonly P[],
  kind: string,
): P | undefined {
  let best: P | undefined;
  let rank = Number.POSITIVE_INFINITY;
  for (const p of photos) {
    const shows = p.shows ?? [];
    const at = shows.indexOf(kind);
    // No picture names a hundred kinds: the place in the list counts first.
    const mine = at * 100 + shows.length;
    if (at >= 0 && mine < rank) {
      best = p;
      rank = mine;
    }
  }
  return best;
}
