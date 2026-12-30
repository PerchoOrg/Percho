import { cityLinks } from '@/lib/cities/links';
import { type CityRegion, insideLimits, limitsRing, regionAnchors } from '@/lib/cities/region';
import { parsePoint } from '@/lib/feed/segment-points';
import { bodyStopAt, endCardStart } from '@/lib/feed/tour-segments';
import { FIVE_MILES_M } from '@/lib/geo/distance';
import { photoSizedUrl } from '@/lib/photos/sizes';
import { CHAIN_NAMES } from '@/lib/poi/chains';
import { isReligiousPlace } from '@/lib/poi/religious-content';
/**
 * The page after a community's film (phase663): the places around it that the
 * film did not show, by kind, with a photo and a point each.
 *
 * Owner 2026-12-04, on Avensong: a film cannot hold every place nearby, so it
 * tells its story with a few and the rest go on one page at the end — 「最后一
 * 张图放很多个」 — replacing the name card the film closes on (the card already
 * says the name). He picked design C of `/demos/nearby-ending-v2`: a row per
 * kind, and a map where our places are numbered over Apple's own.
 *
 * The places are the community's researched ones (`community_pois`) that have
 * a usable photo, within five miles, less the ones the live film already
 * shows. A photo is usable on the same terms as in a film (`initialVerdict`):
 * no logos, food, interiors or single homes.
 *
 * The film's own places go on the map too (phase706; owner: 「地图里有视频里包括
 * 的pois吗」 → yes, drawn like the rest), and since phase714 in the rows as
 * well, first in their kind: owner 2026-12-06, 「对城市和社区这里都要包含影片里的
 * 内容」 — left to the places a film did not show, a city's page was nineteen
 * shops, its parks and its downtown all being in the film. An app from before
 * that asks without `film=1` and gets the rows it always did.
 *
 * A city's film ends on the same page (phase714, `fetchCityAround`): the
 * places inside the city's limits, and where the city sits (`lib/cities/region.ts`).
 *
 *   GET /api/mobile/community/<id-or-slug>/around[?film=1]
 *   GET /api/mobile/city/<id-or-slug>/around
 */
import { formatDistance } from '@/lib/poi/tour-orchestrator/clip-label';
import {
  EDITORIAL_DROP_REASON,
  type PhotoPlace,
  initialVerdict,
  isEditorialReject,
} from '@/lib/poi/tour-steps/shots';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { preferredPhotoPath } from '@/lib/supabase/storage';
import { parseCommunityProfile } from '@/lib/zod/community-profile';
import { readFoundLinks } from './found-links';
import { namedPlaces, researchNames } from './named';
import { type NearCommunityDTO, communitiesNearPlaces, metres } from './near-places';
import { schoolNote } from './school-note';

/**
 * Every Percho film ends on this page — a community's and a city's (phase807;
 * owner 2026-12-08: 「尾页去掉字 加上hightlights是默认的 现在是管线里的默认一部 全部
 * 都要」). Until then a list named the films that did (phase667 Avensong alone,
 * then 28 communities and the 8 cities); the rest stopped on their name card.
 * A Spotlight still ends on its agent's card: the phone asks for this page only
 * for Percho's own films (`CommunityFace`). A film without a cut that leaves the
 * card out stops just before it (`endCardAt` on the whole film).
 */

/** How long before the end card the phone stops the film. */
const END_CARD_LEAD_S = 1;
/** How long before a body cut's end — its music fades over the last two; at 0.2 s it is silent. */
const BODY_LEAD_S = 0.3;

/** Farther than this is not "around" a community. */
export const AROUND_MAX_M = FIVE_MILES_M;
/**
 * Places a kind may show: the film's, the ones research named, then the
 * nearest (`groupAround`). Six since phase669 — the page scrolls now, and
 * three a kind was 「内容不够多」.
 */
export const AROUND_PER_KIND = 6;
/**
 * Where an errand gets run: shown, after the rest of its kind (phase712).
 * phase711 took these off the page because Windward's opened on a wall of
 * chain shopfronts; owner 2026-12-06: 「用户问会问 这附近没有home depot吗？」 —
 * a buyer wants to know the Home Depot is two miles off. So a kind keeps the
 * same nearest places it always did and only their order changes.
 */
const PRACTICAL_TYPES = new Set([
  'discount_store',
  'dollar_store',
  'home_improvement_store',
  'hardware_store',
  'department_store',
]);
/**
 * A chain is shown, after the places that are only here (phase721; owner
 * 2026-12-06, on Alpharetta's Eat & drink opening on Chick-fil-A: 「连锁的还有
 * 但是往后排」). Google's type catches fast food; nothing in a place's record
 * says "chain" for the rest, so the big ones are named.
 */
const CHAIN_TYPES = new Set(['fast_food_restaurant']);

/** The page's kinds, in the order they are shown. */
export const AROUND_KINDS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'errands', label: 'Groceries & errands' },
  { key: 'shop', label: 'Shopping' },
  { key: 'eat', label: 'Eat & drink' },
  { key: 'do', label: 'Things to do' },
  { key: 'outdoors', label: 'Outdoors' },
  { key: 'schools', label: 'Schools' },
];

