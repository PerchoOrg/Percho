/**
 * `photos` step — Places photos for every POI the tour has, and the enhance
 * queue for them. Writes progress as it goes so a long run is not mistaken for
 * a dead one.
 *
 * The FIRST of the four steps that "Fetch & Tag" became on 2026-08-23. The
 * other three are `ingest` (photos from the community's own website), `tag`
 * and `filter`. `runPlan` moved out to `tour-steps/plan.ts` on 2026-09-06; it
 * still writes the shot list back into this step's result, because the whole
 * admin surface reads it from there.
 */
import { type PoiActor, fetchPhotosForPoi } from '@/lib/poi/poi-actions-core';
import { mapLimit } from '@/lib/utils/map-limit';
import { chainOf } from '../chains';
import { filmedAsCity, idColumnOf, ownerOf, poisTableOf } from './scope';
import { type RunRow, type TourDb, asJson, saveStep, setRunStatus } from './shared';

/**
 * How many places outside the community a film may visit.
 *
 * 15 since 2026-08-20 (owner). It was 10, derived from the runtime — the tour
 * targets 45-90s, a place gets up to 3 clips, and a clip runs 2-4.5s — but
 * priority now claims most of it: seven POIs carrying a hand-approved photo
 * plus six incumbents is thirteen before a single new candidate is considered,
 * so at 10 the film would have dropped three places it was already using.
 *
 * The runtime does not stretch to match. `fitDuration` shortens clips toward
 * their floor to stay under TOUR_TARGET_MAX_S, and raises
 * `tour_duration_off_target` when even the floors overshoot. So the cost of a
 * bigger budget is paid in seconds per clip, and the warning is where it shows
 * up — watch it rather than assuming 15 places fit.
 *
 * 9 since 2026-12-08, with the film at about a minute (`TOUR_TARGET_MAX_S`).
 */
export const SURROUNDING_POI_BUDGET = 9;

// Google photos fetched for each of a city's highlights. Five (phase1022.15 — owner: 「改成每个地点抓5个」): a city film uses
// about twenty photos of ~250 fetched, and every fetch is a paid Place Photo
// and a paid tag. 2026-12-13 fetched 8.5k Google photos in eleven hours.
export const CITY_PHOTOS_PER_PLACE = 5;
// …and ten for an area's (phase1267 — owner, of the first two area boards: 「照片内容都感觉
// 不够丰富」): its places are the ones a whole metro is known by, and five photos of each left
// the script choosing among a wall, a lawn and a sign.
export const AREA_PHOTOS_PER_PLACE = 10;

/**
 * Slots reserved for schools, before every other kind of place competes.
 *
 * Three, for elementary / middle / high. In this market schools decide more
 * purchases than the rest of the list put together, and a buyer notices a
 * missing tier immediately.
 */
const SCHOOL_SLOTS = 3;

/**
 * The daily orbit: a place inside this is "near". 4 miles — the ceiling the
 * owner set on 2026-08-18 before widening the hard limit to a 15-minute drive.
 */
export const NEAR_TIER_M = 6437;

/**
 * Near places first (owner 2026-11-14: "距离上限7mi 没有问题 - 但是距离近的要有
 * 优先级"). PURE.
 *
 * A place beyond `NEAR_TIER_M` stays in the running only when its KIND has
 * nothing inside it — the 7-mile ceiling exists for dining and fitness that
 * have no candidate within four miles, not to put a 6.7-mile park beside a
 * 2.5-mile one (Northbrooke's cut did both). A POI the owner approved a photo
 * of by hand is never dropped, and an unknown distance counts as near rather
 * than being punished for missing data.
 *
 * Runs on every plan, before the budget: the budget only trims when there are
 * more than fifteen places, so on its own it never saw a far one in a short
 * list.
 */
export function preferNearPois({
  surrounding,
  bucketOf,
  distanceOf,
  handPicked = new Set<string>(),
  nearM = NEAR_TIER_M,
}: {
  surrounding: string[];
  bucketOf: (id: string) => string;
  distanceOf: (id: string) => number | null;
  handPicked?: Set<string>;
  nearM?: number;
}): string[] {
  const isNear = (id: string) => {
    const d = distanceOf(id);
    return d == null || d <= nearM;
  };
  const kindsWithNear = new Set(surrounding.filter(isNear).map(bucketOf));
  // A school is the one a home is zoned for, not the nearest of its kind
  // (phase1058): an elementary a mile off put North Atlanta High, 4.1 miles,
  // out of Vinings on the Chattahoochee's film — and the elementary had no
  // photo to show, so the film had no school at all.
  return surrounding.filter(
    (id) =>
      isNear(id) ||
      handPicked.has(id) ||
      bucketOf(id) === 'schools' ||
      !kindsWithNear.has(bucketOf(id)),
  );
}

