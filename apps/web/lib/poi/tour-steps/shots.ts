/**
 * The shot list: what the `photos` step plans and the `assemble` step renders.
 *
 * Lives apart from either step because both need it — photos computes and
 * persists it, assemble reads it back.
 */

import { TOUR_XFADE_S } from '@/lib/feed/tour-segments';
import { showsAChain } from '@/lib/poi/chains';
import { showsElsewhere } from '@/lib/poi/elsewhere';
import { playedSize } from '@/lib/poi/enlarged-size';
import { SAME_PICTURE_BITS, fingerprintDistance } from '@/lib/poi/fingerprint-distance';
import { onlyBorrowsTheName } from '@/lib/poi/own-places';
import { isMadeUpPhoto } from '@/lib/poi/picture-file';
import { isStrongPicture, judgedAsPicture } from '@/lib/poi/picture-rule';
import {
  RELIGIOUS_PHOTO_DROP_REASON,
  isReligiousPhoto,
  photoTitle,
} from '@/lib/poi/religious-content';
import { sameImage, variantKey } from '@/lib/poi/same-image';
import {
  AMENITY_LABEL,
  type Amenity,
  COMMUNITY_ACT_CLIP_BUDGET,
  amenityOf,
  communityActSlots,
} from '@/lib/poi/tour-orchestrator/amenity';
import { OFFERED_PER_PLACE, plainest } from '@/lib/poi/tour-orchestrator/pick-pictures';
import type { TourPlanPhoto } from '@/lib/poi/tour-orchestrator/plan';
import type { PhotoAnnotation } from '@/lib/poi/tour-orchestrator/types';
import { type TourScope, idColumnOf, poisTableOf } from './scope';
import { type RunRow, type TourDb, mustWrite } from './shared';

/** A community film shorter than this, as played, gets a `film_short` warning. */
export const FILM_SHORT_S = 55;

/**
 * The photos that have a generated clip ready, and how long it runs: the cut
 * plays it before any still (`worker.py`, AI first), at that length and no
 * other. Windward's told film came out six seconds short for not knowing it.
 */
export async function madeClips(
  sb: TourDb,
  photoIds: readonly string[],
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (let i = 0; i < photoIds.length; i += 100) {
    const { data } = (await sb
      .from('photo_clips')
      .select('photo_id, duration_s')
      .eq('engine', 'seedance')
      .eq('status', 'ready')
      .in('photo_id', photoIds.slice(i, i + 100))) as {
      data: Array<{ photo_id: string; duration_s: number }> | null;
    };
    for (const c of data ?? []) out.set(c.photo_id, Number(c.duration_s));
  }
  return out;
}

/** One planned clip as the photos step persisted it. */
export interface PlannedShot {
  photo_id: string;
  poi_id: string;
  poi_name: string;
  engine: string;
  move: string | null;
  duration_s: number;
  prompt: string | null;
  ai_generated: boolean;
}

/**
 * The longest a shot cut from an agent's video runs, in seconds. 4.5 until
 * phase559; a longer video now gives its steadiest stretch of this length.
 */
export const FOOTAGE_MAX_S = 20;

/**
 * Shots whose photo stands for an agent's video play the video itself
 * (phase457): engine `footage`, no camera move or prompt (the footage moves on
 * its own), never AI.
 *
 * The whole video (owner 2026-12-02: 「如果是用户拍的视频尽量完整保留 除非是像素
 * 或者抖动的原因需要截取」) — his 9.9 s walk through Nottingham Gate had played
 * for 3 s, because the shot took the length the plan gives a photo. Less half
 * a second at each end, the hand reaching for the button; the worker may take
 * more off an end that shakes (`footage.py`). `footageS` maps a photo id to
 * its video's length.
 */
export function asFootage<T extends { photo_id: string }>(
  shots: readonly T[],
  footageS: ReadonlyMap<string, number>,
): Array<
  T | (T & { engine: 'footage'; move: null; prompt: null; ai_generated: false; duration_s: number })
> {
  return shots.map((s) => {
    const videoS = footageS.get(s.photo_id);
    if (videoS === undefined) return s;
    const duration_s = Math.round(Math.max(1.5, Math.min(FOOTAGE_MAX_S, videoS - 1)) * 10) / 10;
    return {
      ...s,
      engine: 'footage' as const,
      move: null,
      prompt: null,
      ai_generated: false as const,
      duration_s,
    };
  });
}

/** The shot list the photos step planned, or [] if it has not run. */
export function plannedShots(run: RunRow): PlannedShot[] {
  const photos = run.step_results.photos as { shots?: PlannedShot[] } | undefined;
  return Array.isArray(photos?.shots) ? photos.shots : [];
}

/**
 * How many clips a kind of place earns.
 *
 * Owner 2026-08-19: "some places like gym we only need 1 picture". Screen time
 * is the scarce thing in a 70-second film, and these places are not
 * equivalent — a park or a restaurant is atmosphere a buyer lingers on; a gym
 * or an urgent care is a fact they need confirmed once. One shot answers "yes,
 * there is one, and it is three miles away"; a second says nothing more.
 *
 * The community's own amenities get the most, because they are the subject.
 */
const CLIPS_BY_BUCKET: Record<string, number> = {
  amenities: 3,
  // 3, not 2. Two reasons, both the owner's on 2026-08-19: he asked for a
  // third Lambert High frame ("we can get another high school pic there as
  // well"), and the schools chapter has to be long enough for the voice-over
  // to name all three tiers ("school we may need to reserve some time for tts
  // to talk about it"). Schools are the one bucket he has called #1.
  schools: 3,
  outdoor: 2,
  // One: a restaurant's or a shop's second photo is its front again (owner
  // 2026-12-03, Tequila Mama twice in Suwanee Green: 「重复了」).
  dining: 1,
  shopping: 1,
  kids: 2,
  waterfront: 2,
  asian_community: 2,
  // Confirmed, not toured.
  fitness: 1,
  healthcare: 1,
  civic: 1,
  daily_errands: 1,
  pets: 1,
  transit: 1,
  work_hubs: 1,
  nightlife: 1,
  other: 1,
};
const DEFAULT_CLIPS_PER_POI = 2;
function clipsAllowedFor(bucket: string | null | undefined): number {
  return CLIPS_BY_BUCKET[bucket ?? ''] ?? DEFAULT_CLIPS_PER_POI;
}

/**
 * The pipeline's own verdict on one photo, before any ordering happens.
 *
 * These are the gates that say a photo is UNUSABLE — policy and measurable
 * quality — as opposed to the per-POI caps and scoring, which only say a
 * usable photo did not make this particular cut. Only the former is a verdict
 * worth writing to `poi_photos.status`, and the distinction is the whole point:
 * "rejected" has to mean "never use this", or the owner's review list fills up
 * with photos that were merely runners-up.
 *
 * Exported so the `photos` step can record the verdict BEFORE the owner
 * reviews, and `computeFinalShots` can apply the same test after. One function,
 * so the proposal he reviews and the filter that runs later cannot disagree.
 */
/**
 * Listing photography, in a film that is not a listing.
 *
 * A community film is about the community. One house shot as a portrait is a
 * listing photo whatever site it came from, and a kitchen is a listing photo
 * even when nobody lives there yet — Bellmoore Park's builder site handed the
 * pipeline 92 interior and exterior photos of two specific houses for sale
 * (2026-08-23). Several houses together are a different thing: a streetscape
 * reads as a neighbourhood, which is the subject.
 *
 * Owner, setting the line: "it is ok to have photos for multiple houses to
 * give a vibe but not single one even inside designs".
 *
 * A rejection, not a deletion: the photo sits in the table with its reason and
 * the owner can promote it, which is the point of the review.
 */
const LISTING_SCOPES = new Set(['single_home', 'home_interior']);
export const LISTING_PHOTO_DROP_REASON = 'listing photo — one home, not the community';

/** The place a photo is filed under, as `pois` has it. */
export interface PhotoPlace {
  display_name: string | null;
  primary_type: string | null;
}
const SIGHT_TYPE =
  /^(historical_landmark|historical_place|cultural_landmark|((art|history)_)?museum)$/;
const SIGHT_NAME_FILLER = /^(historic(al)?|national|home|museum|site|district|park|square)$/;
/**
 * A sight that is itself a house, called by its own name (phase1487): that
 * picture is the sight, not one home. Dunwoody's line on the Cheek-Spruill
 * House had no photograph to show — its farmhouse was refused by the rule
 * above, front and porch, and only the shed beside it was kept. The name has to
 * be there: a rented room filed under Roswell's Historic District, or a house
 * under Newnan Square, is still one home. PURE.
 */
function isHouseThatIsTheSight(description: string | undefined, place?: PhotoPlace | null) {
  if (!SIGHT_TYPE.test(place?.primary_type ?? '')) return false;
  const own = nameWords(place?.display_name ?? '').filter((w) => !SIGHT_NAME_FILLER.test(w));
  const said = new Set(nameWords(description ?? ''));
  return own.length > 0 && own.every((w) => said.has(w));
}

/**
 * What the editorial pass rejected by eye on every batch — food and drink
 * close-ups, the inside of shops, gyms and cafés, dogs (phase511: 21 + 31 + 3;
 * phase521: ~100 more) — now rejected by the tagger's own words, so a batch
 * runs without anyone looking at contact sheets (owner 2026-12-02: run the
 * pipeline, he reviews at the end). The owner can still promote any of them.
 */
const EDITORIAL_CATEGORIES = new Set(['food', 'interior']);
// A breed is a dog too: "A French Bulldog standing on the tiled floor of a
// veterinary clinic" played in Echelon's re-make (phase808). A school's mascot
// is not a pet — "a Bulldog mascot statue", a field painted 'BULLDOGS' — so
// quoted words and a mascot do not count.
// Nor is a dog park, or someone walking a dog down a trail: Settles Bridge
// Park's "paved path leading to a fenced-in dog park" and "a person walking a
// dog in the distance" were both dropped as pets (phase1063.19).
const NOT_THE_PET = /\bdog[- ](parks?|runs?|areas?)\b|\bwalking (an?|the|their|his|her) dogs?\b/gi;
const isPet = (description: string) => {
  const said = description.replace(/'[^']*'|"[^"]*"/g, '').replace(NOT_THE_PET, '');
  return PET_WORDS.test(said) && !/\bmascots?\b/i.test(said);
};
const PET_WORDS =
  /\b(dogs?|puppy|puppies|cats?|kittens?|\w*dogs?|retrievers?|terriers?|poodles?|labradors?|shepherds?|spaniels?|beagles?|corgis?|huskies|husky|chihuahuas?|dachshunds?|pugs?)\b/i;
/**
 * A logo or an event flyer from a site's news page — the tagger files both as
 * `signage`, next to the entrance monuments it should keep. Judged on how the
 * description STARTS ("Logo for Tutu School", "A digital flyer for 'Letters to
 * Santa'"), so "a welcome sign with the park logo" stays (phase527: Halcyon
 * and Millwater re-plans). An advertisement in the frame is `AD_IN_FRAME`.
 */