/**
 * A city's kinds, in its own order (phase714): what the city is known for
 * first — its parks and somewhere to go — and the weekly shop last. A
 * community's order starts from the errands, which is what "nearby" is for.
 */
const CITY_KINDS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'outdoors', label: 'Outdoors' },
  { key: 'do', label: 'Things to do' },
  { key: 'eat', label: 'Eat & drink' },
  { key: 'shop', label: 'Shopping' },
  { key: 'errands', label: 'Groceries & errands' },
  { key: 'schools', label: 'Schools' },
];

/** Places nobody visits a neighbourhood for: they are left off the page. */
const NOT_A_DRAW = new Set([
  'doctor',
  'dentist',
  'medical_clinic',
  'medical_center',
  'hospital',
  'health',
  'veterinary_care',
  'bus_stop',
  'post_office',
  'gas_station',
  'shipping_service',
  'association_or_organization',
  'local_government_office',
  'child_care_agency',
  'beauty_salon',
  'nail_salon',
  'storage',
  'car_repair',
  'car_wash',
  'auto_parts_store',
]);
/**
 * A hotel is not somewhere to go from home. The map search brought them in as
 * things to do, for the pool or the gym Google lists of them: forty pages had a
 * Holiday Inn Express among six (phase1361; owner: 「改」). One the film shows or
 * research named is there for what it is — Chateau Elan, a winery — and stays.
 */
const HOTEL =
  /^(hotel|motel|lodging|inn|extended_stay_hotel|resort_hotel|guest_house|hostel|bed_and_breakfast)$/;
export const isHotel = (primaryType: string | null | undefined): boolean =>
  HOTEL.test(primaryType ?? '');
const EAT =
  /(restaurant|^cafe$|coffee_shop|bakery|ice_cream_shop|^bar$|brewery|pub|winery|food_court|deli|sandwich_shop|dessert_shop|tea_house|juice_shop)/;
const ERRANDS = new Set([
  'supermarket',
  'grocery_store',
  'asian_grocery_store',
  'pharmacy',
  'drugstore',
  'hardware_store',
  'home_improvement_store',
  'warehouse_store',
  'convenience_store',
]);
const OUTDOORS = new Set([
  'city_park',
  'state_park',
  'national_park',
  'park',
  'nature_preserve',
  'dog_park',
  'marina',
  'playground',
  'hiking_area',
  'garden',
  'beach',
  'lake',
]);
const SCHOOLS = new Set(['school', 'primary_school', 'secondary_school', 'school_district']);
const SHOP = /(shopping_mall|_store$|^market$|department_store)/;
/**
 * Somewhere to go. A list, not "anything else": the catch-all filed two car
 * dealers under Avensong's things to do (phase673).
 */
const DO = new Set([
  'gym',
  'fitness_center',
  'yoga_studio',
  'swimming_pool',
  'sports_complex',
  'sports_club',
  'sports_activity_location',
  'golf_course',
  'bowling_alley',
  'movie_theater',
  'amusement_center',
  'amusement_park',
  'ice_skating_rink',
  'library',
  'museum',
  'art_gallery',
  'performing_arts_theater',
  'amphitheatre',
  'community_center',
  'zoo',
  'aquarium',
  'tourist_attraction',
  'event_venue',
]);
/** When Google gave no type, the research bucket decides. */
const BY_BUCKET: Record<string, string> = {
  shopping: 'shop',
  daily_errands: 'errands',
  asian_community: 'errands',
  dining: 'eat',
  nightlife: 'eat',
  kids: 'do',
  fitness: 'do',
  civic: 'do',
  outdoor: 'outdoors',
  waterfront: 'outdoors',
  pets: 'outdoors',
  schools: 'schools',
};

/**
 * Which kind a place is, or null to leave it off. PURE.
 *
 * Google's primary type first: the research bucket is about why a place
 * matters to a buyer, not what it is — `other` held Avensong's Cogburn Road
 * Park, Eclipse di Luna and Aberdeen's Patel Brothers, and `nightlife` a
 * cinema.
 */
export function aroundKind(
  primaryType: string | null,
  types: readonly string[],
  bucket: string,
  name: string,
): string | null {
  if (/recycl|landfill|transfer station/i.test(name)) return null;
  // An indoor play park is somewhere to go, not the outdoors, whatever "park"
  // or "playground" its record carries (Johns Creek's Ninja Kidz Action Park
  // and Funville Factory Indoor Playground, phase722).
  if (/\bindoor\b|trampoline|action park|fun park/i.test(name)) return 'do';
  if (primaryType === 'amusement_center' || primaryType === 'amusement_park') return 'do';
  // A trail Google files as a road ("route") is the outdoors: Atlanta's film
  // shows the Beltline Eastside Trail, which sat on the map in no kind (phase964).
  if ((!primaryType || primaryType === 'route') && /\b(trail|greenway|riverwalk)\b/i.test(name))
    return 'outdoors';
  // A park filed under another primary type is still a park; a golf club
  // filed as an "organization" is still somewhere to go.
  if (types.some((x) => OUTDOORS.has(x))) return 'outdoors';
  if (types.includes('golf_course')) return 'do';
  const t = primaryType ?? '';
  if (NOT_A_DRAW.has(t)) return null;
  if (SCHOOLS.has(t)) return 'schools';
  if (OUTDOORS.has(t)) return 'outdoors';
  if (ERRANDS.has(t)) return 'errands';
  if (EAT.test(t)) return 'eat';
  if (SHOP.test(t) && !t.startsWith('car_')) return 'shop';
  if (DO.has(t) || types.some((x) => DO.has(x))) return 'do';
  if (t) return null;
  return BY_BUCKET[bucket] ?? null;
}