/**
 * One store of a chain in a film (phase762). PURE.
 *
 * Owner 2026-12-07, on Grand Cascades closing on two Publix fronts (Shakerag
 * and The Village Shoppes): 「这种连锁店一张正门的照片就够了」. Two stores of one
 * chain are two places to the budget, and each got its one commercial clip —
 * the same storefront twice. The nearest store of each chain stays; a place
 * that is not a known chain (`chainOf`) is untouched. Keeps the input's order.
 */
export function oneStorePerChain({
  surrounding,
  nameOf,
  distanceOf,
}: {
  surrounding: string[];
  nameOf: (id: string) => string | null;
  distanceOf: (id: string) => number | null;
}): string[] {
  const near = (id: string) => distanceOf(id) ?? Number.POSITIVE_INFINITY;
  const nearest = new Map<string, string>();
  for (const id of surrounding) {
    const name = nameOf(id);
    const chain = name ? chainOf(name) : null;
    if (!chain) continue;
    const held = nearest.get(chain);
    if (!held || near(id) < near(held)) nearest.set(chain, id);
  }
  const kept = new Set(nearest.values());
  return surrounding.filter((id) => {
    const name = nameOf(id);
    return !(name && chainOf(name)) || kept.has(id);
  });
}

/**
 * A chain is said, not shown (phase1065). PURE.
 *
 * Owner 2026-12-18: 「讲周边的时候多播放一些特色镜头 少放一点连锁 比如publix 还是
 * 可以一句带过周边的连锁便民服务 但是镜头里展示的要unique」. One store of a chain
 * (`oneStorePerChain`, now only `trim-film-shops.ts`'s) still put a Publix
 * front in 70 of 184 films. A known chain (`chainOf`) is not among the places
 * a film is cut from: its slot goes to the next place that is only here
 * (`surroundingCut`), and the narration names the nearest chains in a clause
 * (`chainsToSay`). Keeps the input's order.
 */
export function withoutChains({
  surrounding,
  nameOf,
}: {
  surrounding: string[];
  nameOf: (id: string) => string | null;
}): string[] {
  return surrounding.filter((id) => {
    const name = nameOf(id);
    return !(name && chainOf(name));
  });
}

/**
 * Places a buyer passes on errands rather than visits for the place itself:
 * shops, restaurants, gyms, a cinema. `other` is in: the research files
 * restaurants there (Avensong's Eclipse di Luna and Rumi's Kitchen).
 */
export const COMMERCIAL_BUCKETS = new Set([
  'shopping',
  'dining',
  'daily_errands',
  'nightlife',
  'fitness',
  'asian_community',
  'other',
]);

/** From this many shots of its own, a community carries its film. */
export const OWN_ENOUGH_SHOTS = 5;
/** The shots a film with enough of its own gives to the places around it. */
export const SURROUNDING_MAX_SHOTS = 10;
/** The shots a film short of its own is filled to. */
export const THIN_FILM_SHOTS = 15;

/**
 * The shots a film gives to the places around the community (phase1055). PURE.
 *
 * Owner 2026-12-16, on Atlanta's boards of six to ten shots: 「周边不能多于社区
 * 这个说法不妥 … 如果足量多于5个 周边不要太多10好几个 显得不平衡 … 如果社区本身
 * 实在没有 周边再少于社区那就没有信息量了 比头重脚轻更严重」. A community with
 * five shots of its own or more gets ten of its surroundings; one with fewer
 * is filled to fifteen shots in all — River's Station's one own shot no longer
 * holds its film to six.
 */
export function surroundingShotBudget(ownShots: number): number {
  return Math.max(SURROUNDING_MAX_SHOTS, THIN_FILM_SHOTS - ownShots);
}

/**
 * How many commercial shots a film may carry (phase660, phase1055). PURE.
 *
 * No fixed number — owner 2026-12-04: 「不要写死 有的可以多 有的可以少 要有变化
 * 但是不要头轻脚重」. Half the act's other shots — schools, parks, the lake —
 * so shops stay at most a third of what the film shows outside the community;
 * or, when those are few, what brings the surroundings to their budget
 * (`surroundingShotBudget`). Until phase1055 the community's own shots were a
 * bound too, which left a community with little footage a film of nothing.
 */
export function commercialAllowance({
  ownShots,
  otherShots,
}: {
  ownShots: number;
  otherShots: number;
}): number {
  return Math.max(0, Math.floor(otherShots / 2), surroundingShotBudget(ownShots) - otherShots);
}

/**
 * The surroundings cut to their budget (phase1055). PURE.
 *
 * A place's extra shots go first — from the place with the most, a school
 * last among equals, the later place first — then whole places: a shop, then
 * any place that is not a school, from the end of the film.
 */
export function trimSurroundingShots<
  T extends { poi_id?: string | null; bucket?: string | null; sort_order?: number },