const GRAPHIC_START =
  /^(an? |the )?(digital |printed |promotional |event )?(flyer|logo|poster|announcement|advertisement|graphic|illustration)\b/i;
/**
 * A brand's logo named first: "Trader Joe's logo on a black background" was the
 * second shot of Halcyon Garden Homes' film (phase530). The logo has to be the
 * SUBJECT — nothing before it but the brand — so a sign, wall or building that
 * carries one still passes.
 */
const BRAND_LOGO_START =
  /^(an? |the )?((?!sign|signage|wall|building|entrance|with|and|featuring|showing)[^\s,.]+ ){1,4}(logo|wordmark)\b/i;
/**
 * A map or a plan named first: a trail-map board is not the park it stands in.
 * Union Hill Park's one usable photo was "Informational map sign for Big Creek
 * Greenway", and it played as the park in Windward's re-cut (phase710).
 * A word with a hyphen counts as a word ("A color-coded site map of the
 * Martin's Landing community" played in its film), and an information or trail
 * board that carries a map is one too, wherever the map is named (Echelon's
 * "Information sign with a detailed trail map …") — phase768.
 */
const PLAN_START =
  /^(an? |the )?([\w'-]+ ){0,3}(map|site ?plan|master ?plan|plat)\b|^(an? |the )?(information(al)?|trail|park|wayfinding|directory) (sign|board|kiosk)\b.*\bmap\b/i;
/**
 * A drawing of a place, however like a photograph. The tagger is told that an
 * architect's rendering is no photograph, and still gave "Architectural
 * rendering of a modern townhome community courtyard" 0.95: it played in Echo
 * Park's film as the community itself (phase1588). A drawing whose file is
 * named as one never gets this far (`picture-file.ts`).
 */
const DRAWING =
  /\brenderings?\b|^(an? |the )?([\w'-]+ ){0,5}(drawing|illustration|sketch) (of|for|showing|depicting)\b/i;
/**
 * A place seen from a car seat: Crabapple Middle School's two photos were a
 * dashboard and a traffic cone through the windscreen ("captured from a car"),
 * and both played in Heritage at Roswell's re-make (phase825).
 */
const FROM_A_CAR =
  /\b(from|inside|through) (a|the) (car|vehicle|car window|windshield|windscreen)\b|\bdashboard\b/i;
/**
 * A statue or sculpture of a child. The owner read Beacon at Old Peachtree's
 * "bronze statue of a young boy fishing" as a photo of a child (phase817.1).
 */
const CHILD_FIGURE =
  /\b(statue|sculpture|figure)s? of (an? |two |three )?(young |little |small )?(boy|girl|child|children|kids?|toddlers?)\b/i;
/**
 * A building site: East Forsyth High's campus "under construction" in
 * Hemingway's plan, Stanley Martin's townhomes going up in Beacon at Old
 * Peachtree's (phase817). Not the place a buyer will live beside.
 */
const BUILDING_SITE = /\b(under construction|construction site|being built)\b/i;
/** A parking lot as the subject — Chattahoochee High's painted lot in Hillbrooke's plan. */
const PARKING_START = /^(an? |the )?(empty |large |paved )?parking (lot|area|garage|deck)\b/i;
/**
 * An advertisement in the frame: the movie poster at the Mansell park-and-ride
 * bus stop filled IveyBrooke's transit shot (phase825). Until then the
 * graphic rule kept "a bus shelter with a movie poster" on purpose.
 */
const AD_IN_FRAME = /\b(movie poster|film poster|advertisement|advertising|billboard)s?\b/i;
export const EDITORIAL_DROP_REASON =
  'food, a business interior, a pet, a logo, a flyer, a map, a drawing, an advert, a parking lot, a building site, a view from a car or a figure of a child — nothing for a buyer';

/**
 * What is no picture of a place, whatever it is a picture of: a pet, a logo, a
 * flyer, a map, a drawing, an advert, a parking lot, a building site, a view
 * from a car, a figure of a child. PURE.
 *
 * A community film is held to this and no more (phase1063.19). Until then it
 * was held to `isEditorialReject`, which also drops every photo the tagger
 * files as food or as the inside of a business — my editorial cuts of
 * phase511–521 made into a rule. Owner 2026-12-19, shown Old Town Suwanee's
 * 132 rejected photos, took 40 back — a produce hall, a library's reading
 * room, a bar, a plate of calamari, an arena during a game — and said:
 * 「你拒绝的很多是高质量 很有信息量 很贴近生活 很有色彩 很有沉浸感的 … 店面的室内
 * 也是可以用的 不要只放外面 没有内容」. What a place is like inside, and what
 * one eats there, is what the shot is for; the door from the car park says
 * the least. The rule had already given way twice — an agent's own uploads
 * (2026-11-29) and the page's tiles (phase727) — each time as an exception.
 */
export const NO_PICTURE_DROP_REASON =
  'a pet, a logo, a flyer, a map, a drawing, an advert, a parking lot, a building site, a view from a car or a figure of a child — no picture of the place';
export function isNoPicture(tags: { description?: string }) {
  return (
    // A dog by its word in the description, only for a photo the tagger has not
    // judged as a picture (`picture-rule.ts`): it now tells a dog wading in a
    // creek, which the owner kept, from a dog filling the frame — and the word
    // also caught the Olde Blind Dog Irish Pub's patio (phase1066).
    (!judgedAsPicture(tags) && isPet(tags.description ?? '')) ||
    GRAPHIC_START.test((tags.description ?? '').trim()) ||
    BRAND_LOGO_START.test((tags.description ?? '').trim()) ||
    PLAN_START.test((tags.description ?? '').trim()) ||
    DRAWING.test((tags.description ?? '').trim()) ||
    FROM_A_CAR.test(tags.description ?? '') ||
    CHILD_FIGURE.test(tags.description ?? '') ||
    BUILDING_SITE.test(tags.description ?? '') ||
    PARKING_START.test((tags.description ?? '').trim()) ||
    AD_IN_FRAME.test(tags.description ?? '')
  );
}

/**
 * The same, and food and the inside of a business too — for a photo the tagger
 * has not yet judged as a picture (`picture-rule.ts`). The rule for a city's
 * film, the page's tiles and the Photos wall. PURE.
 */
export function isEditorialReject(tags: { primary_category?: string; description?: string }) {
  // A photo judged as a picture is not refused for its kind anywhere
  // (phase1066, owner 2026-12-19: the same rule for cities, tiles and the wall).
  if (judgedAsPicture(tags)) return isNoPicture(tags);
  return EDITORIAL_CATEGORIES.has(String(tags.primary_category)) || isNoPicture(tags);
}

/**
 * People up close (phase825). Batch 3 lost a dozen shots by hand to them — a
 * crowd under fireworks, a packed amphitheatre plaza, a marching band, walkers
 * filling a boardwalk, children on playgrounds — and every one was already
 * tagged by the Curator: `people_prominence` midground or foreground, or
 * people at a playground, where the people are children. A distant figure on a
 * street stays. Judged on the Curator's tags, which exist only once a photo has
 * been in a plan, so `runPlan` re-plans without these until none is left.
 * PURE.
 */
/**
 * No longer a community film's rule (phase1063.19): the owner took back a
 * band on its stage, a marching band, an arena mid-game and children in a
 * splash pad — 「有很多小孩 或者背面 或者看不太清楚 以整体为背景的完全可以用」. A
 * city's film still reads `showsPeople`; a community's plan uses this reason
 * only for a photo a board sent back.
 */
export const PEOPLE_DROP_REASON = 'people up close — a crowd, an event, or children at play';
const PLAY_WORDS = /\b(playground|play area|play structure|splash pad|swings?|slides?)\b/i;
/**
 * A crowd the Curator files as background because each person is small: the
 * Ameris Bank Amphitheatre "during an evening event", its lawn full, in
 * Harlow's and IveyBrooke's plans (phase825).
 */
export const CROWD_WORDS =
  /\b(crowds?|crowded|audience|spectators|concert|festival|parade|marching band|game in progress|during an? (evening |night )?(event|concert|show|game|performance))\b/i;
export function showsPeople(
  curator: unknown,
  tags: { description?: string; tags?: string[] },
): boolean {
  const c = (curator ?? {}) as { has_visible_people?: unknown; people_prominence?: unknown };
  if (c.people_prominence === 'midground' || c.people_prominence === 'foreground') return true;
  if (CROWD_WORDS.test(tags.description ?? '')) return true;
  return (
    c.has_visible_people === true &&
    (PLAY_WORDS.test(tags.description ?? '') || (tags.tags ?? []).some((t) => PLAY_WORDS.test(t)))
  );
}

/**
 * In the community's own act, a shopfront or a site map is not the community.
 * Vickery's "community site" was its shopping centre's merchant directory, and
 * the film opened on an art dealer's door, the centre's plan and two insurance
 * offices, labelled Entrance and Amenities (owner 2026-12-02: 「刚开始几张照片
 * 不是amenities」). The tagger files a clubhouse and a gatehouse as `storefront`
 * too, so a storefront stays only when its description reads as the community's
 * own building. PURE.
 */
const OWN_BUILDING =
  /\b(club ?house|club|amenity|amenities|community|gate|gated|gatehouse|monument|pavilion|lodge|pool|cabana|townho\w+|homes|residential|hoa)\b/i;
export const NOT_OWN_PLACE_DROP_REASON =
  "a business's shopfront or a site map — not the community's own place";
export const BORROWED_NAME_DROP_REASON =
  "a station or a business that borrows the community's name — not its own place";

/**
 * A shop or a shopping district described as one, whatever the tagger filed it
 * under: "Storefront of Crate & Barrel in an outdoor mixed-use retail and
 * residential …" and "Public plaza area within a mixed-use development" played
 * as IveyBrooke's own (phase825) — the first reads as residential too.
 */
// …and a shop's goods: "Row of zero-turn lawn mowers displayed for sale
// outside a retail store at night" was Hamilton Mill's Green Space on Google
// (owner on the batch-1 board, phase1031: 「不要第7」).
const RETAIL_OWN =
  /^(an? |the )?(exterior |front )?(storefronts?|shopfronts?)\b|\bmixed-use (development|retail|center|centre|district)\b|\b(displayed |offered )?for sale (outside|in front of|at) (a|an|the) [\w ]{0,20}(store|shop|dealer\w*)\b|\b(outside|in front of) (a|an|the) (retail |hardware |home improvement )?(store|shop|dealership)\b/i;
export function isNotOwnPlace(tags: { primary_category?: string; description?: string }) {
  const description = (tags.description ?? '').trim();
  return (
    (tags.primary_category === 'storefront' && !OWN_BUILDING.test(description)) ||
    PLAN_START.test(description) ||
    RETAIL_OWN.test(description)
  );
}

/**
 * A listing's own frame, not the community's (phase840). The FMLS galleries
 * are the community's footage (phase799–805), but
 * a listing agent files plenty under "Community" that is the house for sale:
 * its backyard pool, the view from its porch, an aerial with its lot outlined
 * or a pin on it, its street by name — or a place in town. Until now a person
 * read every gallery on a contact sheet and rejected these by hand (281 of
 * 651 photos across 29 communities on 2026-12-08/09); the owner: 「fmls这个
 * 人工部分一定要自动化！！」. Each pattern below is one of those rejections in
 * the tagger's own words; against that hand-labelled set they catch 128 of the
 * 281 (the rest are repeats and house aerials, which the plan's caps and
 * `sameScene` already thin) and none of the 370 kept. PURE.
 */
const OWN_AMENITY =
  /\b(community|amenit(y|ies)|clubhouse|club house|neighbou?rhood (pool|park)|hoa|swim (and|&) tennis|recreation (area|center|centre))\b/i;
const LISTING_POOL =
  /\b(backyard|back yard|residential (swimming )?pool|private (boat )?docks?|private (swimming )?pool|private (backyard|yard)|residential (backyard|patio|pool|deck)|(home|house|residence)'s (pool|backyard|patio|deck)|pool behind (a|the) (home|house)|attached to (a|the) (home|house))\b/i;
const LISTING_MARKER =
  /\b(inset|marker|map pin|location pin|marked with|specific (home|house|property|lot)|one (home|house|property) highlighted|outlined?|highlight(s|ed|ing)? (a|the|one) [^.]{0,20}\b(property|home|lot|house|parcel)|property (line|boundary|outline)|lot (line|boundary|outline)|(yellow|red|white) (line|lines|box|outline|border|marking))\b/i;
/** A window is always a home's: never a community's amenity. */
const WINDOW_VIEW = /\b(from|through) (a|the|an) [^.]{0,25}\bwindows?\b/i;
/** A deck, porch or balcony is a home's unless the community's amenity is named. */
const DECK_VIEW =
  /\b(view|seen|looking out|overlooking)\b[^.]{0,80}\b(from|through) (a|the|an) [^.]{0,25}\b(porch|deck|balcony|patio)\b/i;
const NAMED_STREET =
  /\b(on|along) [A-Z][a-z]+( [A-Z][a-z]+)? (Ct|Court|Dr|Drive|Ln|Lane|Way|Rd|Road|Cir|Circle|Pl|Place|Trce|Trace)\b|\bstreet (label|name|sign)\b/;
const IN_TOWN =
  /\b(courthouse|city hall|restaurant|cantina|boutique|commercial plaza|shopping (center|centre|plaza)|city cent(er|re)|visitor cent(er|re)|office (park|building|block)|sales (center|centre|office)|elementary school|middle school|high school|church|retail shops|retail stores|commercial complex|lifestyle cent(er|re))\b/i;
/**
 * A "Pool" photo from a listing that has a pool of its own (FMLS
 * `PoolPrivateYN`, recorded by the `listings` step): that pool, not the
 * community's. 31 of 34 such photos were rejected by hand. PURE.
 */
export function isPrivatePoolPhoto(attribution: unknown): boolean {
  const fmls = (attribution as { fmls?: { pool_private?: unknown; image_of?: unknown } } | null)
    ?.fmls;
  return fmls?.pool_private === true && /\bpool\b/i.test(String(fmls.image_of ?? ''));
}
export const LISTING_FRAME_DROP_REASON =
  "a listing's own pool, view, marker or street, or a place in town — not the community";
export function isListingFrame(description: string | undefined): boolean {
  const s = description ?? '';
  const own = OWN_AMENITY.test(s);
  return (
    LISTING_POOL.test(s) ||
    (/\bpool\b/i.test(s) && /\b(house|home|residence|mansion)\b/i.test(s) && !own) ||
    LISTING_MARKER.test(s) ||
    WINDOW_VIEW.test(s) ||
    (DECK_VIEW.test(s) && !own) ||
    NAMED_STREET.test(s) ||
    (IN_TOWN.test(s) && !own)
  );
}

/**
 * Two photos of one place that show the same thing — the entrance monument
 * shot by two listing agents, a taqueria's front from two Google contributors
 * — read as the film repeating itself (owner 2026-12-03, Suwanee Green:
 * 「跟第一个重复了」, 「重复了」). Neither the bytes nor the file name match, so
 * `oneCopyPerPicture` cannot see it; the tagger's description can.
 *
 * The SUBJECT is the description's head — what it names before "with",
 * "featuring", a comma… — less the words that say how it was shot. Two heads
 * sharing at least half the words of EACH are one subject — of the shorter
 * alone, a football field from the air and a game on it were one. The place's
 * own name is not a subject: every photo of Lambert High names Lambert High,
 * and its front and its cafeteria are not one thing. PURE.
 */
const HEAD_END =
  /\s(?:with|featuring|showing|surrounded|along|under|during|at|in|against|beside|next to|near|where|that|which)\b|[,.;:(]/i;
const SHOT_WORDS = new Set([
  'a',
  'an',
  'the',
  'of',
  'and',
  'in',
  'on',
  'at',
  'to',
  'for',
  'from',
  'by',
  'view',
  'aerial',
  'close',
  'up',
  'closeup',
  'wide',
  'angle',
  'shot',
  'photo',
  'image',
  'exterior',
  'facade',
  'front',
  'storefront',
  'side',
  'top',
  'down',
  'overhead',
  'drone',
  'daytime',
  'sunny',
  'scenic',
  'large',
  'small',
  'modern',
  'beautiful',
  'well',
  'maintained',
  'landscaped',
  'its',
  'this',
  'looking',
]);
const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .split(/[^a-z0-9-]+/)
    .filter((w) => w.length > 1);
export function subjectWords(description: string | undefined, placeName = ''): Set<string> {
  const head = (description ?? '').trim().split(HEAD_END)[0] ?? '';
  const name = new Set(wordsOf(placeName));
  return new Set(wordsOf(head).filter((w) => !SHOT_WORDS.has(w) && !name.has(w)));
}
export function sameSubject(a: string | undefined, b: string | undefined, placeName = ''): boolean {
  const x = subjectWords(a, placeName);
  const y = subjectWords(b, placeName);
  if (x.size === 0 || y.size === 0) return false;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared += 1;
  return shared >= 2 && shared / Math.max(x.size, y.size) >= 0.5;
}
/**
 * The same scene described twice, judged on the WHOLE description (phase825).
 * For the community act across its amenity groups, where one place reaches the
 * plan from two sources described from different ends: "A community amenity
 * area featuring a paved patio with a dark wood pergola, a stone fire pit …"
 * and "A pergola over a paved patio area with a fire pit …" — one pergola in
 * IveyBrooke's plan twice, which `sameSubject`'s head words cannot see; and
 * its lawn, from Google and from its own site, as two shots in a row. PURE.
 */
const SCENE_STOP = new Set([
  'the',
  'with',
  'and',
  'of',
  'in',
  'on',
  'over',
  'at',
  'by',
  'featuring',
  'for',
  'to',
  'into',
  'from',
  'showing',
  'background',
  'foreground',
]);
/** "buildings" and "building" are one word here. */
const singular = (w: string) =>
  w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;
export function sameScene(a: string | undefined, b: string | undefined, placeName = ''): boolean {
  const name = new Set(wordsOf(placeName));
  const words = (t: string | undefined) =>
    new Set(
      wordsOf(t ?? '')
        .filter((w) => !SHOT_WORDS.has(w) && !SCENE_STOP.has(w) && !name.has(w))
        .map(singular),
    );
  const x = words(a);
  const y = words(b);
  if (x.size === 0 || y.size === 0) return false;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared += 1;
  return shared >= 4 && shared / Math.min(x.size, y.size) >= 0.5;
}
export const SAME_SUBJECT_DROP_REASON =
  'shows the same thing as a photo already kept for this place';

/**
 * In the community's own act, a photo the tagger describes as some OTHER named
 * place — "Signage for Martin Farm Park along the Suwanee Creek Greenway" in
 * Suwanee Green's, Cumming City Center's amphitheatre in Palisades' — is the
 * town, not the community. Listing agents label those `Community` (owner
 * 2026-12-03: 「park不应该在community amenities」). A name counts as another
 * place when it ends in a kind of place and shares no word with the
 * community's own name — and a description that names the community itself
 * ("Sterling on the Lake Sales Center", "the Universal Tennis Academy at James
 * Creek") is about the community. PURE.
 */
const NAMED_PLACE =
  /\b((?:[A-Z][\w'’.&-]*\s+){1,4}(?:Park|Greenway|Trail|Lake|Marina|Center|Centre|Plaza|Library|School|Elementary|Academy|Church|Brewing|Brewery|Grill|Market|Mall|Square|Hospital|Stadium|Field|Fields|Preserve|Reservoir|Beach))\b/g;
const NAME_FILLER = new Set(['the', 'at', 'of', 'park', 'lake', 'village', 'center', 'square']);
export function namesOtherPlace(description: string | undefined, communityName: string): boolean {
  if (!communityName) return false;
  if ((description ?? '').toLowerCase().includes(communityName.toLowerCase())) return false;
  const own = new Set(
    communityName
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 1 && !NAME_FILLER.has(w)),
  );
  for (const m of (description ?? '').matchAll(NAMED_PLACE)) {
    const words = (m[1] ?? '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
    if (!words.some((w) => own.has(w))) return true;
  }
  return false;
}
/**
 * Around the community, a sign is not the place it stands at (phase1030).
 * Owner on Chateau Elan's board: 「不要第九的标牌」 — Duncan Creek Park played
 * as "The entrance sign for Duncan Creek Park located on Braselton Highway",
 * its rental phone number filling the frame. The sign must be the SUBJECT
 * (named first, at most five words in), so "a pavilion with the park's sign"
 * stays. The community's OWN entrance monument is its way in and is kept:
 * this is judged only on places around it. The city film has the same rule
 * (`describesNoPlace`, phase1022). PURE.
 */
const SIGN_START = /^\W*(an? |the )?([\w'’-]+ ){0,5}(signs?|signage|marker|scoreboard)\b/i;
export function isSignOfPlace(description: string | undefined): boolean {
  return SIGN_START.test((description ?? '').trim());
}
export const SIGN_DROP_REASON = 'a sign — not the place it stands at';

/**
 * Around the community, a close-up of a thing is not the place either, and nor
 * is a place seen through a net or a fence (phase1031, owner on the batch-1
 * board: Eagle Watch 「不要11 15」 — "A close-up of a tabletop covered in a
 * collage of vintage cassette album art" for The Blue Ghost Arcade, and
 * "Panoramic view of a baseball field at Etowah High School seen through
 * protective netting"). PURE.
 */
const CLOSE_UP_START = /^\W*(an? |the )?(extreme )?(close-?up|detail(ed)? (shot|view)|macro)\b/i;
const THROUGH_A_NET =
  /\b(seen |viewed |shot |taken )?through (the |a |an )?([\w-]+ ){0,2}(netting|nets?|fence|fencing|chain-link|chainlink)\b/i;
export const CLOSE_UP_DROP_REASON = 'a close-up of a thing — not the place';
export const THROUGH_A_NET_DROP_REASON = 'seen through a net or a fence — the place half hidden';

/**
 * A school's photo that names another school (phase1052). The 2026-12-14
 * board triage found twelve: Wikimedia's photo of Cambridge High played as
 * Milton High, River Ridge's as Woodstock High (four boards), Lassiter's as
 * Marietta High, Milton High's as Northwestern Middle, and the Goddard-Roswell
 * stadium in New Mexico as Roswell High (three boards). The tagger read the
 * name off the building each time. A school is named when "High / Middle /
 * Elementary School" follows a capitalised name. It is this place when the
 * level is the same and one name holds the other ("Florine Dial Johnston
 * Elementary" is Johnston Elementary); a hyphenated name is one word, so
 * Goddard-Roswell is not Roswell. The photo is another school's when it names
 * one and none of those it names is this place. Initials are left out
 * ("M.A. Teasley"). PURE.
 */
const SCHOOL_NAMED = /((?:[A-Z][\w'’.-]*\s+){1,4})([Hh]igh|[Mm]iddle|[Ee]lementary)\s+[Ss]chool\b/g;
const schoolNameWords = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^a-z0-9-]+/)
    .filter((w) => w.length > 1 && !['the', 'of', 'at', 'and'].includes(w));
/** "Dawson County Junior High" is the county's middle school. */
const schoolOf = (name: string, level: string) => {
  const words = schoolNameWords(name);
  const junior = level.toLowerCase() === 'high' && words.at(-1) === 'junior';
  return {
    words: junior ? words.slice(0, -1) : words,
    level: junior ? 'middle' : level.toLowerCase(),
  };
};
export function namesAnotherSchool(description: string | undefined, placeName: string): boolean {
  const ownMatch = placeName.match(/^(.*?)\b(high|middle|elementary) school\b/i);
  if (!ownMatch) return false;
  const own = schoolOf(ownMatch[1] ?? '', ownMatch[2] ?? '');
  // "Mc Connell" and "McConnell" are one name.
  const holds = (a: string[], b: string[]) =>
    a.every((w) => b.includes(w)) || a.join('') === b.join('');
  let named = false;
  for (const m of (description ?? '').matchAll(SCHOOL_NAMED)) {
    const named_ = schoolOf(m[1] ?? '', m[2] ?? '');
    const words = named_.words;
    if (words.length === 0) continue;
    const same = named_.level === own.level && (holds(words, own.words) || holds(own.words, words));
    if (same) return false;
    named = true;
  }
  return named;
}
export const OTHER_SCHOOL_DROP_REASON = 'names another school — not the one its label says';

/**
 * A dog park's photo of a playground (phase1052): Pitner Road Dog Park's and
 * Newtown Dream Dog Park's Google photos are the park's playground, and three
 * boards played one under "Dog Park" while the narration spoke of dogs. PURE.
 */
const PLAY_ONLY = /\b(playground|play structure|play area|swings?|spring-riders?)\b/i;
export function playgroundAsDogPark(description: string | undefined, placeName: string): boolean {
  const d = description ?? '';
  return /\bdog park\b/i.test(placeName) && PLAY_ONLY.test(d) && !/\bdogs?\b/i.test(d);
}
export const NOT_THE_DOG_PARK_DROP_REASON = 'a playground — not the dog park its label says';

/** Why a photo of a place AROUND the community does not show it, or null. PURE. */
/**
 * A place that is one business — a restaurant, a café, a shop, a gym. Not a
 * centre, a district or a park, whose photos rightly show the businesses in
 * them (Arden on Lanier's Tin Cup Grill, Avalon's Regal).
 */
const ONE_BUSINESS =
  /(restaurant|cafe|coffee_shop|bakery|^bar$|bar_and_grill|^pub$|brewery|winery|ice_cream_shop|dessert_shop|sandwich_shop|pizza|meal_takeaway|^store$|_store$|gym|fitness_center|yoga_studio|^spa$|beauty_salon|deli|tea_house|juice_shop|donut_shop|bagel_shop|confectionery|steak_house|bistro|diner)/;
const BUSINESS_SUBJECT =
  /^(?:an? |the )?(?:[\w-]+ ){0,3}?(?:storefront|exterior|facade|façade|front|entrance|signage|interior)s?(?: (?:view|facade|exterior|entrance|area))? of ((?:[A-Z0-9][\w'’&.-]*\s?){1,5})/;
const NAME_WORD_FILLER = new Set(
  'the a an of at and inc llc co restaurant cafe café coffee bar grill kitchen store shop market center centre house company studio fitness gym'.split(
    ' ',
  ),
);
const nameWords = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !NAME_WORD_FILLER.has(w));
export const ANOTHER_BUSINESS_DROP_REASON =
  "another business's front or inside, under this place's name";
export const CHAIN_SHOWN_DROP_REASON = 'a chain store shown — a chain is said, not shown';

/**
 * A one-business place's photo whose subject is ANOTHER business by name
 * (phase1066). PURE.
 *
 * Google files a neighbour's front under a place now and then: Briarmoor
 * Manor's board played "Storefront of Shibam Coffee, a cafe" as Raduni Indian
 * Bangladeshi Cuisine. Only the front or the inside, named without an article
 * — a proper name — and sharing no word with the place's own name.
 */
export function showsAnotherBusiness(
  description: string | undefined,
  placeName: string,
  placeType: string | null | undefined,
): boolean {
  if (!ONE_BUSINESS.test(placeType ?? '')) return false;
  const d = (description ?? '').trim();
  const m = BUSINESS_SUBJECT.exec(d.charAt(0).toLowerCase() + d.slice(1));
  const named = nameWords((m?.[1] ?? '').trim());
  if (named.length === 0) return false;
  const own = nameWords(placeName);
  if (named.some((w) => own.some((o) => o.startsWith(w) || w.startsWith(o)))) return false;
  // The place named anywhere in it — "Paden Station strip mall featuring Al
  // Huda Groceries" is Al Huda's — or its name's first word ("Morty's Bar{n}"
  // under "Bar{n} booze {n} bites").
  const lower = d.toLowerCase();
  const first = placeName.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  return !own.some((o) => lower.includes(o)) && !(first.length > 2 && lower.includes(first));
}

/** A café's inside filed under the park across from it (Harmony Park, phase1139). PURE. */
function roomInAPark(description: string, placeName: string): boolean {
  return (
    /\bpark$/i.test(placeName.trim()) &&
    /^(an? |the )?(\w+,? ){0,3}(interior|inside)\b.{0,60}\b(coffee|caf[eé]|restaurant|shop|store|bar)\b/i.test(
      description,
    )
  );
}
export const ROOM_IN_A_PARK_DROP_REASON = "a shop's inside under a park's name";

export function aroundNotThePlace(description: string | undefined, placeName = ''): string | null {
  const d = (description ?? '').trim();
  if (isSignOfPlace(d)) return SIGN_DROP_REASON;
  if (CLOSE_UP_START.test(d)) return CLOSE_UP_DROP_REASON;
  if (THROUGH_A_NET.test(d)) return THROUGH_A_NET_DROP_REASON;
  if (namesAnotherSchool(d, placeName)) return OTHER_SCHOOL_DROP_REASON;
  if (playgroundAsDogPark(d, placeName)) return NOT_THE_DOG_PARK_DROP_REASON;
  if (roomInAPark(d, placeName)) return ROOM_IN_A_PARK_DROP_REASON;
  return null;
}

/**
 * Words the enhance job found but could not take out (phase1031): Cherokee
 * Bluff High's aerial carries a graphic over 23% of the frame, `untext.py`
 * skips anything that large, and the photo stayed in Village at Deaton
 * Creek's plan after the owner's 「12 去文字」. A photo still carrying its
 * words is not shown. PURE.
 */
export function wordsLeftOn(meta: unknown): boolean {
  const removed = (meta as { text_removed?: { skipped?: unknown } } | null)?.text_removed;
  return typeof removed?.skipped === 'string' && removed.skipped.length > 0;
}
export const WORDS_LEFT_DROP_REASON = 'words on the photo too large to take out';

/**
 * A map pin the enhance job could not paint out: `unpin.py` looks at what is
 * left and the job writes `pins_left` (phase1576). PURE.
 */
export function pinsLeftOn(meta: unknown): boolean {
  const left = (meta as { pins_left?: unknown } | null)?.pins_left;
  return typeof left === 'number' && left > 0;
}
export const PINS_LEFT_DROP_REASON = 'a map pin on the photo would not come out';
/** Found by `hasStampMark` (`lib/poi/stamp-mark.ts`) in `runPlan`, phase1052. */
export const STAMP_DROP_REASON = "a stock photo's mark stamped in the corner";

export const OUTSHONE_DROP_REASON =
  'upright, a room or after dark, and its place has three pictures that are none of these';
export const OTHER_PLACE_DROP_REASON = "names another place — the town's, not the community's own";

export function initialVerdict(
  p: {
    ai_tags?: Record<string, unknown> | null;
    width_px?: number | null;
    height_px?: number | null;
    enhanced_status?: string | null;
    enhanced_meta?: { width?: number; height?: number } | null;
    storage_path?: string | null;
    source?: string | null;
    attribution?: unknown;
  },
  /**
   * `life`: a community film's rule — food and interiors are pictures like any other (`isNoPicture`).
   * `place`: what the photo is filed under, so a sight that is a house is not taken for a home.
   */
  opts: { life?: boolean; place?: PhotoPlace | null } = {},
): { ok: true } | { ok: false; reason: string } {
  const tags = (p.ai_tags ?? {}) as {
    description?: string;
    tags?: string[];
    usable?: boolean;
    residential_scope?: string;
    primary_category?: string;
  };
  if (
    isReligiousPhoto({
      description: tags.description,
      tags: tags.tags,
      title: photoTitle(p.attribution),
    })
  ) {
    return { ok: false, reason: RELIGIOUS_PHOTO_DROP_REASON };
  }
  // An agent's own Spotlight photo is used unless something is seriously
  // wrong with it (owner 2026-11-29: 「用户自上传的除非严重有问题都用 然后我们
  // 后台帮他补完整个视频」) — the tagger refused two pool photos for children
  // in the frame and the editorial pass a clubhouse interior, and he wanted all
  // three. The serious problems stay: religious content above, a missing file
  // below. Our own taste — interiors, listing-style shots, the tagger's
  // "unusable" — is not applied to what the agent chose to show.
  const agentOwn = p.source === 'agent_upload';
  if (tags.usable === false && !agentOwn) return { ok: false, reason: 'tagger-unusable' };
  // Defaults to 'none' when the tagger did not say, so photos tagged before
  // `residential_scope` existed keep whatever verdict they already had.
  if (
    !agentOwn &&
    LISTING_SCOPES.has(String(tags.residential_scope ?? 'none')) &&
    !isHouseThatIsTheSight(tags.description, opts.place)
  ) {
    return { ok: false, reason: LISTING_PHOTO_DROP_REASON };
  }
  if (!agentOwn && opts.life && isNoPicture(tags)) {
    return { ok: false, reason: NO_PICTURE_DROP_REASON };
  }
  if (!agentOwn && !opts.life && isEditorialReject(tags)) {
    return { ok: false, reason: EDITORIAL_DROP_REASON };
  }
  const enhanced = p.enhanced_status === 'approved' ? p.enhanced_meta : null;
  const w = enhanced?.width ?? p.width_px ?? 0;
  const h = enhanced?.height ?? p.height_px ?? 0;
  if (!p.storage_path || w <= 0 || h <= 0) {
    return { ok: false, reason: 'no stored file or no pixel dimensions' };
  }
  // Resolution is NOT a rejection. Owner 2026-08-20: "we should decide based on
  // content first, quality can be improved with rendering" — and he is right,
  // because the rendering that fixes it is ours: Real-ESRGAN doubles the edges
  // and a reframe re-renders the frame at 768x1376, which together clear this
  // gate from well below it. Lambert High's 512px facade is the proof; it was
  // dropped as too small and is now three clips in the film.
  //
  // Rejecting on a fixable property also created a loop: reframing was only
  // queued for photos in the cut, and a photo could not enter the cut while it
  // was too small. `runPlan` breaks it by queueing a rescue for exactly these.
  return { ok: true };
}

/**
 * An agent's video whose frames read the community's own name — the sign by
 * the gate — found at ingest (phase655). It opens the film. PURE.
 */
export function namesCommunity(p: {
  source?: string | null;
  footage?: { name_at_s?: number } | null;
}): boolean {
  return p.source === 'agent_upload' && typeof p.footage?.name_at_s === 'number';
}

/**
 * A film never opens on houses (owner 2026-08-23: "starting with some houses,
 * which i already mentioned to avoid"). The community act plays first, so when
 * it holds no real amenity — only the one group-of-homes shot a new townhome
 * community has — that act moves to the end and the film opens on its
 * surroundings (owner 2026-11-21, on Towne Village). PURE.
 */
export function homesLast<T extends { photo_id: string; sort_order?: number }>(
  shots: T[],
  amenityOfPhoto: (photoId: string) => Amenity | undefined,
): T[] {
  const act = shots.filter((s) => amenityOfPhoto(s.photo_id) !== undefined);
  const named = act.some((s) => {
    const a = amenityOfPhoto(s.photo_id);
    return a !== 'streetscape' && a !== 'other' && a !== 'nearby';
  });
  if (act.length === 0 || named || act.length === shots.length) return shots;
  const rest = shots.filter((s) => amenityOfPhoto(s.photo_id) === undefined);
  return [...rest, ...act].map((s, i) =>
    s.sort_order === undefined ? s : { ...s, sort_order: i },
  );
}

/** What of the live film's opening clip a re-cut keeps: how it was cut and what it is called. */
const OPENER_CUT_FIELDS = [
  'poi_name',
  'label',
  'label_distance',
  'chip_label',
  'engine',
  'move',
  'duration_s',
  'prompt',
  'ai_generated',
  'camera_fixed',
  'letterbox',
  'overflow',
] as const;

/** The live film's opening clip, as its assembly holds it. */
export type LiveOpener = { photo_id: string } & Record<string, unknown>;

/**
 * A re-cut opens as the film it replaces opened (phase708). PURE.
 *
 * Owner 2026-12-05, on Windward re-planned to open on a fence and a sign where
 * the live film opens on the clubhouse from the air: 「开场镜头明显之前的好 怎么
 * 才能不变？」. The opening is the shot he has already looked at and let stand;
 * a re-plan made for another reason has no business changing it — not the
 * photo, and not its cut either (the first fix kept the photo and the plan
 * renamed it "Golf Course" and gave it another camera move). Only that photo
 * leaving the cut — rejected, deleted — changes the opening.
 */
export function openerFirst<T extends { photo_id: string; sort_order?: number }>(
  shots: T[],
  live: LiveOpener | undefined,
): T[] {
  const at = live ? shots.findIndex((s) => s.photo_id === live.photo_id) : -1;
  if (!live || at < 0) return shots;
  const asCut = Object.fromEntries(
    OPENER_CUT_FIELDS.filter((f) => live[f] !== undefined && live[f] !== null).map((f) => [
      f,
      live[f],
    ]),
  );
  const opener = { ...(shots[at] as T), ...asCut };
  return [opener, ...shots.slice(0, at), ...shots.slice(at + 1)].map((s, i) =>
    s.sort_order === undefined ? s : { ...s, sort_order: i },
  );
}

/** Shared: build the final shot list for a set of POIs. Photos step computes
 *  and persists this; assemble consumes it. Clips per POI vary by kind of
 *  place — see CLIPS_BY_BUCKET. */
export const COPY_DROP_REASON = 'another copy of a picture already in the plan';

/** A reviewer's reason that is about the name a picture was filed under. */
const NOT_THIS_PLACE = 'board: Not this place';

/**
 * One row per PICTURE. PURE.
 *
 * The table holds the same picture several times — a builder's site at five
 * WordPress sizes, the same file on two POIs — and each row competed for a slot
 * on its own, so Twin Lakes played its sales house three times and Millwater
 * opened on three pictures shown twice each (phase525/527). Cleaning the rows
 * can't keep up with every new ingest (owner 2026-12-02: 「删除不能从根本上杜绝」),
 * so the plan keeps one copy of each, whatever the table holds.
 *
 * Same bytes (`content_hash`), or the same picture by its fingerprint (`dhash`
 * within `SAME_PICTURE_BITS`, phase860 — owner 2026-12-09: 「去重的技术也要apply
 * 到community」: re-encoded, resized or from another source, which none of
 * the other checks see), or a site photo whose file name minus its size
 * markers and whose shape match (`sameImage`), or a Places photo fetched twice
 * (`refetched`). The copy that speaks for the
 * picture is the owner's approval if there is one, else the largest — and its
 * verdict is the picture's: a rejected largest copy keeps its approved
 * thumbnails out too (Twin Lakes' sales house).
 *
 * But "Not this place" is a verdict on the name a picture was filed under, so
 * it holds for that name's copies and for no other's (phase1580): Milton
 * High's portico, refused under Northwestern Middle's name, was kept out of 17
 * communities' plans under its own. `sameName` says which places are one name:
 * a community's own listings are, so a river that is not Rowan Walk under one
 * of them is not under the next.
 */
export function oneCopyPerPicture<
  T extends {
    id: string;
    status: string | null;
    rejection_reason?: string | null;
    reviewed_by: string | null;
    content_hash: string | null;
    attribution: unknown;
    width_px: number | null;
    height_px: number | null;
    poi_id?: string;
    source?: string | null;
    bytes?: number | null;
    dhash?: string | null;
  },
>(
  rows: readonly T[],
  sameName: (a: T, b: T) => boolean = (a, b) => a.poi_id === b.poi_id,
): { kept: T[]; copies: T[] } {
  // A Places photo fetched again months later comes back re-encoded: other
  // bytes, so another hash, and a new photo name — Halcyon's patio played
  // twice running in the owner's Nottingham Gate Spotlight (phase559). The
  // same place, contributor and pixel size with a file within 0.3% is that
  // photo again: of 1,910 such pairs in the table, 103 sit inside 0.3% where
  // chance would put about 15.
  const refetchKey = (r: T) => {
    const author = (r.attribution as { authorAttributions?: Array<{ uri?: unknown }> } | null)
      ?.authorAttributions?.[0]?.uri;
    return r.source === 'google_places' && r.poi_id && r.bytes && typeof author === 'string'
      ? `${r.poi_id}|${r.width_px}x${r.height_px}|${author}`
      : null;
  };
  const fetched = new Map<string, number[]>();
  const refetched = (key: string, bytes: number) =>
    (fetched.get(key) ?? []).some((b) => Math.abs(b - bytes) / Math.max(b, bytes) <= 0.003);
  const area = (r: T) => (r.width_px ?? 0) * (r.height_px ?? 0);
  const ownerPick = (r: T) => (r.reviewed_by && r.status === 'approved' ? 1 : 0);
  const misfiled = rows.filter(
    (r) => r.status === 'rejected' && r.rejection_reason?.startsWith(NOT_THIS_PLACE),
  );
  const preferred = rows
    .filter((r) => !misfiled.includes(r))
    .sort((a, b) => ownerPick(b) - ownerPick(a) || area(b) - area(a));
  const siteImage = (r: T) => {
    const url = (r.attribution as { source_image?: unknown } | null)?.source_image;
    return typeof url === 'string' && r.width_px && r.height_px
      ? { url, width: r.width_px, height: r.height_px }
      : null;
  };
  /** A copy, of whatever size, of a picture refused under this very name. */
  const copyOfMisfiled = (r: T) =>
    misfiled.some((m) => {
      if (!sameName(m, r)) return false;
      if (m.content_hash && m.content_hash === r.content_hash) return true;
      if (m.dhash && r.dhash && fingerprintDistance(m.dhash, r.dhash) <= SAME_PICTURE_BITS)
        return true;
      const [a, b] = [siteImage(m), siteImage(r)];
      return !!a && !!b && sameImage(a, b);
    });
  const hashes = new Set<string>();
  const prints: string[] = [];
  const byKey = new Map<string, Array<{ url: string; width: number; height: number }>>();
  const copyIds = new Set<string>();
  for (const r of preferred) {
    if (copyOfMisfiled(r) || (r.content_hash && hashes.has(r.content_hash))) {
      copyIds.add(r.id);
      continue;
    }
    const print = r.dhash;
    if (print && prints.some((p) => fingerprintDistance(p, print) <= SAME_PICTURE_BITS)) {
      copyIds.add(r.id);
      continue;
    }
    const img = siteImage(r);
    const key = img ? variantKey(img.url) : null;
    if (img && key && (byKey.get(key) ?? []).some((k) => sameImage(k, img))) {
      copyIds.add(r.id);
      continue;
    }
    const again = refetchKey(r);
    if (again && refetched(again, r.bytes as number)) {
      copyIds.add(r.id);
      continue;
    }
    if (again) fetched.set(again, [...(fetched.get(again) ?? []), r.bytes as number]);
    if (r.content_hash) hashes.add(r.content_hash);
    if (print) prints.push(print);
    if (img && key) byKey.set(key, [...(byKey.get(key) ?? []), img]);
  }
  return {
    kept: rows.filter((r) => !copyIds.has(r.id)),
    copies: rows.filter((r) => copyIds.has(r.id)),
  };
}

export async function computeFinalShots(
  sb: TourDb,
  poiIds: string[],
  buckets?: Map<string, string>,
  /**
   * Whose distances label the clips (phase318). Without it the label took the
   * first `community_pois` row for the POI — any community's distance, and
   * never a city's.
   */
  owner?: { scope: TourScope; id: string },
  /** The story's kinds of place, most wanted first (`story.ts`, phase673). */
  lead: readonly string[] = [],
  /** The live film's opening clip, kept in the cut and first (`openerFirst`). */
  liveOpener?: LiveOpener,
  /** Photos a previous pass found people up close in (`showsPeople`). */
  crowded: ReadonlySet<string> = new Set(),
  /** Photos a previous pass found a stock-photo mark on (`hasStampMark`). */
  stamped: ReadonlySet<string> = new Set(),
  /**
   * The strong pictures of each place, not the best one or two, less the ones
   * its own better ones make needless (`plainest`): a told film is chosen from
   * them (`pick-pictures.ts`).
   */
  roomy = false,
): Promise<{ shots: unknown[]; dropped: unknown[]; plan: unknown }> {
  const { data: photosRaw } = (await sb
    .from('poi_photos')
    .select(
      'id, poi_id, status, rejection_reason, reviewed_by, source, ai_tags, ai_score, storage_path, enhanced_path, enhanced_status, enhanced_meta, created_at, width_px, height_px, curator_tags, curator_version, content_hash, attribution, bytes, footage, dhash',
    )
    .in('poi_id', poiIds)
    .order('created_at', { ascending: false, nullsFirst: false })) as {
    data: Array<{
      id: string;
      poi_id: string;
      status: string | null;
      rejection_reason: string | null;
      reviewed_by: string | null;
      source: string | null;
      ai_tags: Record<string, unknown> | null;
      ai_score: number | null;
      storage_path: string | null;
      enhanced_path: string | null;
      enhanced_status: string | null;
      enhanced_meta: { width?: number; height?: number } | null;
      created_at: string | null;
      width_px: number | null;
      height_px: number | null;
      curator_tags: Record<string, unknown> | null;
      curator_version: number | null;
      content_hash: string | null;
      attribution: unknown;
      bytes: number | null;
      footage: { name_at_s?: number } | null;
      dhash: string | null;
    }> | null;
  };

  // Per POI, keep the BEST photos by quality, not the newest. Quality =
  // usable (tagger verdict) first, then hand-picked over Places, then
  // ai_score, then newest as tiebreak.
  //
  // The allowance per POI is CLIPS_BY_BUCKET and nothing else. A separate cap
  // of two on Places photos used to sit alongside it (owner 2026-08-17:
  // "同一个poi最多2张照片"), from when every bucket was allowed two anyway; once
  // CLIPS_BY_BUCKET started varying by kind of place the two disagreed and the
  // smaller won silently. See the ranking below.
  //
  // Bounded, not unlimited. "都采纳 不受限制" (owner 2026-08-18) was set when
  // clips of one POI were scattered through the film; now that a POI plays as
  // one contiguous block, six pool photos are fifteen unbroken seconds of
  // pool, and the owner called it (2026-08-19: "too many pool pictures … limit
  // the number of same thing to 3").
  /**
   * Tagger categories that show a place as a whole rather than a detail of it.
   * One of these is promoted to lead its POI — see the ranking below.
   */
  const ESTABLISHING_CATEGORIES = new Set([
    'storefront',
    'landscape',
    'aerial',
    'building',
    'exterior',
  ]);
  /** What a place is like inside, and what one eats there. */
  const INSIDE_CATEGORIES = new Set(['interior', 'food']);
  const photos: NonNullable<typeof photosRaw> = [];
  const dropped: Array<{ photo_id: string; poi_id: string; reason: string }> = [];

  // Resolution gate, BEFORE the per-POI cap so a POI with a sharper alternate
  // uses it instead of spending its slot on a soft frame. Owner 2026-08-17, on
  // a 680x497 storefront that needed 4.25x to fill a 1080x1920 frame: the
  // duration rule shortens a soft clip, it cannot rescue one.
  const { upscaleFactor, isTooLowRes } = await import('@/lib/poi/tour-orchestrator/scheduler');

  // The community is a special POI, and that is the whole reason for the split
  // below. One synthetic row holds every photo its website handed over —
  // Bellmoore Park's held 49, covering five amenities — so a cap keyed on
  // `poi_id` gives the pool, the clubhouse and the gate three slots BETWEEN
  // them, and lets whichever sorted first take all three. It did: the cut of
  // 2026-08-23 opened on three streetscapes of houses and showed no amenity at
  // all. Owner: "for website, the rule should be applied on the amenity level,
  // not poi level, the community itself is a special poi."
  //
  // So its photos group by what they SHOW, and the act's allowance is
  // COMMUNITY_ACT_CLIP_BUDGET across all of them rather than one POI's three.
  const GROUP_SEP = '\u0000';
  const amenityOfKey = (key: string): Amenity | null => {
    const i = key.indexOf(GROUP_SEP);
    return i < 0 ? null : (key.slice(i + 1) as Amenity);
  };
  const amenityByPhoto = new Map<string, Amenity>();
  /** photo id → the POI it hangs from, for the amenity photos only. */
  const photoPoi = new Map<string, string>();
  const byPoi = new Map<string, NonNullable<typeof photosRaw>>();
  // The community's own name, for `namesOtherPlace` in its act.
  let ownName = '';
  if (owner?.scope.kind === 'community' && buckets && [...buckets.values()].includes('amenities')) {
    const { data: own } = (await sb
      .from('communities')
      .select('name')
      .eq('id', owner.id)
      .maybeSingle()) as { data: { name: string | null } | null };
    ownName = own?.name ?? '';
  }
  const { data: poiRows } = (await sb
    .from('pois')
    .select('id, display_name, primary_type')
    .in('id', poiIds)) as {
    data: Array<{ id: string; display_name: string | null; primary_type: string | null }> | null;
  };
  const poiName = new Map((poiRows ?? []).map((p) => [p.id, p.display_name ?? '']));
  const poiType = new Map((poiRows ?? []).map((p) => [p.id, p.primary_type]));
  const ownListing = (p: { poi_id: string }) => buckets?.get(p.poi_id) === 'amenities';
  const { kept, copies } = oneCopyPerPicture(
    photosRaw ?? [],
    (a, b) => a.poi_id === b.poi_id || (ownListing(a) && ownListing(b)),
  );
  for (const p of copies) {
    dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason: COPY_DROP_REASON });
  }
  for (const p of kept) {
    // Religious subject matter, checked on the PHOTO — first, because it is a
    // policy gate rather than a quality one. The place-level filter cannot see
    // this: Riverwatch Middle School is a school by every Places signal, and it
    // shipped a garlanded shrine in its gymnasium, tagged "cultural-celebration".
    const tags = (p.ai_tags ?? {}) as {
      description?: string;
      tags?: string[];
      primary_category?: string;
      residential_scope?: string;
    };
    if (
      isReligiousPhoto({
        description: tags.description,
        tags: tags.tags,
        title: photoTitle(p.attribution),
      })
    ) {
      dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason: RELIGIOUS_PHOTO_DROP_REASON });
      continue;
    }
    // The filter only judges 'pending' rows, and photo status is global: a
    // café's latte or a school gym approved into some other community's cut
    // arrives here 'approved' and walked into Grand Cascades' film
    // (phase522). Judged on the photo, every time; only the owner's own
    // approval or an agent's upload overrides.
    if (
      !(p.reviewed_by && p.status === 'approved') &&
      p.source !== 'agent_upload' &&
      (isNoPicture(tags) || isMadeUpPhoto(p.attribution))
    ) {
      dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason: NO_PICTURE_DROP_REASON });
      continue;
    }
    // A chain's store, and another business under this one's name: facts about
    // the photo, so an approval does not keep it (phase1066).
    if (p.source !== 'agent_upload' && showsAChain(tags.description, poiName.get(p.poi_id))) {
      dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason: CHAIN_SHOWN_DROP_REASON });
      continue;
    }
    if (
      p.source !== 'agent_upload' &&
      showsAnotherBusiness(tags.description, poiName.get(p.poi_id) ?? '', poiType.get(p.poi_id))
    ) {
      dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason: ANOTHER_BUSINESS_DROP_REASON });
      continue;
    }
    if (crowded.has(p.id)) {
      dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason: PEOPLE_DROP_REASON });
      continue;
    }
    if (stamped.has(p.id)) {
      dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason: STAMP_DROP_REASON });
      continue;
    }
    if (!(p.reviewed_by && p.status === 'approved') && wordsLeftOn(p.enhanced_meta)) {
      dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason: WORDS_LEFT_DROP_REASON });
      continue;
    }
    if (!(p.reviewed_by && p.status === 'approved') && pinsLeftOn(p.enhanced_meta)) {
      dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason: PINS_LEFT_DROP_REASON });
      continue;
    }
    // Measure the file the render will actually read (approved_enhanced_path in
    // scripts/render-worker/worker.py): Real-ESRGAN x2 doubles both edges, so
    // judging a photo on its pre-enhance width is what the enhance pass exists
    // to prevent. One not enlarged yet is judged by the size it will have: it is
    // enlarged only if it is chosen (phase1550).
    const { width: w, height: h } = playedSize(p);
    if (w && h && isTooLowRes(w, h)) {
      dropped.push({
        photo_id: p.id,
        poi_id: p.poi_id,
        reason: `too low resolution — ${w}x${h} needs ${upscaleFactor(w, h).toFixed(1)}x upscale for 1080x1920`,
      });
      continue;
    }
    let key = p.poi_id;
    if (buckets?.get(p.poi_id) === 'amenities') {
      // One home — its facade, its rooms — is never the community, whatever
      // brought the photo in. The filter step drops these for Places photos;
      // a site ingest arrives approved and skipped it, which is how a builder's
      // model-home kitchen, bedroom and bath opened Towne Village's film (owner
      // 2026-11-21: "不要用这么多房子照片 … 最多是一张俯瞰一群房子的图").
      // Only the owner's own approval overrides.
      const ownerPick = !!p.reviewed_by && p.status === 'approved';
      // A place linked as the community's own before `isOwnPlace` turned its
      // kind away (phase1263): MARTA's North Springs station opened the North
      // Springs film on a bus timetable board.
      if (
        !ownerPick &&
        onlyBorrowsTheName(ownName, {
          name: poiName.get(p.poi_id),
          primaryType: poiType.get(p.poi_id),
        })
      ) {
        dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason: BORROWED_NAME_DROP_REASON });
        continue;
      }
      if (!ownerPick && LISTING_SCOPES.has(String(tags.residential_scope ?? 'none'))) {
        dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason: LISTING_PHOTO_DROP_REASON });
        continue;
      }
      if (!ownerPick && p.source !== 'agent_upload' && isNotOwnPlace(tags)) {
        dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason: NOT_OWN_PLACE_DROP_REASON });
        continue;
      }
      if (
        !ownerPick &&
        p.source !== 'agent_upload' &&
        (isListingFrame(tags.description) || isPrivatePoolPhoto(p.attribution))
      ) {
        dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason: LISTING_FRAME_DROP_REASON });
        continue;
      }
      if (
        !ownerPick &&
        p.source !== 'agent_upload' &&
        (showsElsewhere(tags) || namesOtherPlace(tags.description, ownName))
      ) {
        dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason: OTHER_PLACE_DROP_REASON });
        continue;
      }
      // An agent's video that reads the community's name is the way in, what
      // else the tagger saw in its frame (phase655, `lib/poi/name-sign.ts`).
      const amenity = namesCommunity(p) ? 'entrance' : amenityOf(tags);
      amenityByPhoto.set(p.id, amenity);
      photoPoi.set(p.id, p.poi_id);
      // One group per AMENITY, across the community's places. Keyed per place,
      // the groups took the shared slots in whatever order they were met:
      // St Marlo's site page took both Golf Course slots with an entrance sign
      // and a fairway, and its Google place — the stone clubhouse — got none
      // (phase366.12). Ranked together, the best of them win.
      key = `amenities${GROUP_SEP}${amenity}`;
    } else if (!(p.reviewed_by && p.status === 'approved') && p.source !== 'agent_upload') {
      const reason = aroundNotThePlace(tags.description, poiName.get(p.poi_id) ?? '');
      if (reason) {
        dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason });
        continue;
      }
    }
    const arr = byPoi.get(key) ?? [];
    arr.push(p);
    byPoi.set(key, arr);
  }

  // ONE allocation for the whole community act, made before any group is cut,
  // because the amenities are competing with each other for the same budget
  // and a per-group decision cannot see that. Counts only photos still in
  // play — a rejected one is not material the act can spend a slot on.
  const availableByAmenity = new Map<Amenity, number>();
  for (const [key, arr] of byPoi) {
    const amenity = amenityOfKey(key);
    if (!amenity) continue;
    const live = arr.filter((r) => r.status !== 'rejected').length;
    if (live > 0) availableByAmenity.set(amenity, (availableByAmenity.get(amenity) ?? 0) + live);
  }
  const amenitySlots = communityActSlots(availableByAmenity, {
    // A told film is chosen from all of the community there is: eight of each
    // thing it has, no count for the whole (owner 2026-12-24: 「一个
    // community没有照片数量上线 时间最长是90秒」). It was sixteen.
    budget: roomy ? Number.POSITIVE_INFINITY : COMMUNITY_ACT_CLIP_BUDGET,
    ceiling: roomy ? OFFERED_PER_PLACE : clipsAllowedFor('amenities'),
    // And of its streets, every picture that is not another's scene again: it
    // was eight (owner, the same day: 「不要规定这个上线没意义」).
    ...(roomy ? { streets: Number.POSITIVE_INFINITY } : {}),
  });
  // The slots are the AMENITY's, shared by every group that shows it. A
  // community can carry several amenity places (its site ingest and, since
  // phase366, its own Google places); handing each group the amenity's full
  // allowance put two streetscapes in Towne Village's film past a cap of one.
  const slotsLeft = new Map(amenitySlots);

  // What the community act has kept so far, across its amenity groups: one
  // pergola arrived as "Green Space" from one source and "Amenities" from
  // another and played twice in IveyBrooke's plan (phase825).
  const actKept: Array<string | undefined> = [];
  for (const [groupKey, arr] of byPoi) {
    const ranked = [...arr].sort((a, b) => {
      const aTags = (a.ai_tags ?? {}) as { usable?: boolean };
      const bTags = (b.ai_tags ?? {}) as { usable?: boolean };
      // User-rejected photos rank last (they still appear in dropped).
      const aRej = a.status === 'rejected' ? 0 : 1;
      const bRej = b.status === 'rejected' ? 0 : 1;
      if (aRej !== bRej) return bRej - aRej;
      const aUsable = aTags.usable === false ? 0 : 1;
      const bUsable = bTags.usable === false ? 0 : 1;
      if (aUsable !== bUsable) return bUsable - aUsable;
      // A hand-picked photo of this community outranks a generic Places photo
      // of the same POI, whatever the tagger scored them.
      const aSite = a.source === 'community_site' ? 1 : 0;
      const bSite = b.source === 'community_site' ? 1 : 0;
      if (aSite !== bSite) return bSite - aSite;
      const score = (b.ai_score ?? 0) - (a.ai_score ?? 0);
      if (score !== 0) return score;
      return (b.created_at ?? '').localeCompare(a.created_at ?? '');
    });
    // ONE cap per POI: `clipsAllowedFor`. Hand-picked photos still rank first
    // so they fill the slots ahead of generic Places frames.
    //
    // There used to be a second, independent cap of two on Places photos. With
    // both in force a school — whose photos are all from Places — could never
    // reach the three clips CLIPS_BY_BUCKET grants it, so Lambert High showed
    // two frames when the owner had just asked for a third. The two caps said
    // different things about the same number and the smaller silently won.
    // CLIPS_BY_BUCKET already encodes the intent per kind of place, and its
    // default is 2, so every bucket that is not amenities or schools keeps
    // exactly the allowance it had.
    // Two kinds of "picked by a person", and both outrank a Places photo:
    // one the owner approved in the review, and one an admin ingested from the
    // community's own site. His explicit approval also survives the per-POI
    // cap below — a verdict he gave by hand is not a candidate to be ranked
    // (owner 2026-08-20: "the photos i manually approved are not in the plan").
    //
    // What other films show plays no part (owner 2026-11-21: "每个小区的素材都
    // 应该以实际情况为准 该放什么就放什么 互相独立"). phase366.1 ranked frames
    // already in another live film behind fresh ones; that is withdrawn.
    const ownerApproved = (r: (typeof ranked)[number]) =>
      (!!r.reviewed_by && r.status === 'approved') ||
      // An agent's Spotlight photos are all used (owner 2026-11-29: 「都用」) —
      // like his own approvals, the per-place and per-amenity caps do not
      // apply; only a rejection takes one out.
      (r.source === 'agent_upload' && r.status !== 'rejected') ||
      // The live film's opening shot stays in the cut (`openerFirst`).
      (r.id === liveOpener?.photo_id && r.status !== 'rejected');
    const handPicked = (r: (typeof ranked)[number]) =>
      ownerApproved(r) || (r.source === 'community_site' && r.status !== 'rejected');
    const groupAmenity = amenityOfKey(groupKey);
    const allowed = groupAmenity
      ? (slotsLeft.get(groupAmenity) ?? 0)
      : roomy
        ? OFFERED_PER_PLACE
        : clipsAllowedFor(buckets?.get(arr[0]!.poi_id));
    // One ESTABLISHING frame is promoted ahead of the score order.
    //
    // A place has to be recognisable before a detail of it means anything, and
    // ai_score does not know that: at the Windermere Publix a refrigerated
    // sushi case scored 0.95 and the storefront 0.85, so the film carried two
    // interiors and no shopfront (owner 2026-08-19: "why reject the Exterior
    // facade of a Publix supermarket storefront?"). Promotion, not a reserved
    // slot — a POI whose only photos are interiors is unchanged.
    const establishing = (r: (typeof ranked)[number]) =>
      r.status !== 'rejected' &&
      ESTABLISHING_CATEGORIES.has(
        ((r.ai_tags ?? {}) as { primary_category?: string }).primary_category ?? '',
      );
    // …unless the place gets one shot and has a strong picture of its inside
    // or its food (phase1066): then that is the shot. With one clip a shop the
    // promotion made every shop its shopfront — BODYBAR Pilates' brick wall
    // over its bright studio on Mayfair on Main's board — which is what the
    // owner had just called 「不要只放外面 没有内容」. The label names the place.
    // Not a shopping place: a mall or a centre is known from outside, and
    // what is inside it is another business — Avalon's promenade at night
    // gave way to an ice-cream counter on the same board.
    const inside =
      !groupAmenity && allowed === 1 && buckets?.get(arr[0]?.poi_id ?? '') !== 'shopping'
        ? ranked.find(
            (r) =>
              r.status !== 'rejected' &&
              !handPicked(r) &&
              isStrongPicture(r) &&
              INSIDE_CATEGORIES.has(
                ((r.ai_tags ?? {}) as { primary_category?: string }).primary_category ?? '',
              ),
          )
        : undefined;
    const lead = inside ?? ranked.find((r) => establishing(r) && !handPicked(r));
    const places = ranked.filter((r) => !handPicked(r) && r !== lead);
    // The owner's own approvals are not subject to `allowed`. The cap exists to
    // stop a POI monopolising the film with interchangeable Places photos; it
    // has no business overruling someone who looked at the frame and said yes.
    const mine = ranked.filter(ownerApproved);
    const rest = [...ranked.filter((r) => handPicked(r) && !ownerApproved(r))];
    // Filled in rank order, a photo that shows what one already kept shows
    // being passed over for the next (`sameSubject`).
    const describe = (r: (typeof ranked)[number]) =>
      ((r.ai_tags ?? {}) as { description?: string }).description;
    const kept = [...mine];
    const repeats = new Set<string>();
    const strong = roomy ? ranked.filter((r) => r.status !== 'rejected' && isStrongPicture(r)) : [];
    const best = new Set(
      plainest(strong, (r) => ({ width: r.width_px, height: r.height_px, tags: r.ai_tags })),
    );
    const outshone = new Set(strong.filter((r) => !best.has(r)).map((r) => r.id));
    for (const r of [...rest, ...(lead ? [lead] : []), ...places]) {
      if (kept.length - mine.length >= Math.max(0, allowed - mine.length)) break;
      if (roomy && kept.length > 0 && !isStrongPicture(r)) continue;
      if (outshone.has(r.id)) continue;
      const name = groupAmenity ? ownName : (poiName.get(r.poi_id) ?? '');
      if (
        r.status !== 'rejected' &&
        (kept.some((k) => sameSubject(describe(k), describe(r), name)) ||
          (groupAmenity &&
            [...actKept, ...kept.map(describe)].some((d) => sameScene(d, describe(r), name))))
      ) {
        repeats.add(r.id);
        continue;
      }
      kept.push(r);
    }
    if (groupAmenity) {
      const spent = kept.filter((r) => r.status !== 'rejected' && !ownerApproved(r)).length;
      slotsLeft.set(groupAmenity, Math.max(0, allowed - spent));
    }
    const keptIds = new Set(kept.map((r) => r.id));
    photos.push(...kept);
    if (groupAmenity) actKept.push(...kept.map(describe));
    // Owner 2026-08-17: "另外一张放到drop table里并说明原因" — every photo
    // beyond the per-POI cap lands in dropped with the reason it lost.
    for (const row of ranked) {
      if (keptIds.has(row.id)) continue;
      const tags = (row.ai_tags ?? {}) as { usable?: boolean };
      const reason =
        row.status === 'rejected'
          ? 'rejected in Review'
          : outshone.has(row.id)
            ? OUTSHONE_DROP_REASON
            : repeats.has(row.id)
              ? SAME_SUBJECT_DROP_REASON
              : tags.usable === false
                ? 'tagger-unusable'
                : groupAmenity
                  ? allowed === 0
                    ? `${AMENITY_LABEL[groupAmenity]} got no slot in the community act's ${COMMUNITY_ACT_CLIP_BUDGET} clips`
                    : `not in the top ${allowed} for ${AMENITY_LABEL[groupAmenity]}`
                  : `not in the top ${allowed} for this place`;
      dropped.push({ photo_id: row.id, poi_id: row.poi_id, reason });
    }
  }

  // The community's POI is named after the PAGE the ingest was pointed at, and
  // that name is now wrong in two ways at once: it says the same thing for
  // every clip in the act — Bellmoore Park's read "Bellmoore Park Bellmoore
  // Park" three times over — and it says nothing about what is on screen. The
  // amenity does both jobs, so the label, the narration's place list and the
  // scheduler's grouping all read "Bellmoore Park Pool".
  //
  // Asked of the AMENITY POIs only, and that is not a detail. A school or a
  // supermarket is linked to every community it is near, so the first
  // `community_pois` row matching any of this tour's POIs belongs to whichever
  // community sorted first — Bellmoore Park's film came back labelled
  // "Apremont - Highcroft Entrance" (2026-08-23). The synthetic amenity POIs
  // carry the community id inside their `google_place_id`, so they are linked
  // to exactly one community and cannot answer for another.
  //
  // Since phase366 an amenity POI can also be a real Google place (the HOA's
  // clubhouse), which a neighbouring subdivision may link too — so when the
  // caller names the community, its own name is used and nothing is looked up.
  let communityName = '';
  const amenityPoiIds = [
    ...new Set([...amenityByPhoto.keys()].map((id) => photoPoi.get(id) ?? '')),
  ].filter(Boolean);
  if (amenityPoiIds.length > 0 && owner?.scope.kind === 'community') {
    const { data: own } = (await sb
      .from('communities')
      .select('name')
      .eq('id', owner.id)
      .maybeSingle()) as { data: { name: string | null } | null };
    communityName = own?.name ?? '';
  } else if (amenityPoiIds.length > 0) {
    const { data: communityRow } = (await sb
      .from('community_pois')
      .select('communities(name)')
      .in('poi_id', amenityPoiIds)
      .limit(1)
      .maybeSingle()) as { data: { communities: { name: string | null } | null } | null };
    communityName = communityRow?.communities?.name ?? '';
  }
  const displayNameFor = (photoId: string, poiId: string): string => {
    const amenity = amenityByPhoto.get(photoId);
    if (!amenity) return poiName.get(poiId) ?? '';
    // Outside the gate, so not "<Community> Nearby" (phase656).
    if (amenity === 'nearby') return communityName ? `Near ${communityName}` : 'Nearby';
    const label = AMENITY_LABEL[amenity];
    return communityName ? `${communityName} ${label}` : label;
  };
  const { PLACES_TYPE_TO_BUCKET } = await import('@/lib/poi/google-places');
  const poiBucket = new Map(
    (poiRows ?? []).map((p) => [
      p.id,
      // The resolve step's bucket is the accurate one; primary_type is the
      // fallback for POIs the agent upserted with nothing but a place_id.
      buckets?.get(p.id) ??
        (p.primary_type ? (PLACES_TYPE_TO_BUCKET[p.primary_type] ?? 'other') : 'other'),
    ]),
  );

  // Anything not rejected is a CANDIDATE. `approved` is this step's OUTPUT —
  // `runPlan` stamps it on whatever ends up in the shot list — so reading it as
  // an input here would be circular: nothing could ever be chosen the first
  // time. What the review controls is the rejected set, and that is enforced
  // right here.
  const usable: typeof photos = [];
  for (const p of photos ?? []) {
    if (p.status === 'rejected') {
      dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason: 'rejected in Review' });
      continue;
    }
    usable.push(p);
  }

  // Orchestration layer (2026-08-17): the engine/move/order/duration used to be
  // a category lookup here. It is now Curator → Scheduler → Guard → VO Pass,
  // which is the only place those decisions live. See
  // lib/poi/tour-orchestrator/. The ORIGINAL file is sent for annotation, not
  // the enhanced one: enhancement changes the light, and time_of_day is judged
  // from the light.
  const { buildTourPlan } = await import('@/lib/poi/tour-orchestrator/plan');
  const { CURATOR_READS_FROM, CURATOR_VERSION } = await import(
    '@/lib/poi/tour-orchestrator/curator'
  );
  const { annotationSchema } = await import('@/lib/poi/tour-orchestrator/types');
  const planPhotos: TourPlanPhoto[] = [];
  // photo_id → annotation already stored, by a generation that asked what is asked today.
  const cached = new Map<string, PhotoAnnotation>();
  for (const p of usable) {
    // The size the render will read, as at the resolution gate above. The plan
    // shortens a low-resolution clip to hide it, and was still measuring the
    // pre-enhance file: three 1024px photos of Harvest Park's pool and green,
    // rendered from their 2048px enhanced copies, got the 2-second floor each
    // and the community act ran 4.5 seconds (phase366.19).
    const { width: widthPx, height: heightPx } = playedSize(p);
    if (!p.storage_path || widthPx <= 0 || heightPx <= 0) {
      dropped.push({
        photo_id: p.id,
        poi_id: p.poi_id,
        reason: 'no stored file or no pixel dimensions',
      });
      continue;
    }
    // A photo whose annotation is already cached at the current version never
    // has to be downloaded, let alone uploaded to the model.
    const cachedAnnotation =
      (p.curator_version ?? 0) >= CURATOR_READS_FROM && p.curator_tags
        ? annotationSchema.safeParse(p.curator_tags)
        : null;
    let bytes = new Uint8Array();
    if (!cachedAnnotation?.success) {
      const { data: blob, error: dlErr } = await sb.storage
        .from('listing-photos')
        .download(p.storage_path);
      if (dlErr || !blob) {
        dropped.push({ photo_id: p.id, poi_id: p.poi_id, reason: 'storage download failed' });
        continue;
      }
      bytes = new Uint8Array(await blob.arrayBuffer());
    } else {
      cached.set(p.id, cachedAnnotation.data);
    }
    const tags = (p.ai_tags ?? {}) as { description?: string };
    planPhotos.push({
      photo_id: p.id,
      poi_id: p.poi_id,
      poi_name: displayNameFor(p.id, p.poi_id),
      amenity: amenityByPhoto.get(p.id),
      ...(namesCommunity(p) ? { names_community: true } : {}),
      bucket: poiBucket.get(p.poi_id) ?? 'other',
      width_px: widthPx,
      height_px: heightPx,
      description: tags.description ?? '',
      bytes,
      mime_type: 'image/jpeg',
    });
  }

  if (planPhotos.length === 0) return { shots: [], dropped, plan: null };

  // Seedance already rendered for these photos — reusing one is free — and the
  // community film's cap of two (phase366.6; was enforced by hand per plan).
  const readySeedance = new Set<string>();
  const planIds = planPhotos.map((p) => p.photo_id);
  for (let i = 0; i < planIds.length; i += 100) {
    const { data: clips } = (await sb
      .from('photo_clips')
      .select('photo_id')
      .eq('engine', 'seedance')
      .eq('status', 'ready')
      .in('photo_id', planIds.slice(i, i + 100))) as { data: Array<{ photo_id: string }> | null };
    for (const c of clips ?? []) readySeedance.add(c.photo_id);
  }
  const { COMMUNITY_SEEDANCE_MAX_CLIPS, SEEDANCE_MAX_CLIPS } = await import(
    '@/lib/poi/tour-orchestrator/scheduler'
  );
  const plan = await buildTourPlan(
    planPhotos,
    cached,
    {
      max: owner?.scope.kind === 'community' ? COMMUNITY_SEEDANCE_MAX_CLIPS : SEEDANCE_MAX_CLIPS,
      ready: readySeedance,
    },
    lead,
  );

  // Persist what was freshly annotated, so the next run of this step reuses it
  // instead of paying again (owner 2026-08-17: "every time rerun would make llm
  // call that is expensive").
  for (const a of plan.curator.fresh) {
    // Losing this silently means paying the Curator again on every future run.
    await mustWrite(
      `cache curator_tags(${a.photo_id})`,
      sb
        .from('poi_photos')
        .update({
          curator_tags: a,
          curator_version: CURATOR_VERSION,
          curated_at: new Date().toISOString(),
        })
        .eq('id', a.photo_id),
    );
  }
  for (const id of plan.curator.missing) {
    const photo = planPhotos.find((p) => p.photo_id === id);
    dropped.push({
      photo_id: id,
      poi_id: photo?.poi_id ?? '',
      reason: 'curator returned no annotation',
    });
  }
  for (const ex of plan.excluded) {
    const photo = planPhotos.find((p) => p.photo_id === ex.photo_id);
    dropped.push({ photo_id: ex.photo_id, poi_id: photo?.poi_id ?? '', reason: ex.reason });
  }

  // The on-screen label, computed here because this is where the POI's bucket
  // and distance are already in hand; the render worker just draws
  // `clip.label`. See clip-label.ts for why a community tour carries text and
  // the listing tour deliberately does not.
  const { clipLabel } = await import('@/lib/poi/tour-orchestrator/clip-label');
  const distQuery = sb
    .from(owner ? poisTableOf(owner.scope) : 'community_pois')
    .select('poi_id, distance_m')
    .in('poi_id', poiIds);
  const { data: distRows } = (await (owner
    ? distQuery.eq(idColumnOf(owner.scope), owner.id)
    : distQuery)) as { data: Array<{ poi_id: string; distance_m: number | null }> | null };
  const distanceByPoi = new Map((distRows ?? []).map((r) => [r.poi_id, r.distance_m]));

  const labelled = plan.shots.map((s) => {
    const { name, distance } = clipLabel({
      // The plan's name first: for a community amenity it is the only one that
      // says which amenity this is.
      poiName: s.poi_name || (poiName.get(s.poi_id) ?? ''),
      bucket: buckets?.get(s.poi_id) ?? poiBucket.get(s.poi_id) ?? null,
      distanceM: distanceByPoi.get(s.poi_id) ?? null,
    });
    // Two fields, not one string: the overlay is a pinned card that stacks the
    // place name over its distance, right-aligned (owner 2026-08-19).
    return { ...s, label: name, label_distance: distance };
  });

  // A school POI can survive selection and still reach the cut with nothing to
  // show — `photos.ts` reserves its slot, then the per-photo resolution gate
  // empties it. That is how Aberdeen shipped without a high school, and without
  // a word about it anywhere. The film still renders; review can now see that a
  // tier is gone (owner 2026-08-19: "schools are #1 important to have").
  const shotPois = new Set(labelled.map((s) => s.poi_id));
  const schoolWarnings = poiIds
    .filter((id) => (buckets?.get(id) ?? poiBucket.get(id)) === 'schools' && !shotPois.has(id))
    .map((id) => ({
      code: 'school_tier_missing' as const,
      photo_id: '',
      detail: `${poiName.get(id) ?? id} was selected but produced no usable shot`,
    }));

  // What the viewer gets, not the clip sum: each join overlaps two clips by a
  // crossfade. Towne Village's plan met the 45s clip-sum floor on paper and
  // Hedgerows' 59s of clips played as 52s (owner 2026-11-21).
  const filmSeconds =
    labelled.reduce((t, s) => t + Number(s.duration_s ?? 0), 0) -
    TOUR_XFADE_S * Math.max(0, labelled.length - 1);
  const lengthWarnings =
    filmSeconds < FILM_SHORT_S
      ? [
          {
            code: 'film_short' as const,
            photo_id: '',
            detail: `the film plays about ${filmSeconds.toFixed(0)}s (under ${FILM_SHORT_S}s) — ${shotPois.size} places; add places or photos before rendering`,
          },
        ]
      : [];

  return {
    shots: openerFirst(
      homesLast(labelled, (photoId) => amenityByPhoto.get(photoId)),
      liveOpener,
    ),
    dropped,
    // Everything review needs to judge the plan, persisted next to it.
    plan: {
      warnings: [...plan.warnings, ...schoolWarnings, ...lengthWarnings],
      violations: plan.violations,
      narration: plan.narration,
      curator: plan.curator,
    },
  };
}
