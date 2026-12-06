import { parsePoint } from '@/lib/feed/segment-points';
import { bodyStopAt, endCardStart } from '@/lib/feed/tour-segments';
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
 * 的pois吗」 → yes, drawn like the rest) — but not in the page's count or rows,
 * which are the places the film did not show.
 *
 *   GET /api/mobile/community/<id-or-slug>/around
 */
import { formatDistance } from '@/lib/poi/tour-orchestrator/clip-label';
import { initialVerdict } from '@/lib/poi/tour-steps/shots';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { photoRenderUrl, preferredPhotoPath } from '@/lib/supabase/storage';
import { parseCommunityProfile } from '@/lib/zod/community-profile';

/**
 * The communities whose cards end on this page (phase667). Every other
 * community gets an empty answer, and its film plays to its own end as before.
 * Owner 2026-12-04, sending the page to store users: 「只做Avensong一个 之前说过了
 * 没有approval之前不要大规模重组」 — one community until he approves the rest.
 * Windward on his word, 2026-12-05 (phase710).
 */
export const AROUND_COMMUNITIES: ReadonlySet<string> = new Set(['avensong', 'windward']);

/** How long before the end card the phone stops the film. */
const END_CARD_LEAD_S = 1;
/** How long before a body cut's end — its music fades over the last two; at 0.2 s it is silent. */
const BODY_LEAD_S = 0.3;

/** Farther than this is not "around" a community. */
export const AROUND_MAX_M = 8047;
/**
 * Places a kind may show; the nearest win. Six since phase669 — the page
 * scrolls now, and three a kind was 「内容不够多」.
 */
export const AROUND_PER_KIND = 6;
/**
 * Three for groceries (phase711). Owner 2026-12-05, on Windward's page reading
 * as a wall of chain shopfronts — six supermarkets and big-box stores ahead of
 * anywhere to go: enough to say the weekly shop is near, no more.
 */
const AROUND_PER_KIND_FOR: Record<string, number> = { errands: 3 };
/** One department store on a page: Target, Kohl's and Walmart are one fact. */
const ONE_OF_A_TYPE = new Set(['department_store']);

/** The page's kinds, in the order they are shown. */
export const AROUND_KINDS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'errands', label: 'Groceries & errands' },
  { key: 'shop', label: 'Shopping' },
  { key: 'eat', label: 'Eat & drink' },
  { key: 'do', label: 'Things to do' },
  { key: 'outdoors', label: 'Outdoors' },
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
  // Where an errand gets run, not somewhere the page should show off
  // (phase711): Windward's first page opened on Home Depot and Dollar Tree.
  'discount_store',
  'dollar_store',
  'home_improvement_store',
  'hardware_store',
]);
const EAT =
  /(restaurant|^cafe$|coffee_shop|bakery|ice_cream_shop|^bar$|brewery|pub|winery|food_court|deli|sandwich_shop|dessert_shop|tea_house|juice_shop)/;