>(
  shots: readonly T[],
  max: number,
  /**
   * A shot of a photo the owner approved by hand: the last to go
   * (phase1063.19). Old Town Suwanee's H Mart kept its storefront and lost the
   * produce hall he had just taken back, because a place's later shot went
   * first and his pick was the later one.
   */
  approved: (s: T) => boolean = () => false,
  /**
   * How far a shot's place is from the community. Given it, a WHOLE place
   * leaves by distance — the farthest shop, then the farthest place that is
   * not a school — and an approval no longer holds a place's seat
   * (phase1066): Old Town Suwanee kept a dog park 5.4 km off, its photo
   * approved, and lost the greenway at 1.4 km. An approval says the photo may
   * be shown, never which place a film is cut from (owner 2026-12-04).
   */
  distanceOf?: (s: T) => number | null,
): T[] {
  const out = [...shots];
  const around = () => out.filter((s) => s.bucket !== 'amenities');
  while (around().length > max) {
    const count = new Map<string, number>();
    for (const s of around()) count.set(s.poi_id ?? '', (count.get(s.poi_id ?? '') ?? 0) + 1);
    const most = Math.max(...count.values());
    const ofMost = (s: T) => count.get(s.poi_id ?? '') === most;
    // Among the shots nobody approved first; an approved one only when there is no other.
    const choose = (spare: boolean) => {
      const lastIndex = (test: (s: T) => boolean) => {
        for (let i = out.length - 1; i >= 0; i--) {
          const s = out[i];
          if (s && s.bucket !== 'amenities' && !(spare && approved(s)) && test(s)) return i;
        }
        return -1;
      };
      let at = -1;
      if (most > 1) {
        at = lastIndex((s) => ofMost(s) && s.bucket !== 'schools');
        if (at < 0) at = lastIndex(ofMost);
      }
      if (at < 0 && distanceOf) {
        const farthest = (test: (s: T) => boolean) => {
          let far = -1;
          for (let i = 0; i < out.length; i++) {
            const s = out[i];
            if (!s || s.bucket === 'amenities' || !test(s)) continue;
            const best = out[far];
            if (!best || (distanceOf(s) ?? 0) >= (distanceOf(best) ?? 0)) far = i;
          }
          return far;
        };
        at = farthest((s) => COMMERCIAL_BUCKETS.has(s.bucket ?? ''));
        if (at < 0) at = farthest((s) => s.bucket !== 'schools');
        if (at < 0) at = farthest(() => true);
        return at;
      }
      if (at < 0 && (most === 1 || spare)) {
        at = lastIndex((s) => COMMERCIAL_BUCKETS.has(s.bucket ?? ''));
        if (at < 0) at = lastIndex((s) => s.bucket !== 'schools');
        if (at < 0) at = lastIndex(() => true);
      }
      return at;
    };
    let at = choose(true);
    if (at < 0) at = choose(false);
    out.splice(at, 1);
  }
  return out.length === shots.length
    ? out
    : out.map((s, i) => (s.sort_order === undefined ? s : { ...s, sort_order: i }));
}

/**
 * What a cut short of its surroundings asks for next (phase1055). PURE.
 *
 * The budget counts places, and a place does not always give a shot: River's
 * Station's nine were chosen, Kroger's photos were all interiors and Riverdale
 * Regional Park's all crowds, the rest gave one shot each — eight shots, with
 * five more places a few miles off never looked at. A place in the cut with no
 * shot is `barren` and hands its slot on; and the cut takes as many more
 * places as it is shots short. Null when the surroundings have their shots or
 * there is nothing to change.
 */
export function fillSurroundings({
  shots,
  cutPoiIds,
  bucketOf,
  placeBudget,
}: {
  shots: ReadonlyArray<{ poi_id?: string | null; bucket?: string | null }>;
  cutPoiIds: readonly string[];
  bucketOf: (id: string) => string;
  placeBudget: number;
}): { barren: string[]; placeBudget: number } | null {
  const around = shots.filter((s) => s.bucket !== 'amenities');
  const short = surroundingShotBudget(shots.length - around.length) - around.length;
  if (short <= 0) return null;
  const withShots = new Set(around.map((s) => s.poi_id ?? ''));
  const barren = cutPoiIds.filter((id) => bucketOf(id) !== 'amenities' && !withShots.has(id));
  const want = withShots.size + short;
  if (barren.length === 0 && want <= placeBudget) return null;
  return { barren, placeBudget: Math.max(placeBudget, want) };
}

/**
 * Commercial places are a garnish, never the filler (phase659). PURE.
 *
 * Owner 2026-12-04, on Avensong's second half (ten shots of shops, 45%):
 * 「long video doesnt mean value」. The budget took any place with a photo, so
 * a community with little footage of its own was padded out with
 * storefronts; across the 54 live films they ran 25–52% of the shots.
 *
 * Keeps `max` commercial places (`commercialAllowance`; a commercial place
 * gets one clip). The film gets shorter rather than filled. One of each kind
 * first (a grocery, a restaurant, a gym before a second restaurant), nearest
 * first within a kind. Keeps the input's order.
 */
