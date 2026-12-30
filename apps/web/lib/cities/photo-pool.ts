import { SAME_PICTURE_BITS, fingerprintDistance } from '@/lib/poi/fingerprint-distance';
/**
 * The photos a city film may be cut from (phase849): every photo behind a
 * place linked to the city, each marked usable or not by the rules a
 * community film's photos pass — and one copy of each picture.
 *
 * Read by the `script` step, which chooses from the usable ones, and by the
 * admin page, which shows each highlight against the photos it has.
 */
import { type PhotoView, parseView } from '@/lib/poi/photo-view';
import { isMadeUpPhoto } from '@/lib/poi/picture-file';
import { judgedAsPicture } from '@/lib/poi/picture-rule';
import { isReligiousPhoto, photoTitle } from '@/lib/poi/religious-content';
import { CITY_TOUR, type TourScope, cityTablesOf } from '@/lib/poi/tour-steps/scope';
import type { TourDb } from '@/lib/poi/tour-steps/shared';
import {
  CROWD_WORDS,
  SIGN_DROP_REASON,
  aroundNotThePlace,
  isEditorialReject,
  sameScene,
  sameSubject,
  showsPeople,
} from '@/lib/poi/tour-steps/shots';
import type { Json } from '@/lib/supabase/database.types';
import { readAllPages } from '@/lib/supabase/paginate';
import { notAnAreasPicture } from './area-picture';
import { cityVerdict } from './photo-verdict';
import { readCityVerdictRows } from './photo-verdict-store';

/** `aroundNotThePlace` less its sign rule, for a city's pool. PURE. */
export function notThePlace(description: string | undefined, placeName: string): string | null {
  const why = aroundNotThePlace(description, placeName);
  return why === SIGN_DROP_REASON ? null : why;
}

export interface PoolPhoto {
  id: string;
  poiId: string;
  /** `pois.google_place_id` — Google's, or a synthetic `percho:` one. */
  placeId: string;
  place: string;
  bucket: string;
  /** `pois.primary_type`: 'city_view' and 'community_amenity' are the pipeline's own. */
  placeType: string | null;
  width: number | null;
  height: number | null;
  score: number;
  description: string;
  source: string;
  usable: boolean;
  /** Why not, when it is not. */
  why?: string;
  /** Rejected for this city, or everywhere — the plan refuses it by name. */
  rejected?: string;
  /**
   * The scene it shows, as the descriptions group a place's photos (phase859):
   * the id of the scene's best photo. Not a verdict — which of a scene's
   * photos a film takes, and how many, is the script's choice.
   */
  scene?: string;
  /** 1 for the scene's best photo, 2 for the next … */
  sceneRank?: number;
  /** Where it was taken from and what it is of, once read (`lib/poi/photo-view.ts`). */
  view?: PhotoView;
}

/**
 * A city film's picture is of a place, not of the way to it: traffic, a gas
 * station, a parking lot, an information board. Georgia 400's photos were
 * night traffic and a QuikTrip (phase856). PURE.
 */