const ERRANDS = new Set([
  'supermarket',
  'grocery_store',
  'asian_grocery_store',
  'pharmacy',
  'drugstore',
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
  /** Google's rating and how many gave one. */
  rating?: number;
  reviews?: number;
  /** Google's own one-line description, when it has one. */
  summary?: string;
}

export interface AroundKindDTO {
  key: string;
  label: string;
  places: AroundPlaceDTO[];
}

export interface AroundDTO {
  community: { name: string; lat?: number; lng?: number };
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
   * The community's Resources links — its Explore page's — for the page's
   * third tab (phase686). Absent when its profile has none.
   */
  links?: { label: string; url: string; group?: string }[];
  /**
   * The places the film shows, for the map only (phase706): each with the
   * photo of its first shot. Absent when the film's clip list cannot say.
   */
  filmPlaces?: AroundPlaceDTO[];
}

export interface AroundCandidate {
  poiId: string;
  name: string;
  /** `aroundKind`'s answer. */
  kind: string;
  distanceM: number;
  lat: number;
  lng: number;
  photoPath: string;
  /** A centre other places sit inside (Google's `shopping_mall`): Avalon, Halcyon. */
  complex?: boolean;
  type?: string | null;
  types?: readonly string[];
  rating?: number | null;
  reviews?: number | null;
  summary?: string | null;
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
 * One place per name (two Chick-fil-As are one entry, the nearer); the film's
 * own places are left out; each kind keeps its nearest `perKind` — groceries
 * three, and one department store.
 */
export function groupAround(
  candidates: readonly AroundCandidate[],
  inFilm: ReadonlySet<string>,
  photoUrl: (path: string) => string,
  perKind = AROUND_PER_KIND,
): AroundKindDTO[] {
  const nearest = new Map<string, AroundCandidate>();
  for (const c of candidates) {
    if (inFilm.has(c.poiId) || c.distanceM > AROUND_MAX_M) continue;
    const key = c.name.trim().toLowerCase();
    const seen = nearest.get(key);
    if (!seen || c.distanceM < seen.distanceM) nearest.set(key, c);
  }
  const all = [...nearest.values()].sort((a, b) => a.distanceM - b.distanceM);
  // A centre carries what is inside it (owner 2026-12-04, 「resolve merge」):
  // Avalon, then Rumi's Kitchen and Regal Avalon as its own line, not three
  // tiles of one place.
  const centres = all.filter((c) => c.complex);
  const inside = new Map<string, string[]>();
  const merged = new Set<string>();
  for (const c of all) {
    if (c.complex) continue;
    const centre = centres.find((m) => metres(m, c) <= COMPLEX_M);
    if (!centre) continue;
    inside.set(centre.poiId, [...(inside.get(centre.poiId) ?? []), c.name]);
    merged.add(c.poiId);
  }
  return AROUND_KINDS.flatMap((kind) => {
    const once = new Set<string>();
    const places = all
      .filter((c) => c.kind === kind.key && !merged.has(c.poiId))
      .filter((c) => {
        if (!c.type || !ONE_OF_A_TYPE.has(c.type)) return true;
        if (once.has(c.type)) return false;
        once.add(c.type);
        return true;
      })
      .slice(0, Math.min(perKind, AROUND_PER_KIND_FOR[kind.key] ?? perKind))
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
          ...(c.reviews ? { reviews: c.reviews } : {}),
          ...(c.summary ? { summary: c.summary } : {}),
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

/** Metres between two points; short distances, so a flat approximation. */
function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dy = (a.lat - b.lat) * 111_320;
  const dx = (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
}

const CHUNK = 150;

type PhotoRow = {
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
};

/**
 * Read it all. The service client reads the live film's clip list — assemblies
 * are not readable with the anon key — and nothing a buyer cannot already see
 * leaves here: names, points and photos of public places.
 */
export async function fetchCommunityAround(idOrSlug: string): Promise<AroundDTO | null> {
  const sb = createUncachedServiceClient();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
  const { data: community, error } = await sb
    .from('communities')
    .select('id, slug, name, lat, lng, profile')
    .eq(isUuid ? 'id' : 'slug', idOrSlug)
    .eq('status', 'active')
    .maybeSingle();
  if (error) throw new Error(`around: community read failed: ${error.message}`);
  if (!community) return null;
  const empty: AroundDTO = { community: { name: community.name }, kinds: [] };
  if (!AROUND_COMMUNITIES.has(community.slug)) return empty;

  const [film, links, notes] = await Promise.all([
    sb
      .from('tour_assemblies')
      .select('ordered_clips, cf_stream_uid, body_stream_uid')
      .eq('community_id', community.id)
      .eq('status', 'ready')
      .is('agent_film_id', null)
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
  ]);
  const highlights = ((notes.data?.[0] as { highlights?: unknown } | undefined)?.highlights ??
    {}) as Record<string, unknown>;
  if (links.error) throw new Error(`around: places read failed: ${links.error.message}`);
  const inFilm = new Set<string>();
  const clips = film.data?.ordered_clips;
  // A second early: the card fades in over the last shot, and the phone
  // hears where the film is only every quarter second (owner 2026-12-04:
  // 「在这个页面之前还是能看到小区名字页面」).
  // The feed plays this community's BODY cut when there is one (phase678):
  // stop just short of its end, where its music has faded out.
  const hasBody =
    !!film.data?.body_stream_uid && film.data.body_stream_uid !== film.data.cf_stream_uid;
  const endCardAt = hasBody
    ? bodyStopAt(clips, BODY_LEAD_S)
    : endCardStart(clips, undefined, END_CARD_LEAD_S);
  const wholeEndCardAt = endCardStart(clips, undefined, END_CARD_LEAD_S);
  const pageLinks = parseCommunityProfile(community.profile)?.links;
  if (Array.isArray(clips)) {
    for (const c of clips) {
      const id = (c as { poi_id?: unknown } | null)?.poi_id;
      if (typeof id === 'string') inFilm.add(id);
    }
  }
  const shots = filmShots(clips);
  const rows = (links.data ?? []).filter(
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
          'id, display_name, location, primary_type, types, rating, user_ratings_total, summary:raw_place->editorialSummary->>text',
        )
        .in('id', chunk),
      sb
        .from('poi_photos')
        .select(
          'poi_id, storage_path, enhanced_path, enhanced_status, enhanced_meta, ai_tags, ai_score, width_px, height_px, source, status',
        )
        .in('poi_id', chunk)
        .neq('status', 'rejected')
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
          summary:
            typeof highlights[row.id] === 'string'
              ? (highlights[row.id] as string)
              : typeof row.summary === 'string'
                ? row.summary
                : null,
          ...at,
        });
    }
    for (const row of (ph.data ?? []) as PhotoRow[]) {
      if (!initialVerdict(row).ok) continue;
      const seen = best.get(row.poi_id);
      const rank = (r: PhotoRow) => (r.status === 'approved' ? 1 : 0) * 10 + (r.ai_score ?? 0);
      if (!seen || rank(row) > rank(seen)) best.set(row.poi_id, row);
    }
  }

  const candidates: AroundCandidate[] = rows.flatMap((r) => {
    const poi = pois.get(r.poi_id);
    const photo = best.get(r.poi_id);
    if (!poi || !photo || r.distance_m == null) return [];
    const kind = aroundKind(poi.type, poi.types, r.intent_bucket ?? 'other', poi.name);
    if (!kind) return [];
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
        summary: poi.summary,
        distanceM: r.distance_m,
        lat: poi.lat,
        lng: poi.lng,
        photoPath: preferredPhotoPath(photo),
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
  const distanceOf = new Map((links.data ?? []).map((l) => [l.poi_id, l.distance_m]));
  const home =
    community.lat != null && community.lng != null
      ? { lat: community.lat, lng: community.lng }
      : null;
  const filmPlaces: AroundPlaceDTO[] = [...shots].flatMap(([poiId, photoId]) => {
    const poi = pois.get(poiId);
    const photo = filmPhotos.get(photoId) ?? best.get(poiId);
    const distanceM = distanceOf.get(poiId) ?? (poi && home ? metres(home, poi) : null);
    if (!poi || !photo || distanceM == null) return [];
    const type = typeLabel(poi.type, poi.types);
    return [
      {
        id: poiId,
        name: poi.name,
        distance: formatDistance(distanceM),
        lat: poi.lat,
        lng: poi.lng,
        photoUrl: photoRenderUrl(preferredPhotoPath(photo), { width: 480, height: 360 }),
        ...(type ? { type } : {}),
        ...(poi.rating ? { rating: poi.rating } : {}),
        ...(poi.reviews ? { reviews: poi.reviews } : {}),
        ...(poi.summary ? { summary: poi.summary } : {}),
      },
    ];
  });

  return {
    community: {
      name: community.name,
      ...(community.lat != null && community.lng != null
        ? { lat: community.lat, lng: community.lng }
        : {}),
    },
    kinds: groupAround(candidates, inFilm, (path) =>
      photoRenderUrl(path, { width: 480, height: 360 }),
    ),
    ...(endCardAt !== null ? { endCardAt } : {}),
    ...(wholeEndCardAt !== null ? { wholeEndCardAt } : {}),
    ...(pageLinks && pageLinks.length > 0 ? { links: pageLinks } : {}),
    ...(filmPlaces.length > 0 ? { filmPlaces } : {}),
  };
}