export interface AroundPlaceDTO {
  id: string;
  name: string;
  /** "0.7 mi", as the film's own place labels print it. */
  distance: string;
  lat: number;
  lng: number;
  photoUrl: string;
  /** Places inside this one — the shops and restaurants of a centre (phase673). */
  alsoHere?: string[];
  /** What it is, in words: "Supermarket", "Golf course" (phase676). */
  type?: string;
  /** Google's rating. */
  rating?: number;
  /** Google's own one-line description, when it has one. */
  summary?: string;
  /** Its street address, which with its name finds it on Google (phase1338). */
  address?: string;
  /** The communities near it, nearest first; each is in `nearCommunities` (phase1338). */
  near?: { slug: string; distance: string }[];
}

export interface AroundKindDTO {
  key: string;
  label: string;
  places: AroundPlaceDTO[];
}

export interface AroundDTO {
  /** The place the page is about — a community, or a city under the same key. */
  community: { name: string; lat?: number; lng?: number };
  /** Set for a city's page (phase714); a community's has none. */
  scope?: 'city';
  /** Where the city sits — its limits and the drives its page times. */
  region?: CityRegion;
  kinds: AroundKindDTO[];
  /**
   * Where the live film's end card begins, as a fraction of the film — where
   * the phone stops it and shows this page (phase668). Absent when the clip
   * list cannot say.
   */
  endCardAt?: number;
  /**
   * The same mark on the WHOLE film — the one the community's page plays,
   * end card and all (phase680). `endCardAt` is on the body cut when the
   * feed plays one.
   */
  wholeEndCardAt?: number;
  /**
   * The Stream uid `endCardAt` is measured on (phase770). A card loaded before
   * its community's film gained this page still plays the whole film; the
   * phone compares and stops that one at `wholeEndCardAt`, before the name.
   */
  bodyUid?: string;
  /**
   * The community's Resources links — its Explore page's — for the page's
   * third tab (phase686). Absent when its profile has none.
   */
  links?: { label: string; url: string; group?: string }[];
  /**
   * The places the film shows, for the map only (phase706): each with the
   * photo of its first shot. Absent when the film's clip list cannot say.
   * When the film's places are listed among the kinds (phase714), only those
   * that are in no kind — a park-and-ride the film chose.
   */
  filmPlaces?: AroundPlaceDTO[];
  /** Every community named by a place's `near`, once (phase1338). */
  nearCommunities?: NearCommunityDTO[];
}

/**
 * The picture for a school nobody has a photo of (phase840): a white
 * schoolhouse on the app's green, in the photo bucket. Owner 2026-12-09, on
 * Twin Lakes' schools missing from the page after the film: 「要列出来给配个
 * 什么logo图就好」. Its source is `scripts/admin/assets/school-tile.png`.
 */
export const SCHOOL_TILE_PATH = 'percho/school-tile.png';

export interface AroundCandidate {
  poiId: string;
  name: string;
  /** `aroundKind`'s answer. */
  kind: string;
  /** One of the film's own places (phase714): listed first, and never cut by the cap. */
  film?: boolean;
  distanceM: number;
  lat: number;
  lng: number;
  photoPath: string;
  /** A centre other places sit inside (Google's `shopping_mall`): Avalon, Halcyon. */
  complex?: boolean;
  type?: string | null;
  types?: readonly string[];
  rating?: number | null;
  /** How many rated it on Google: a city's order (`pick: 'known'`). */
  reviews?: number | null;
  /** Where it stands among the places research named (`named.ts`); absent for one it did not. */
  named?: number | null;
  summary?: string | null;
  address?: string | null;
}

/**
 * A line that is only what strangers scored a place on Google: "Well regarded
 * nearby: 4.5 from 1438 reviews", "Top-rated nearby: 4.7★ (408 reviews)" — what
 * `resolve` writes of a place no research named. It is not shown as the
 * place's sentence (phase1341), which tells a buyer what they can do there; the
 * rating has a line of its own. PURE.
 */
export function isRatingLine(line: string): boolean {
  return /★|\b[\d,]+ reviews?\b/i.test(line);
}

/** Types that say what a place is registered as, not what it is. */
const GENERIC_TYPES = new Set([
  'association_or_organization',
  'non_profit_organization',
  'point_of_interest',
  'establishment',
  'store',
  'service',
  'health',
  // Where it is, and not what: Big Creek Greenway read "Route" (phase1361).
  'route',
  'premise',
  'street_address',
]);