export function capCommercialPois({
  surrounding,
  bucketOf,
  distanceOf,
  max,
}: {
  surrounding: string[];
  bucketOf: (id: string) => string;
  distanceOf: (id: string) => number | null;
  max: number;
}): string[] {
  const commercial = surrounding.filter((id) => COMMERCIAL_BUCKETS.has(bucketOf(id)));
  const cap = max;
  const near = (id: string) => distanceOf(id) ?? Number.POSITIVE_INFINITY;

  const kept = new Set<string>();
  const rest = [...commercial].sort((a, b) => near(a) - near(b) || a.localeCompare(b));
  const kinds = new Set<string>();
  for (const id of rest) {
    if (kept.size >= cap) break;
    if (kinds.has(bucketOf(id))) continue;
    kept.add(id);
    kinds.add(bucketOf(id));
  }
  for (const id of rest) {
    if (kept.size >= cap) break;
    kept.add(id);
  }
  return surrounding.filter((id) => !COMMERCIAL_BUCKETS.has(bucketOf(id)) || kept.has(id));
}

/**
 * The surrounding places a film is cut from (phase825). PURE.
 *
 * Chosen from EVERY candidate each time the plan is made, so a place that
 * leaves hands its slot to the next: a shop over the allowance, or a place
 * whose every photo is out (`shown` false — rejected, or people up close).
 * Until phase825 the shops were capped inside the nine already chosen and the
 * freed slots stayed empty: Harlow's film kept 5 of 9 places while Big Creek
 * Greenway and Big Creek Park, a mile away, were never considered, and batch
 * 3's films came out at 36–52 s against a target of 50–65. Shops still never
 * fill: the slots go to the places the budget ranks next.
 */
export function surroundingCut({
  surrounding,
  bucketOf,
  distanceOf,
  scoreOf,
  incumbents,
  shown,
  shopAllowance = Number.POSITIVE_INFINITY,
  budget = SURROUNDING_POI_BUDGET,
}: {
  surrounding: string[];
  bucketOf: (id: string) => string;
  distanceOf: (id: string) => number | null;
  scoreOf: (id: string) => number;
  incumbents: Set<string>;
  shown: (id: string) => boolean;
  shopAllowance?: number;
  budget?: number;
}): string[] {
  const open = surrounding.filter(shown);
  const pool = Number.isFinite(shopAllowance)
    ? capCommercialPois({ surrounding: open, bucketOf, distanceOf, max: shopAllowance })
    : open;
  return pool.length > budget
    ? selectSurroundingPois({ surrounding: pool, bucketOf, scoreOf, incumbents, budget })
    : pool;
}

/**
 * @param actor 'user' (default) checks the caller's session, which is what the
 *   admin route needs. 'service' skips it for a script with no session — the
 *   whole step is otherwise service-role already. Must never be taken from
 *   request input; see PoiActor.
 */

/**
 * Which surrounding places make the film's budget. PURE.
 *
 * Three rules, in order:
 *
 *  0. HAND-PICKED — a POI carrying a photo the owner approved himself is
 *     seated before anything else. Approving was the strongest signal in the
 *     system and behaved as the weakest; seven of his approvals sat on POIs
 *     that never entered the competition at all.
 *
 *  1. SCHOOLS — up to SCHOOL_SLOTS, before the incumbents (phase835).
 *
 *  2. INCUMBENTS — a POI already carrying an approved photo keeps its slot.
 *     Research is a grounded Gemini call and two runs a day apart agreed on
 *     only 53% of place_ids, so without this a re-run re-shuffles the budget
 *     and can silently drop a place whose photos the owner already reviewed
 *     and whose clips are already rendered. Owner 2026-08-20: "the current
 *     video is good, i think we should keep the most content here… we should
 *     improve so it is highly repeatable for good quality." Making the model
 *     deterministic is not on offer; making the RESULT stable is, and this is
 *     what makes a re-run monotonic — it can add a place, never take one away.
 *
 *     Not permanent: rejecting a POI's photos empties it of approved rows and
 *     it stops being an incumbent next run. The way out is the review.
 *
 *
 *  3. ROUND-ROBIN across the remaining buckets, strongest bucket first, so
 *     when the budget runs out it is the weakest KIND of place that misses
 *     out rather than whichever happened to sort last.
 */