export function describesNoPlace(description: string): boolean {
  return (
    /\b(traffic|gas station|convenience store|parking lot|informational sign|signage|information board|plaque|interpretive sign|directory sign|directory board)\b/i.test(
      description,
    ) ||
    // One shop is never the place (playbook §3): Canton Street's beat came back
    // with a boutique and a gallery's front (phase859).
    /^\W*(a |an |the )?([a-z]+ ){0,2}(storefront|boutique|shop|store|restaurant|cafe|café|bakery|gallery)\b/i.test(
      description,
    ) ||
    /\b(facade|exterior|front|entrance) of (the |a |an )?[\w'& ]{0,40}\b(gallery|boutique|store|shop|restaurant|cafe|café|bakery|market)\b/i.test(
      description,
    ) ||
    // An animal is never the place (playbook §3): "Canada geese on the edge of
    // the river at Azalea Park" stood in for the park (phase859).
    /^\W*(a |an |the |two |several |a group of |a flock of )?(canada )?(geese|goose|ducks?|swans?|herons?|birds?|deer|turtles?|squirrels?|dogs?|horses?)\b/i.test(
      description,
    ) ||
    // A sign, a marker or a scoreboard is not the place it stands at
    // (phase1022): Hoschton's depot line played its historical marker, Dacula
    // opened its history on the "Historic Downtown Dacula" sign, and Archer
    // High was a scoreboard at night. A building with a sign on it stays.
    /^\W*(a |an |the )?([\w'’-]+ ){0,5}(sign|marker|scoreboard)\b/i.test(description) ||
    // A photo taken through a car's window is blurred and framed by the car
    // (phase1022.3 — owner on Acworth's "McCall Primary School seen from a
    // moving vehicle": 「糊了」).
    /\b(moving (car|vehicle)|from a (car|vehicle)|through (a |the )?(car |vehicle )?(window|windshield)|dashboard)\b/i.test(
      description,
    ) ||
    // A wall inside is not the place: Acworth's school played "a wall display …
    // featuring a portrait … and historical plaques" (owner: 「人物照片不好看」).
    /\b(wall display|display case|trophy case|bulletin board|plaques|(displayed|hung|hanging) on (a|the) ([\w-]+ )?wall)\b/i.test(
      description,
    ) ||
    // Nor is a thing on a table: Flowery Branch's farmers market was "a basket
    // filled with various fresh, colorful vegetables" (phase1022.1).
    /^\W*(a |an |the )?([\w-]+ ){0,2}(basket|plate|bowl|tray|bouquet|crate)\b/i.test(description) ||
    // A drawing of a place is not a photograph of it: Roswell's and Atlanta's
    // films each played an architect's rendering, and Hoschton's general views
    // were measured drawings of a log house.
    /\b(drawing|blueprint|floor plans?|renderings?|rendered image|artist['’]s impression|illustration|diagram)\b/i.test(
      description,
    )
  );
}

/**
 * The fewest pixels across a 9:16 frame cut from a photo may keep (phase1022).
 * Legacy Knoll Middle's only photo was a 1400 × 400 banner — 225 pixels across
 * once cut to the frame — held twelve seconds under its line.
 */
export const MIN_FRAME_PX = 320;

/** Whether a photo of this size fills a 9:16 frame; an unmeasured one passes. PURE. */
export function fillsTheFrame(width: number | null, height: number | null): boolean {
  if (!width || !height) return true;
  return Math.min(width, (height * 9) / 16) >= MIN_FRAME_PX;
}

/**
 * Words laid over the whole picture that the enhance job did not take out
 * (phase1022.3): Cherokee Bluff High's only photo was "Aerial view … with
 * overlaid text and logo" — the school's name and paw across the frame, tagged
 * before the tagger reported words (phase971), so `untext` never saw it.
 * Owner: 「全是字 都不行」. A photo the enhance job took the words off
 * (`enhanced_meta.text_removed`) is kept. PURE.
 */
export function overlaidWords(description: string, enhancedMeta: unknown): boolean {
  if ((enhancedMeta as { text_removed?: unknown } | null)?.text_removed) return false;
  return /\b(overlaid|overlay(ed)?) (text|logos?|graphics?|words|headlines?)\b|\b(text|graphic) overlay\b|\bwith (a |the )?(logo|text) (over|across)\b/i.test(
    description,
  );
}

/**
 * A photo whose own description has people in it. `showsPeople` leans on the
 * Curator's reading, and a city's photos are not read by the Curator until
 * `plan` — after the script has chosen them: Roswell's second cut put a
 * five-a-side game at the recreation centre under a line. A city film shows
 * places (owner 2026-11-15: no people as the subject; look at every frame),
 * so what the tagger saw is enough to keep the photo out. PURE.
 */
export function describesPeople(description: string): boolean {
  return (
    /\b(people|person|man|woman|men|women|visitors|vendors|guests|portraits?|cheerleaders?|athletes?|fans|crews?|marching band|players?|child(ren)?|kids?|crowds?|students?|spectators|pedestrians|shoppers|diners|audience|families|couple|cyclists?|runners?|golfers?|swimmers?|kayakers?|rowers?|rowing|crew team|rafters|performers?)\b/i.test(
      description,
    ) ||
    // An event is its crowd, whatever the description leaves out (phase1022):
    // "A classic car show taking place in front of the Hoschton City Hall" was
    // a man up close, under the film's "#1" card.
    /\b(car show|parade|ceremony|graduation|tournament)\b/i.test(description) ||
    /\b(game|match|event|festival|concert|market|fair) (taking place|in progress|under ?way)\b/i.test(
      description,
    )
  );
}

/**
 * A street with people walking along it (phase872). The street is the
 * subject; the passers-by are not — owner 2026-12-10 on Roswell's downtown,
 * where every street view had someone on the pavement and the film showed a
 * shopping centre's clock tower instead: 「只有人是画面主体才排除；远处的小路人不算」.
 * A crowd, a festival or someone in the foreground still keeps it out. PURE.
 */
export function streetWithPassersBy(description: string, curator: unknown): boolean {
  if (!/\b(street ?scape|street view|downtown|main street)\b/i.test(description)) return false;
  if (/\b(child(ren)?|kids?|students?|players?|playground)\b/i.test(description)) return false;
  const c = (curator ?? {}) as { people_prominence?: unknown };
  return c.people_prominence !== 'foreground' && !CROWD_WORDS.test(description);
}

type Row = {
  id: string;
  poi_id: string;
  width_px: number | null;
  height_px: number | null;
  status: string | null;
  rejection_reason: string | null;
  ai_score: number | null;
  ai_tags: Json;
  curator_tags: Json;
  source: string;
  content_hash: string | null;
  dhash: string | null;
  attribution: Json;
  enhanced_meta: Json;
};

/** Which of two photos to keep: the better scored, then the larger. */
const better = <T extends { score: number; width: number | null; height: number | null }>(
  a: T,
  b: T,
) => b.score - a.score || (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0);

/**
 * The copies among photos, by their picture (phase859): each photo within
 * `SAME_PICTURE_BITS` of a better one — or with the same bytes — is a copy
 * of it, whatever place it is filed under. Words never decide this: on
 * Roswell they dropped 54 different photos as "the same scene" and kept one
 * picture filed under two schools (phase857). PURE.
 */
export function copiesOf<
  T extends {
    id: string;
    hash: string | null;
    dhash: string | null;
    score: number;
    width: number | null;
    height: number | null;
  },
>(photos: readonly T[]): Map<string, string> {
  const copies = new Map<string, string>();
  const kept: T[] = [];
  for (const photo of [...photos].sort(better)) {
    const of = kept.find(
      (k) =>
        (photo.hash && k.hash === photo.hash) ||
        (photo.dhash && k.dhash && fingerprintDistance(photo.dhash, k.dhash) <= SAME_PICTURE_BITS),
    );
    if (of) copies.set(photo.id, of.id);
    else kept.push(photo);
  }
  return copies;
}

/**
 * A place's photos grouped by the scene they show, as their descriptions say
 * (phase859) — the best photo of each scene first. Owner 2026-12-09: 「文字是
 * 帮助决定同一个场景要不要取多个照片 去哪一个更好看 信息量更大」. Nothing is
 * dropped here: the script is offered a scene's best photos and chooses. PURE.
 */
export function sceneGroups<
  T extends {
    id: string;
    description: string;
    score: number;
    width: number | null;
    height: number | null;
  },
>(photos: readonly T[], placeName: string): Map<string, { scene: string; rank: number }> {
  const groups: T[][] = [];
  for (const photo of [...photos].sort(better)) {
    const group = groups.find((g) =>
      g.some(
        (k) =>
          sameScene(k.description, photo.description, placeName) ||
          sameSubject(k.description, photo.description, placeName),
      ),
    );
    if (group) group.push(photo);
    else groups.push([photo]);
  }
  const out = new Map<string, { scene: string; rank: number }>();
  for (const g of groups) {
    g.forEach((p, i) => out.set(p.id, { scene: (g[0] as T).id, rank: i + 1 }));
  }
  return out;
}

/** A photo's scene, as the `fingerprint` step's reading of the descriptions grouped them. */
export type SceneMap = Readonly<Record<string, { scene: string; rank: number }>>;

export { SAME_PICTURE_BITS, fingerprintDistance };

export async function readCityPhotoPool(
  sb: TourDb,
  cityId: string,
  cityName: string,
  /**
   * Scenes a model grouped from the descriptions (phase859) — it sees "a lake
   * from the air" in four wordings as one scene, which word overlap does not.
   * Photos it did not group fall back on word overlap.
   */
  scenes: SceneMap = {},
  /** Whose tables: a city's, or an area's own (phase1303). */
  scope: TourScope = CITY_TOUR,
): Promise<PoolPhoto[]> {
  const of = cityTablesOf(scope);
  const { data: links } = (await sb
    .from(of.pois)
    .select('poi_id, intent_bucket, pois!inner(display_name, google_place_id, primary_type)')
    .eq(of.id, cityId)
    .neq('status', 'rejected')) as {
    data: Array<{
      poi_id: string;
      intent_bucket: string | null;
      pois: {
        display_name: string | null;
        google_place_id: string | null;
        primary_type: string | null;
      } | null;
    }> | null;
  };
  const placeById = new Map((links ?? []).map((l) => [l.poi_id, l]));
  const poiIds = [...placeById.keys()];
  const rows: Row[] = [];
  // Chunked for the URL, paged for PostgREST's 1,000-row cap.
  for (let i = 0; i < poiIds.length; i += 100) {
    const chunk = poiIds.slice(i, i + 100);
    rows.push(
      ...(await readAllPages<Row>((from, to) =>
        sb
          .from('poi_photos')
          .select(
            'id, poi_id, width_px, height_px, status, rejection_reason, ai_score, ai_tags, curator_tags, source, content_hash, dhash, attribution, enhanced_meta',
          )
          .in('poi_id', chunk)
          .order('id')
          .range(from, to),
      )),
    );
  }
  const verdictRows = await readCityVerdictRows(sb, cityId, scope);

  type Tags = {
    description?: string;
    tags?: string[];
    usable?: boolean;
    primary_category?: string;
    view?: unknown;
  };
  const photos = rows.map((r): PoolPhoto & { hash: string | null; dhash: string | null } => {
    const tags = (r.ai_tags ?? {}) as Tags;
    const link = placeById.get(r.poi_id);
    const verdict = cityVerdict(r, verdictRows.get(r.id));
    const rejected =
      verdict.status === 'rejected'
        ? `${verdict.everywhere ? 'rejected everywhere' : 'rejected for this city'}${verdict.reason ? ` (${verdict.reason})` : ''}`
        : undefined;
    const why = rejected
      ? rejected
      : !tags.description
        ? 'not tagged yet'
        : isReligiousPhoto({ ...tags, title: photoTitle(r.attribution) })
          ? 'religious subject matter'
          : tags.usable === false
            ? 'the tagger found it unusable'
            : isEditorialReject(tags)
              ? 'food, an interior or a close-up — not a place'
              : // An area's film is stricter than a city's (`area-picture.ts`).
                scope.kind === 'area' && notAnAreasPicture(tags.description, r.curator_tags)
                ? (notAnAreasPicture(tags.description, r.curator_tags) as string)
                : // A photo the tagger judged as a picture has had its people
                  // judged too — a picture OF a person is unusable there; the
                  // place in use is not (phase1066, owner 2026-12-19: the same
                  // rule for city films, 「要」).
                  !judgedAsPicture(tags) &&
                    (showsPeople(r.curator_tags, tags) || describesPeople(tags.description)) &&
                    !streetWithPassersBy(tags.description, r.curator_tags)
                  ? 'people in the picture'
                  : describesNoPlace(tags.description)
                    ? 'traffic, a gas station or a sign — not a place'
                    : // What a community's film drops as not the place — a
                      // close-up, a place seen through a net, another school's
                      // photo — is not a city's place either (phase1069.3:
                      // Etowah High's field through netting, which the owner
                      // had refused on Eagle Watch, came back in Woodstock's).
                      // Not its sign rule: a landmark's entrance is a city's
                      // to show, and `describesNoPlace` already has the rest.
                      (notThePlace(tags.description, link?.pois?.display_name ?? '') ??
                      (isMadeUpPhoto(r.attribution)
                        ? 'no photograph of the place, by its file’s own name'
                        : null) ??
                      (!fillsTheFrame(r.width_px, r.height_px)
                        ? 'too small to fill the frame'
                        : overlaidWords(tags.description, r.enhanced_meta)
                          ? 'words laid over the picture'
                          : undefined));
    return {
      id: r.id,
      poiId: r.poi_id,
      placeId: link?.pois?.google_place_id ?? '',
      place: link?.pois?.display_name ?? cityName,
      bucket: link?.intent_bucket ?? 'other',
      placeType: link?.pois?.primary_type ?? null,
      width: r.width_px,
      height: r.height_px,
      score: r.ai_score ?? 0,
      description: tags.description ?? '',
      source: r.source,
      usable: !why,
      ...(why ? { why } : {}),
      ...(rejected ? { rejected } : {}),
      ...(parseView(tags.view) ? { view: parseView(tags.view) as PhotoView } : {}),
      hash: r.content_hash,
      dhash: r.dhash,
    };
  });

  // One copy of each picture across the city, by its fingerprint; then each
  // place's photos grouped by scene, best first.
  const usable = photos.filter((p) => p.usable);
  const copies = copiesOf(usable);
  const byPlace = new Map<string, typeof usable>();
  for (const p of usable) {
    if (copies.has(p.id)) continue;
    byPlace.set(p.poiId, [...(byPlace.get(p.poiId) ?? []), p]);
  }
  const grouped = new Map<string, { scene: string; rank: number }>();
  for (const [, own] of byPlace) {
    const known = own.filter((p) => scenes[p.id]);
    for (const p of known) grouped.set(p.id, scenes[p.id] as { scene: string; rank: number });
    const rest = own.filter((p) => !scenes[p.id]);
    for (const [id, s] of sceneGroups(rest, own[0]?.place ?? '')) grouped.set(id, s);
  }
  return photos.map(({ hash: _hash, dhash: _dhash, ...p }) => {
    const of = copies.get(p.id);
    if (of) return { ...p, usable: false, why: `another copy of photo ${of.slice(0, 8)}` };
    const s = grouped.get(p.id);
    return s ? { ...p, scene: s.scene, sceneRank: s.rank } : p;
  });
}