/**
 * What a place is, in words: "asian_grocery_store" → "Asian grocery store".
 * A registration type ("Association or organization") gives way to the first
 * telling one Google also lists — the YMCA is a gym. PURE.
 */
export function typeLabel(
  type: string | null | undefined,
  types: readonly string[] = [],
): string | undefined {
  const pick = [type, ...types].find((t): t is string => !!t && !GENERIC_TYPES.has(t));
  if (!pick) return undefined;
  const words = pick.replace(/_/g, ' ').trim();
  return words ? words[0]?.toUpperCase() + words.slice(1) : undefined;
}

/** A place this close to a centre is inside it. */
export const COMPLEX_M = 300;

/**
 * Group, order and cap the candidates. PURE.
 *
 * One place per name (two Chick-fil-As are one entry, the nearer); each kind
 * keeps `perKind`: the places research named, then the rest (phase1345; owner:
 * 「好」 to film, research, then what Google filled), a chain last among its
 * own of the three and the big-box and discount stores last of all. The film's
 * own places are left out — or, with `withFilm`, lead their kind and are all
 * kept, whatever the cap and however far they are.
 */
export function groupAround(
  candidates: readonly AroundCandidate[],
  inFilm: ReadonlySet<string>,
  photoUrl: (path: string) => string,
  perKind = AROUND_PER_KIND,
  opts: {
    withFilm?: boolean;
    kinds?: ReadonlyArray<{ key: string; label: string }>;
    /** Null for a scope that is not a radius (a city's limits). */
    maxM?: number | null;
    /**
     * Which come first among the named, and among the rest. `near` (a
     * community's): the nearest. `known` (a city's, phase722): the named in
     * research's own order, the rest by how many people have rated them —
     * inside a city everything is a few minutes' drive, and
     * nearest-to-the-centre put Iron Tribe Fitness on Johns Creek's page ahead
     * of places ten times as known (owner: 「城市不需要距离 … 在全城范围找最亮眼的
     * 就好」).
     */
    pick?: 'near' | 'known';
  } = {},
): AroundKindDTO[] {
  const maxM = opts.maxM === undefined ? AROUND_MAX_M : opts.maxM;
  const nearest = new Map<string, AroundCandidate>();
  for (const c of candidates) {
    if (opts.withFilm ? !c.film && inFilm.has(c.poiId) : inFilm.has(c.poiId)) continue;
    if (!c.film && maxM !== null && c.distanceM > maxM) continue;
    const key = c.name.trim().toLowerCase();
    const seen = nearest.get(key);
    const wins =
      !seen ||
      (!!c.film && !seen.film) ||
      (!!c.film === !!seen.film && c.distanceM < seen.distanceM);
    if (wins) nearest.set(key, c);
  }
  const known = opts.pick === 'known';
  const rank = (c: AroundCandidate) => c.named ?? null;
  const all = [...nearest.values()].sort((a, b) => {
    const [x, y] = [rank(a), rank(b)];
    if ((x === null) !== (y === null)) return x === null ? 1 : -1;
    if (known && x !== null && y !== null && x !== y) return x - y;
    return (known ? (b.reviews ?? 0) - (a.reviews ?? 0) : 0) || a.distanceM - b.distanceM;
  });
  // A centre carries what is inside it (owner 2026-12-04, 「resolve merge」):
  // Avalon, then Rumi's Kitchen and Regal Avalon as its own line, not three
  // tiles of one place. A place the film shows keeps its own tile.
  const centres = all.filter((c) => c.complex);
  const inside = new Map<string, string[]>();
  const merged = new Set<string>();
  for (const c of all) {
    if (c.complex || c.film) continue;
    const centre = centres.find((m) => metres(m, c) <= COMPLEX_M);
    if (!centre) continue;
    inside.set(centre.poiId, [...(inside.get(centre.poiId) ?? []), c.name]);
    merged.add(c.poiId);
  }
  return (opts.kinds ?? AROUND_KINDS).flatMap((kind) => {
    // Places that are only here, then the chains, then the big-box stores.
    const practical = (c: AroundCandidate) =>
      c.type && PRACTICAL_TYPES.has(c.type)
        ? 2
        : (c.type && CHAIN_TYPES.has(c.type)) || CHAIN_NAMES.test(c.name.trim().replace(/’/g, "'"))
          ? 1
          : 0;
    const ofKind = all.filter((c) => c.kind === kind.key && !merged.has(c.poiId));
    const film = ofKind.filter((c) => c.film);
    // The film's, research's, the rest: a chain is last in its own of the three.
    const group = (c: AroundCandidate) => (c.film ? 0 : rank(c) !== null ? 1 : 2);
    const places = [
      ...film,
      ...ofKind.filter((c) => !c.film).slice(0, Math.max(0, perKind - film.length)),
    ]
      .sort(
        (a, b) =>
          Number(practical(a) === 2) - Number(practical(b) === 2) ||
          group(a) - group(b) ||
          practical(a) - practical(b),
      )
      .map((c) => {
        const also = inside.get(c.poiId);
        return {
          id: c.poiId,
          name: c.name,
          distance: formatDistance(c.distanceM),
          lat: c.lat,
          lng: c.lng,
          photoUrl: photoUrl(c.photoPath),
          ...(also?.length ? { alsoHere: also } : {}),
          ...(typeLabel(c.type, c.types) ? { type: typeLabel(c.type, c.types) } : {}),
          ...(c.rating ? { rating: c.rating } : {}),
          ...(c.summary ? { summary: c.summary } : {}),
          ...(c.address ? { address: c.address } : {}),
        };
      });
    return places.length ? [{ key: kind.key, label: kind.label, places }] : [];
  });
}