export function selectSurroundingPois({
  surrounding,
  bucketOf,
  scoreOf,
  incumbents,
  handPicked = new Set<string>(),
  budget = SURROUNDING_POI_BUDGET,
  schoolSlots = SCHOOL_SLOTS,
}: {
  surrounding: string[];
  bucketOf: (id: string) => string;
  scoreOf: (id: string) => number;
  incumbents: Set<string>;
  /** POIs carrying a photo the owner approved by hand. Seated first. */
  handPicked?: Set<string>;
  budget?: number;
  schoolSlots?: number;
}): string[] {
  const byBucket = new Map<string, string[]>();
  for (const id of surrounding) {
    const b = bucketOf(id);
    const arr = byBucket.get(b) ?? [];
    arr.push(id);
    byBucket.set(b, arr);
  }
  for (const arr of byBucket.values()) arr.sort((a, b) => scoreOf(b) - scoreOf(a));
  const bucketOrder = [...byBucket.keys()].sort(
    (a, b) => scoreOf(byBucket.get(b)![0]!) - scoreOf(byBucket.get(a)![0]!),
  );

  const kept: string[] = [];
  // 0. HAND-PICKED first — before incumbents, before anything. An explicit
  //    human approval outranks a machine's previous decision.
  for (const id of surrounding) {
    if (handPicked.has(id) && kept.length < budget) kept.push(id);
  }
  // 1. SCHOOLS, before the incumbents (phase835). Seated after them, a film
  //    whose last cut had no school could never gain one: Waterhaven's nine
  //    incumbents filled the budget and Forsyth Central High, 1.6 miles away
  //    with three clean photos, was left out (owner 2026-12-09: 「如果有没有
  //    加进来那就是重大事故」).
  const allSchools = byBucket.get('schools') ?? [];
  const schoolsAlreadyKept = allSchools.filter((id) => kept.includes(id)).length;
  const schoolsFree = allSchools.filter((id) => !kept.includes(id));
  const slotsLeft = Math.max(0, schoolSlots - schoolsAlreadyKept);
  kept.push(...schoolsFree.slice(0, slotsLeft).slice(0, Math.max(0, budget - kept.length)));
  byBucket.set('schools', schoolsFree.slice(slotsLeft));

  for (const id of surrounding) {
    if (incumbents.has(id) && !kept.includes(id) && kept.length < budget) kept.push(id);
  }

  for (let round = 0; kept.length < budget; round++) {
    // A round where every bucket's place is already seated is not the end:
    // only a round where no bucket has a place left is. Until phase825 the
    // first stopped the loop — IveyBrooke's incumbents held every bucket's
    // first place, so Big Creek Park and two Roswell parks, third and fourth
    // among the outdoors, never got a round, and the film had 7 of 9 places.
    let more = false;
    for (const b of bucketOrder) {
      const id = byBucket.get(b)?.[round];
      if (!id) continue;
      more = true;
      if (kept.includes(id)) continue;
      kept.push(id);
      if (kept.length >= budget) break;
    }
    if (!more) break; // every bucket exhausted
  }
  return kept;
}

/**
 * Enhance statuses this step must not touch. PURE.
 *
 * `ready` / `approved` / `rejected` are a finished verdict; `queued` /
 * `processing` are work the render worker has already been handed. Re-stamping
 * either of the last two hands the same photo out twice, which is how a
 * re-run stopped being free (owner 2026-08-23). `failed` and `none` are the
 * two that DO want queueing — a retry and a first attempt.
 */
const ENHANCE_SETTLED = new Set(['ready', 'approved', 'rejected', 'queued', 'processing']);

/** Whether the tagger found a map pin, or words, laid over the photo. */
const hasBoxes = (v: unknown) => Array.isArray(v) && v.length > 0;

/**
 * Photos in scope to enlarge before the film is planned. PURE.
 *
 * Until phase1550, every one that still owed the render worker an enhance pass.
 * Now those with a pin or words to take out — whether they come out is known
 * only once the job has tried, and the plan leaves out a photo that kept them
 * (`wordsLeftOn`) — and those whose pass failed, which the plan would judge by
 * the size they were taken at. The rest are enlarged when a film has chosen
 * them (`enlargeShown`).
 */
export function enhanceTargets(
  photos: Array<{ id: string; enhanced_status: string; pins?: unknown; text?: unknown }>,
): string[] {
  return photos
    .filter((p) => !ENHANCE_SETTLED.has(p.enhanced_status))
    .filter((p) => p.enhanced_status === 'failed' || hasBoxes(p.pins) || hasBoxes(p.text))
    .map((p) => p.id);
}

/**
 * Photos enhanced before the tagger found their map pins or laid-on words, so
 * the enhance job had nothing to take out (phase1012). PURE.
 *
 * Until phase1474 the site, school and FMLS fetches queued a photo for
 * enhancement as they inserted it; the tagger answers seconds to minutes
 * later. Dacula's Del Mar
 * Club aerial kept its pin that way (enhanced 18:44:59, pins tagged 18:45:11),
 * as did 30 other photos tagged on 2026-12-12. A finished enhance whose meta
 * says nothing of the pins or words it was owed goes back in the queue; the
 * job re-reads `ai_tags` and works from the original.
 */