/**
 * The film's places in the order it shows them, each with its first shot's
 * photo. PURE.
 */
export function filmShots(clips: unknown): Map<string, string> {
  const out = new Map<string, string>();
  if (!Array.isArray(clips)) return out;
  for (const c of clips) {
    const { poi_id: poi, photo_id: photo } = (c ?? {}) as { poi_id?: unknown; photo_id?: unknown };
    if (typeof poi === 'string' && typeof photo === 'string' && !out.has(poi)) out.set(poi, photo);
  }
  return out;
}

const CHUNK = 150;

export type PhotoRow = {
  poi_id: string;
  storage_path: string;
  enhanced_path: string | null;
  enhanced_status: string | null;
  enhanced_meta: { width?: number; height?: number } | null;
  ai_tags: Record<string, unknown> | null;
  ai_score: number | null;
  width_px: number | null;
  height_px: number | null;
  source: string | null;
  status: string;
  /** Set when a person gave the verdict; a rejection of theirs is final. */
  reviewed_by?: string | null;
};

/**
 * How good a photo is for a place's tile on the page, or null when it may not
 * be used at all. PURE.
 *
 * The page is not held to the whole of the film's rule (phase727). A film
 * keeps off dining rooms and gym floors (`isEditorialReject`), and the page
 * took that rule whole — so Johns Creek's best-known gym, restaurant and play
 * park, photographed from the inside as such places are, had no tile, and a
 * gym nobody had heard of did. A place's exterior is still preferred; an
 * interior stands in when there is none. Food close-ups, pets, logos, maps,
 * anything the tagger calls unusable and anything a person rejected stay out.
 */
export function pagePhotoRank(row: PhotoRow, place?: PhotoPlace): number | null {
  const verdict = initialVerdict(row, { place });
  const base = (row.status === 'approved' ? 10 : 0) + (row.ai_score ?? 0);
  if (verdict.ok) return row.status === 'rejected' ? null : 100 + base;
  const tags = (row.ai_tags ?? {}) as { primary_category?: string; description?: string };
  const interiorOnly =
    verdict.reason === EDITORIAL_DROP_REASON &&
    tags.primary_category === 'interior' &&
    !isEditorialReject({ ...tags, primary_category: 'other' });
  if (!interiorOnly) return null;
  // The film's filter stamps an interior rejected; a person's rejection is kept.
  if (row.status === 'rejected' && row.reviewed_by) return null;
  return row.ai_score ?? 0;
}

/** What `readAround` is told about the place whose page it builds. */
interface AroundSource {
  name: string;
  home: { lat: number; lng: number } | null;
  /** The live film's clip list, and whether the phone plays its cut without the end card. */
  clips: unknown;
  hasBody: boolean;
  /** That cut's Stream uid, when there is one. */
  bodyUid: string | null;
  /** The places that may be listed: the ones linked to this community or city. */
  links: ReadonlyArray<{ poi_id: string; intent_bucket: string | null; distance_m: number | null }>;
  /** A run's own notes by place id (a community's `around` step); a place's stored note is read besides. */
  highlights: Record<string, unknown>;
  /** What the newest research named, in its order (`researchNames`). */
  named: readonly string[];
  pageLinks: AroundDTO['links'];
  /** List the film's places among the kinds (phase714). */
  withFilm: boolean;
  kinds: ReadonlyArray<{ key: string; label: string }>;
  /** How far a listed place may be; null when `within` says instead. */
  maxM: number | null;
  /** Which of a kind are shown: the nearest, or the best known (`groupAround`). */
  pick: 'near' | 'known';
  /** A city's limits: a place outside is not listed. The film's own places are exempt. */
  within?: (at: { lat: number; lng: number }) => boolean;
  /** The community whose page it is: it is not near its own places. */
  communityId?: string;
}

/**
 * Read it all. The service client reads the live film's clip list — assemblies
 * are not readable with the anon key — and nothing a buyer cannot already see
 * leaves here: names, points and photos of public places.
 */
async function readAround(
  sb: ReturnType<typeof createUncachedServiceClient>,
  src: AroundSource,
): Promise<AroundDTO> {
  const { clips, highlights, home } = src;
  // A second early: the card fades in over the last shot, and the phone
  // hears where the film is only every quarter second (owner 2026-12-04:
  // 「在这个页面之前还是能看到小区名字页面」).
  // The feed plays the BODY cut when there is one (phase678): stop just
  // short of its end, where its music has faded out.
  const endCardAt = src.hasBody
    ? bodyStopAt(clips, BODY_LEAD_S)
    : endCardStart(clips, undefined, END_CARD_LEAD_S);
  const wholeEndCardAt = endCardStart(clips, undefined, END_CARD_LEAD_S);
  const inFilm = new Set<string>();
  if (Array.isArray(clips)) {
    for (const c of clips) {
      const id = (c as { poi_id?: unknown } | null)?.poi_id;
      if (typeof id === 'string') inFilm.add(id);
    }
  }
  const shots = filmShots(clips);
  const rows = src.links.filter(
    (l) => l.intent_bucket && l.intent_bucket !== 'amenities' && !inFilm.has(l.poi_id),
  );
  const ids = [...rows.map((r) => r.poi_id), ...shots.keys()];

  const pois = new Map<
    string,
    {
      name: string;
      type: string | null;
      types: string[];
      rating: number | null;
      reviews: number | null;
      summary: string | null;
      address: string | null;
      lat: number;
      lng: number;
    }
  >();
  const best = new Map<string, PhotoRow>();
  for (let i = 0; i < ids.length; i += CHUNK) {
    const chunk = ids.slice(i, i + CHUNK);
    const [p, ph] = await Promise.all([
      sb
        .from('pois')
        .select(
          'id, display_name, formatted_address, location, primary_type, types, rating, user_ratings_total, note, summary:raw_place->editorialSummary->>text',
        )
        .in('id', chunk),
      sb
        .from('poi_photos')
        .select(
          'poi_id, storage_path, enhanced_path, enhanced_status, enhanced_meta, ai_tags, ai_score, width_px, height_px, source, status, reviewed_by',
        )
        .in('poi_id', chunk)
        .not('tagged_at', 'is', null),
    ]);
    if (p.error) throw new Error(`around: pois read failed: ${p.error.message}`);
    if (ph.error) throw new Error(`around: photos read failed: ${ph.error.message}`);
    for (const row of p.data ?? []) {
      const at = parsePoint(row.location);
      if (at)
        pois.set(row.id, {
          name: row.display_name,
          type: row.primary_type,
          types: row.types ?? [],
          rating: row.rating,
          reviews: row.user_ratings_total,
          // What a buyer can do there is the place's own (phase1344); an empty one
          // says there is nothing worth saying. A school's is what research said of it.
          summary:
            row.note !== null && !SCHOOLS.has(row.primary_type ?? '')
              ? row.note || null
              : ([highlights[row.id], row.note, row.summary].find(
                  (s): s is string => typeof s === 'string' && s !== '' && !isRatingLine(s),
                ) ?? null),
          address: row.formatted_address,
          ...at,
        });
    }
    const placeOf = new Map((p.data ?? []).map((row) => [row.id, row]));
    for (const row of (ph.data ?? []) as PhotoRow[]) {
      const place = placeOf.get(row.poi_id);
      const rank = pagePhotoRank(row, place);
      if (rank === null) continue;
      const seen = best.get(row.poi_id);
      if (!seen || rank > (pagePhotoRank(seen, place) ?? -1)) best.set(row.poi_id, row);
    }
  }

  const candidates: AroundCandidate[] = rows.flatMap((r) => {
    const poi = pois.get(r.poi_id);
    const photo = best.get(r.poi_id);
    const distanceM = r.distance_m ?? (poi && home ? metres(home, poi) : null);
    if (!poi || distanceM == null) return [];
    if (src.within && !src.within(poi)) return [];
    // Places of worship are on no page (CLAUDE.md, the films' own rule).
    if (isReligiousPlace({ name: poi.name, primaryType: poi.type, types: poi.types })) return [];
    const kind = aroundKind(poi.type, poi.types, r.intent_bucket ?? 'other', poi.name);
    if (!kind) return [];
    // A school with no photo anywhere is still listed, on `SCHOOL_TILE_PATH`
    // (phase840); any other place without one is left off.
    if (!photo && kind !== 'schools') return [];
    return [
      {
        poiId: r.poi_id,
        name: poi.name,
        kind,
        complex: poi.types.includes('shopping_mall') || poi.type === 'shopping_mall',
        type: poi.type,
        types: poi.types,
        rating: poi.rating,
        reviews: poi.reviews,
        // Which homes a school takes is not ours to say (`school-note.ts`).
        summary: poi.summary && kind === 'schools' ? schoolNote(poi.summary) : poi.summary,
        address: poi.address,
        distanceM,
        lat: poi.lat,
        lng: poi.lng,
        photoPath: photo ? preferredPhotoPath(photo) : SCHOOL_TILE_PATH,
      },
    ];
  });

  const filmPhotos = new Map<string, PhotoRow>();
  const shotIds = [...shots.values()];
  for (let i = 0; i < shotIds.length; i += CHUNK) {
    const ph = await sb
      .from('poi_photos')
      .select(
        'id, poi_id, storage_path, enhanced_path, enhanced_status, enhanced_meta, ai_tags, ai_score, width_px, height_px, source, status',
      )
      .in('id', shotIds.slice(i, i + CHUNK));
    if (ph.error) throw new Error(`around: film photos read failed: ${ph.error.message}`);
    for (const row of ph.data ?? []) filmPhotos.set(row.id, row as PhotoRow);
  }
  const linkOf = new Map(src.links.map((l) => [l.poi_id, l]));
  // The film's places, each with the photo of its first shot — a tile and a
  // pin look like what the buyer just watched (phase706). Not the community's
  // own places: the page and its map are what is AROUND it (owner 2026-12-06:
  // 「社区highlights 和地图 不要在小区内部的」).
  const filmCandidates: AroundCandidate[] = [...shots].flatMap(([poiId, photoId]) => {
    const poi = pois.get(poiId);
    const photo = filmPhotos.get(photoId) ?? best.get(poiId);
    const link = linkOf.get(poiId);
    const distanceM = link?.distance_m ?? (poi && home ? metres(home, poi) : null);
    const bucket = link?.intent_bucket ?? 'other';
    if (!poi || !photo || distanceM == null || bucket === 'amenities') return [];
    // The film chose it, so what kind of place it is decides only where it
    // is listed. One that is no kind (a park-and-ride) stays on the map.
    const kind = aroundKind(poi.type, poi.types, bucket, poi.name) ?? BY_BUCKET[bucket] ?? '';
    return [
      {
        poiId,
        name: poi.name,
        kind,
        film: true,
        type: poi.type,
        types: poi.types,
        rating: poi.rating,
        reviews: poi.reviews,
        // Which homes a school takes is not ours to say (`school-note.ts`).
        summary: poi.summary && kind === 'schools' ? schoolNote(poi.summary) : poi.summary,
        address: poi.address,
        distanceM,
        lat: poi.lat,
        lng: poi.lng,
        photoPath: preferredPhotoPath(photo),
      },
    ];
  });

  // The schools are the listings' own, not research's pick of them.
  const named = namedPlaces(src.named, [
    ...filmCandidates,
    ...candidates.filter((c) => c.kind !== 'schools').sort((a, b) => a.distanceM - b.distanceM),
  ]);
  const ranked = candidates
    .map((c) => ({ ...c, named: named.get(c.poiId) ?? null }))
    .filter((c) => c.named !== null || !isHotel(c.type));

  const url = (path: string) => photoSizedUrl(path, 'around');
  const kinds = groupAround(
    src.withFilm ? [...filmCandidates.filter((c) => c.kind), ...ranked] : ranked,
    inFilm,
    url,
    AROUND_PER_KIND,
    { withFilm: src.withFilm, kinds: src.kinds, maxM: src.maxM, pick: src.pick },
  );
  const listed = new Set(kinds.flatMap((k) => k.places.map((p) => p.id)));
  const filmPlaces: AroundPlaceDTO[] = filmCandidates
    .filter((c) => !listed.has(c.poiId))
    .map((c) => {
      const type = typeLabel(c.type, c.types);
      return {
        id: c.poiId,
        name: c.name,
        distance: formatDistance(c.distanceM),
        lat: c.lat,
        lng: c.lng,
        photoUrl: url(c.photoPath),
        ...(type ? { type } : {}),
        ...(c.rating ? { rating: c.rating } : {}),
        ...(c.summary ? { summary: c.summary } : {}),
        ...(c.address ? { address: c.address } : {}),
      };
    });

  // Not worth the page: without it a place's card has its line to Google.
  const around = await communitiesNearPlaces(
    [...kinds.flatMap((k) => k.places), ...filmPlaces],
    src.communityId,
  ).catch((err: unknown) => {
    console.warn(
      '[around] communities near the places not read',
      err instanceof Error ? err.message : err,
    );
    return null;
  });
  const withNear = (p: AroundPlaceDTO): AroundPlaceDTO => {
    const near = around?.near.get(p.id);
    return near?.length ? { ...p, near } : p;
  };

  return {
    community: { name: src.name, ...(home ?? {}) },
    kinds: kinds.map((k) => ({ ...k, places: k.places.map(withNear) })),
    ...(endCardAt !== null ? { endCardAt } : {}),
    ...(wholeEndCardAt !== null ? { wholeEndCardAt } : {}),
    ...(src.bodyUid ? { bodyUid: src.bodyUid } : {}),
    ...(src.pageLinks && src.pageLinks.length > 0 ? { links: src.pageLinks } : {}),
    ...(filmPlaces.length > 0 ? { filmPlaces: filmPlaces.map(withNear) } : {}),
    ...(around?.communities.length ? { nearCommunities: around.communities } : {}),
  };
}