export function missedOverlays(
  photos: Array<{
    id: string;
    enhanced_status: string;
    pins?: unknown;
    text?: unknown;
    enhanced_meta?: unknown;
  }>,
): string[] {
  return photos
    .filter((p) => {
      if (p.enhanced_status !== 'ready' && p.enhanced_status !== 'approved') return false;
      const meta =
        p.enhanced_meta && typeof p.enhanced_meta === 'object'
          ? (p.enhanced_meta as Record<string, unknown>)
          : {};
      return (
        (hasBoxes(p.pins) && !('pins_removed' in meta)) ||
        (hasBoxes(p.text) && !('text_removed' in meta))
      );
    })
    .map((p) => p.id);
}

export async function runPhotos(sb: TourDb, run: RunRow, actor: PoiActor = 'user') {
  const resolve = run.step_results.resolve as
    | {
        resolved?: Array<{
          place_id: string;
          name?: string;
          formatted_address?: string | null;
          primary_type?: string | null;
          types?: string[] | null;
          rating?: number | null;
          user_ratings_total?: number | null;
          raw_place?: unknown;
          lat?: number | null;
          lng?: number | null;
          distance_m?: number | null;
          score?: number;
          bucket?: string;
        }>;
      }
    | undefined;
  if (!resolve?.resolved?.length) {
    return { error: 'no_resolved', message: 'Run the resolve step first.' };
  }
  const area = run.scope.kind === 'area';

  // Claim the step before the first fetch. Until now the earliest write was the
  // 'tagging' one below — minutes in — so a death during the fetch loop (Vercel
  // timeout, a throw) left step_results.photos never written at all: the run sat
  // on status 'fetching_photos' and the strip, which reads 'no result = idle',
  // showed nothing. No green, no spinner, no failure, just a corpse.
  await saveStep(sb, run, 'photos', {
    phase: 'running',
    results: {},
    resolved_poi_ids: [],
    shots: [],
    dropped: [],
  });

  const results: Record<string, unknown> = {};
  const resolvedPoiIds: string[] = [];
  // The resolve step already decided each POI's tour bucket; the Scheduler
  // needs it to keep one bucket from running more than two clips in a row.
  const bucketByPoiId = new Map<string, string>();
  // resolve keys its scores by place_id; the budget below needs them by poi_id.
  const placeIdToPoiId = new Map<string, string>();
  // Six places at a time: each is an upsert, a link and a Places download,
  // and one at a time they were ~130s of a community's batch run (phase524).
  // The ids are written by index so the order is the resolve order, as before.
  const idsInOrder: Array<string | null> = resolve.resolved.map(() => null);
  await mapLimit(resolve.resolved, 6, async (poi, idx) => {
    // Agent-discovered POIs may not be in nearby scope yet — upsert `pois` by
    // google_place_id and link to this community before fetching photos.
    //
    // This used to insert `{ google_place_id }` alone, which violates the
    // NOT NULL on display_name — so EVERY new POI failed and only communities
    // whose POIs the nearby pipeline had already created could ever get
    // photos. It went unseen because the test community's POIs already
    // existed (owner 2026-08-17, on Aberdeen: "0 fetched · 0 selected").
    // Same columns the nearby pipeline writes (lib/poi/community-actions.ts),
    // and an upsert so a re-run refreshes rather than fails.
    // Runs resolved before raw_place was carried through have none, and the
    // photo fetch needs it — so it is fetched from Places once. ONCE was the
    // claim, not the behaviour: the check read `poi.raw_place`, which comes
    // from the run's frozen `step_results.resolve` and never gains a value, so
    // every re-run of this step paid for a details call on every such POI
    // while the answer sat in `pois.raw_place` from the first time (owner
    // 2026-08-23, asking for the step to be idempotent). The stored row is
    // consulted first now, and Places is the last resort.
    let rawPlace = poi.raw_place ?? null;
    if (!rawPlace) {
      const { data: stored } = (await sb
        .from('pois')
        .select('raw_place')
        .eq('google_place_id', poi.place_id)
        .maybeSingle()) as { data: { raw_place: unknown } | null };
      rawPlace = stored?.raw_place ?? null;
    }
    if (!rawPlace) {
      const { getPlaceDetails } = await import('@/lib/poi/google-places');
      rawPlace = await getPlaceDetails(poi.place_id);
    }
    const { data: upserted, error: insErr } = await sb
      .from('pois')
      .upsert(
        {
          google_place_id: poi.place_id,
          display_name: poi.name || '(unnamed)',
          formatted_address: poi.formatted_address ?? null,
          primary_type: poi.primary_type ?? null,
          types: poi.types ?? null,
          rating: poi.rating ?? null,
          user_ratings_total: poi.user_ratings_total ?? null,
          // The photo fetch reads its references out of raw_place; a POI
          // without it resolves and then yields zero photos. Only written when
          // we HAVE one — an upsert carrying `raw_place: null` would erase a
          // good stored value on a run where the details call came back empty.
          ...(rawPlace ? { raw_place: asJson(rawPlace) } : {}),
          location: poi.lng != null && poi.lat != null ? `(${poi.lng},${poi.lat})` : null,
          refreshed_at: new Date().toISOString(),
        },
        { onConflict: 'google_place_id' },
      )
      .select('id')
      .single();
    if (insErr || !upserted) {
      results[poi.place_id] = {
        skipped: `poi upsert failed: ${(insErr as { message?: string })?.message ?? 'unknown'}`,
      };
      return;
    }
    const poiId: string = upserted.id;
    idsInOrder[idx] = poiId;
    placeIdToPoiId.set(poi.place_id, poiId!);
    if (poi.bucket) bucketByPoiId.set(poiId!, poi.bucket);
    // Ensure community link (candidate status — admin reviews later).
    const { data: link } = await sb
      .from(poisTableOf(run.scope))
      .select('poi_id')
      .eq(idColumnOf(run.scope), run.entity_id)
      .eq('poi_id', poiId)
      .maybeSingle();
    if (!link) {
      // The POI's real bucket, not a hardcoded 'other'. And the error is read:
      // this insert silently violated the intent_bucket CHECK for every new
      // POI, which left `community_pois` empty — and that table is where the
      // admin page starts when it looks for a community's photos, so the
      // photos existed and the page showed none (owner 2026-08-17, Aberdeen).
      const { error: linkErr } = await sb.from(poisTableOf(run.scope)).insert({
        ...ownerOf(run.scope, run.entity_id),
        poi_id: poiId,
        intent_bucket: poi.bucket ?? 'other',
        status: 'candidate',
        // Resolve measured this; without carrying it over, the on-screen
        // label has no distance to show and reads as if the place were
        // inside the community (owner 2026-08-19: seven labels came out bare).
        distance_m: poi.distance_m ?? null,
      });
      if (linkErr) {
        results[poi.place_id] = {
          skipped: `community link failed: ${(linkErr as { message?: string })?.message ?? 'unknown'}`,
        };
        return;
      }
    }
    const r = await fetchPhotosForPoi(run.scope.poiScope, run.entity_id, poiId!, {
      // The community's own clubhouse or pool is the film's subject, and the
      // amenity act picks per amenity from everything it is given (phase366).
      // A city film speaks a line over two or three photos of one place, so a
      // highlight needs more than a community's stop does (phase849 — the
      // first eight cities were topped up to ten by hand).
      max: area
        ? AREA_PHOTOS_PER_PLACE
        : filmedAsCity(run.scope)
          ? CITY_PHOTOS_PER_PLACE
          : poi.bucket === 'amenities'
            ? 10
            : 3,
      ...(filmedAsCity(run.scope) ? { topUp: true } : {}),
      actor,
    });
    results[poi.place_id] = r;
  });
  resolvedPoiIds.push(...idsInOrder.filter((id): id is string => id !== null));

  // Resolve is how most of the community's POIs got here, but not the only
  // way: amenity POIs are ingested from the community's own site
  // (PhotoSourcePanel / ingest-community-photos.ts), and an admin can add a
  // place the research agent missed. Aberdeen is the case in point — its HOA
  // recommends four county parks within 2.6 miles and the agent proposed none
  // of them (owner 2026-08-19). Those belong in the film however they arrived,
  // so they are unioned in here, and any of them without photos gets the same
  // Places fetch a resolved POI would.
  //
  // APPROVED ONLY. This used to take every link that was not 'rejected', which
  // is a different set entirely: the Nearby button (`discoverPois`) writes a
  // `candidate` row for 20 places per included type, so Apremont - Highcroft
  // carried 228 links against 16 resolved POIs. At 3 photos each that is ~680
  // photos to download, tag through Gemini one at a time and enhance on the
  // GPU — for a film that visits 15 places. The run had been in
  // `fetching_photos` for four hours when the owner asked why a 16-POI
  // community was showing 335 photos (2026-08-23).
  //
  // 'approved' is exactly the "a person chose this place" set: the amenity
  // ingest stamps it (ingest-page-photos.ts) and so does the admin panel. Bulk
  // discovery output stays 'candidate', and picking from that is what `resolve`
  // is for.
  const { data: links } = (await sb
    .from(poisTableOf(run.scope))
    .select('poi_id, intent_bucket')
    .eq(idColumnOf(run.scope), run.entity_id)
    .eq('status', 'approved')) as {
    data: Array<{ poi_id: string; intent_bucket: string | null }> | null;
  };
  for (const link of links ?? []) {
    if (resolvedPoiIds.includes(link.poi_id)) continue;
    resolvedPoiIds.push(link.poi_id);
    bucketByPoiId.set(link.poi_id, link.intent_bucket ?? 'other');

    const { count } = (await sb
      .from('poi_photos')
      .select('id', { count: 'exact', head: true })
      .eq('poi_id', link.poi_id)) as { count: number | null };
    // Amenity POIs arrive with their photos already ingested; a POI added by
    // hand usually arrives with none, and Places is where they come from.
    if (!count) {
      const r = await fetchPhotosForPoi(run.scope.poiScope, run.entity_id, link.poi_id, {
        max: 3,
        actor,
      });
      results[link.poi_id] = r;
    }
  }

  // A film has room for a dozen places, not every place we know about.
  //
  // Nothing capped the POI COUNT before — only clips per POI (3) — so when the
  // rewritten research prompt started returning 17 resolved POIs on top of 5
  // amenities, the plan came out at 44 clips and 96s against a 90s ceiling
  // (owner 2026-08-19). Trimming here rather than in the scheduler keeps the
  // reason legible: these places are in the film, those are not.
  //
  // The community's own amenities are never trimmed — they are the subject.
  //
  // The rest are chosen one bucket at a time, best first, before any bucket
  // gets a second: coverage before depth, which is the owner's stated order
  // (2026-08-19). Ranking by distance alone was tried and picked a recycling
  // centre at 0.7 mi over three parks and the high school — near is not the
  // same as worth filming. `resolve` already scored each POI on bucket weight,
  // distance, confidence and photo count, so that is the rank used here.
  // NO BUDGET HERE. This step saves the full candidate set; `runPlan` picks
  // which of them the film visits.
  //
  // The budget used to be applied here, which put it BEFORE the owner's review
  // — so a photo he approved could not influence which places made the cut
  // until the whole photos step was re-run. Seven of his approvals sat on POIs
  // that `plan` never even loaded, and re-running plan changed nothing, because
  // plan was only reading a list this step had already frozen (owner
  // 2026-08-20: "the approved ones still dont have plan").
  //
  // Selection belongs after the gate for the same reason planning does: it is a
  // decision the review is supposed to inform.

  // WHAT THE STEP OWES WORK TO IS THE POIs IN SCOPE — not what this
  // invocation happened to download.
  //
  // Enhancing used to run off a `fetchedPhotoIds` list, filled only when a
  // fetch returned NEW photos. So the second time the step ran, every POI
  // already had its photos, every fetch came back `{ fetched: 0, reused: n }`,
  // the list stayed empty, and the step enhanced nothing — then reported
  // itself complete (owner 2026-08-23: "clicked fetch and tag, it shows
  // complete, but many are untagged"). A resumable step has to be able to see
  // the work an earlier, killed invocation left behind.
  const scopePhotos: Array<{ id: string; enhanced_status: string }> = [];
  for (let i = 0; i < resolvedPoiIds.length; i += 100) {
    const { data } = (await sb
      .from('poi_photos')
      .select('id, enhanced_status')
      .in('poi_id', resolvedPoiIds.slice(i, i + 100))
      .neq('status', 'rejected')) as {
      data: Array<{ id: string; enhanced_status: string }> | null;
    };
    scopePhotos.push(...(data ?? []));
  }

  // Enhancement is queued by `tag`, after the filter (phase524): queued here
  // it upscaled every photo fetched, about half of which the filter then
  // rejected, and the batch waited on all of them.

  // STOP HERE — and this is now a much earlier stop than it used to be.
  //
  // This step was "Fetch & Tag": Places photos, then the website ingest that
  // never actually ran, then a Gemini tag per photo, then the initial filter,
  // then the review gate. Four jobs and one 300s Vercel function between them,
  // which is why the tag loop needed a clock budget and why a community with a
  // real backlog could not finish in one click without one of the four
  // silently doing nothing. They are four steps now (owner 2026-08-23: "we
  // need to split the fetch & tag to 4 steps: fetch from resolved pois, fetch
  // from selected websites, tag selected photos, auto-filtering"), each with
  // the whole function to itself and each individually re-runnable.
  //
  // The review gate moved with the filter, to `tour-steps/filter.ts`.
  await saveStep(sb, run, 'photos', {
    phase: 'done',
    results,
    resolved_poi_ids: resolvedPoiIds,
    shots: [],
    dropped: [],
  });
  await setRunStatus(sb, run, 'fetching_photos');
  return {
    ok: true,
    poiCount: Object.keys(results).length,
    photoCount: scopePhotos.length,
    // New from Google this run, for the CLI's line (phase968).
    fetched: Object.values(results).reduce<number>(
      (n, r) => n + ((r as { fetched?: number } | null)?.fetched ?? 0),
      0,
    ),
  };
}