/**
 * What the newest research of a community or a city named. Not worth the page:
 * without it the places stand as they did, by distance or by how well known.
 */
function namedIn(read: {
  data: ReadonlyArray<{ agents: unknown }> | null;
  error: { message: string } | null;
}): string[] {
  if (read.error) console.warn('[around] what research named not read', read.error.message);
  return researchNames(read.data?.[0]?.agents);
}

const isUuid = (s: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

export async function fetchCommunityAround(
  idOrSlug: string,
  opts: {
    /** `?film=1`: the film's places among the rows (phase714). */
    withFilm?: boolean;
    /** The page as it will be with this cut, which may not be on show yet (phase1218). */
    cut?: string;
  } = {},
): Promise<AroundDTO | null> {
  const sb = createUncachedServiceClient();
  const { data: community, error } = await sb
    .from('communities')
    .select('id, slug, name, lat, lng, profile')
    .eq(isUuid(idOrSlug) ? 'id' : 'slug', idOrSlug)
    .eq('status', 'active')
    .maybeSingle();
  if (error) throw new Error(`around: community read failed: ${error.message}`);
  if (!community) return null;
  const films = sb
    .from('tour_assemblies')
    .select('ordered_clips, cf_stream_uid, body_stream_uid')
    .eq('community_id', community.id)
    .eq('status', 'ready');
  const [film, links, notes, named] = await Promise.all([
    (opts.cut ? films.eq('id', opts.cut) : films.is('agent_film_id', null))
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    sb
      .from('community_pois')
      .select('poi_id, intent_bucket, distance_m')
      .eq('community_id', community.id)
      .neq('status', 'rejected')
      .lte('distance_m', AROUND_MAX_M),
    // Research's one-line notes per place, from the newest run whose `around`
    // step kept them (phase678).
    sb
      .from('community_tour_runs')
      .select('highlights:step_results->around->highlights')
      .eq('community_id', community.id)
      .not('step_results->around->highlights', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1),
    sb
      .from('community_tour_runs')
      .select('agents:step_results->agent_research->agents')
      .eq('community_id', community.id)
      .not('step_results->agent_research->agents', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1),
  ]);
  if (links.error) throw new Error(`around: places read failed: ${links.error.message}`);
  const withFilm = opts.withFilm === true;
  return readAround(sb, {
    name: community.name,
    home:
      community.lat != null && community.lng != null
        ? { lat: community.lat, lng: community.lng }
        : null,
    clips: film.data?.ordered_clips,
    // Since phase812 a film without its card is one file (body = whole).
    hasBody: !!film.data?.body_stream_uid,
    bodyUid: film.data?.body_stream_uid ?? null,
    links: links.data ?? [],
    highlights: ((notes.data?.[0] as { highlights?: unknown } | undefined)?.highlights ??
      {}) as Record<string, unknown>,
    named: namedIn(named),
    pageLinks: parseCommunityProfile(community.profile)?.links,
    withFilm,
    kinds: AROUND_KINDS,
    maxM: AROUND_MAX_M,
    pick: 'near',
    communityId: community.id,
  });
}

/**
 * The page after a CITY's film (phase714): the places inside its limits —
 * the film's among them — and where the city sits.
 */
export async function fetchCityAround(idOrSlug: string): Promise<AroundDTO | null> {
  const sb = createUncachedServiceClient();
  const { data: city, error } = await sb
    .from('cities')
    .select('id, slug, name, state, county, lat, lng, website, profile, boundary')
    .eq(isUuid(idOrSlug) ? 'id' : 'slug', idOrSlug)
    .eq('status', 'active')
    .maybeSingle();
  if (error) throw new Error(`around: city read failed: ${error.message}`);
  if (!city) return null;
  const [film, links, named] = await Promise.all([
    sb
      .from('city_tour_assemblies')
      .select('ordered_clips, cf_stream_uid, body_stream_uid')
      .eq('city_id', city.id)
      .eq('status', 'ready')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    sb
      .from('city_pois')
      .select('poi_id, intent_bucket, distance_m')
      .eq('city_id', city.id)
      .neq('status', 'rejected'),
    sb
      .from('city_tour_runs')
      .select('agents:step_results->agent_research->agents')
      .eq('city_id', city.id)
      .not('step_results->agent_research->agents', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1),
  ]);
  if (links.error) throw new Error(`around: places read failed: ${links.error.message}`);
  const found = await readFoundLinks(sb, city).catch((err) => {
    console.warn('[around] found links unavailable', err);
    return {};
  });
  const home = city.lat != null && city.lng != null ? { lat: city.lat, lng: city.lng } : null;
  const page = await readAround(sb, {
    name: city.name,
    home,
    clips: film.data?.ordered_clips,
    // Since phase812 a film without its card is one file (body = whole).
    hasBody: !!film.data?.body_stream_uid,
    bodyUid: film.data?.body_stream_uid ?? null,
    links: links.data ?? [],
    highlights: {},
    named: namedIn(named),
    pageLinks: cityLinks(
      {
        name: city.name,
        state: city.state,
        county: city.county,
        lat: city.lat,
        lng: city.lng,
        website: city.website,
      },
      found,
    ),
    withFilm: true,
    kinds: CITY_KINDS,
    maxM: null,
    pick: 'known',
    // No limits on the row: what is linked to the city is what there is.
    within: (at) => insideLimits(city.boundary, at) ?? true,
  });
  const limits = limitsRing(city.boundary);
  return {
    ...page,
    scope: 'city',
    region: {
      ...(limits ? { limits } : {}),
      anchors: regionAnchors((city.profile as { gettingAround?: unknown } | null)?.gettingAround),
    },
  };
}
