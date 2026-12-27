/**
 * `plan` step — the shot list, the narration and the music, all decided after
 * the owner's photo review.
 *
 * Split out of `tour-steps/photos.ts` on 2026-09-06: the two steps shared a
 * file and nothing else. `photos.ts` still owns the fetch and the enhance
 * queue; this step writes its result back under that step's `photos` key,
 * because the whole admin surface reads the shot list from there.
 */
import type { FilmMusic } from '@/lib/bgm/in-use';
import { stamp } from '@/lib/content/stamps';
import { SEVEN_MILES_M } from '@/lib/geo/distance';
import { RESEARCH_CODEX_MODEL, runCodex } from '@/lib/insights/codex';
import { TOUR_END_CARD_S, TOUR_XFADE_S } from '../../feed/tour-segments';
import { keepCityShots } from '../../review/keep-city';
import { growShots, keepShots } from '../../review/keep-shots';
import { chainsToSay } from '../chains';
import { PICTURE_RULE, STRONG_PICTURE_SCORE } from '../picture-rule';
import { stampedOf } from '../stamped-photos';
import type { PlaceFact } from '../tour-orchestrator/insights';
import { roomForLines } from '../tour-orchestrator/line-room';
import type { NarrationResult, StandingScript } from '../tour-orchestrator/narration';
import { isStory } from '../tour-orchestrator/place-facts';
import { COMMUNITY_SEEDANCE_MAX_CLIPS } from '../tour-orchestrator/scheduler';
import {
  TELLING_MIN_NEAR,
  TELLING_NEAR_M,
  TELLING_REACH_M,
  type Telling,
  aboutPlace,
  isComplex,
  isInTown,
  isPrivateAmenity,
  mustKnow,
  namedTelling,
  tellingBrief,
  tellingForCommunity,
  tellingForNeighborhood,
  tellingHint,
  tellingPlaces,
  tellingSeconds,
  tellingStops,
  tellingVoice,
} from '../tour-orchestrator/telling';
import {
  PLACE_PICTURES,
  type ScriptAsk,
  TOLD_STILL_MAX_S,
  type ToldScript,
  fillLines,
  fillTold,
  filmPictures,
  keepStops,
  readScript,
  scriptPrompt,
  toldSeconds,
  toldShots,
  withoutPaperwork,
} from '../tour-orchestrator/told-script';
import { tourPoiSet } from '../tour-poi-set';
import { planCityFilm } from './city-plan';
import {
  FILM_SECONDS_MIN,
  MATERIAL_SECONDS_MAX,
  fitToSeconds,
  lengthBudget,
  materialSeconds,
  namedSeconds,
} from './film-length';
import { ownFactsOf } from './own-facts';
import {
  COMMERCIAL_BUCKETS,
  NEAR_TIER_M,
  SURROUNDING_POI_BUDGET,
  commercialAllowance,
  fillSurroundings,
  preferNearPois,
  surroundingCut,
  surroundingShotBudget,
  trimSurroundingShots,
  withoutChains,
} from './photos';
import { factsFor, factsOn } from './place-facts';
import { cityTablesOf, filmedAsCity, idColumnOf, poisTableOf } from './scope';
import { type RunRow, type TourDb, mustWrite, saveStep, setRunStatus } from './shared';
import { type LiveOpener, asFootage, computeFinalShots, madeClips, plannedShots } from './shots';
import { whereItSits } from './where-it-sits';

/**
 * `plan` step — the shot list, run AFTER the owner's photo review.
 *
 * Split out of `photos` on 2026-08-19 so the review gate above has something to
 * gate. Selection lives here rather than in `assemble` (owner 2026-08-17);
 * assemble only enqueues what this produced.
 */
/**
 * A re-plan after a storyboard send-back (phase1032): the shots the board
 * showed, in order, and the ones its reviewer marked. Every other shot stays
 * as it was seen; only the marked slots are filled again.
 */
export interface KeepBoard {
  shown: readonly string[];
  rejected: ReadonlySet<string>;
}

/**
 * The film's plan, and what it said when it refused, kept on the run as
 * `step_results.plan` (phase1192): a refusal was only printed, so thirteen
 * communities stood on the admin's list as "Stuck" with nothing to say that
 * they had no picture of their own.
 */
export async function runPlan(...args: Parameters<typeof planFilm>) {
  const [sb, run] = args;
  const result = await planFilm(...args);
  const refused =
    'error' in result && result.error ? { error: result.error, message: result.message } : null;
  if (refused || run.step_results.plan) await saveStep(sb, run, 'plan', refused);
  return result;
}

async function planFilm(
  sb: TourDb,
  run: RunRow,
  keep?: KeepBoard,
  /**
   * `keepLines`: a section showing the same photos as in the run's last plan
   * keeps its line and its recording (`standingLines`, phase1069.4). Always so
   * for a send-back.
   */
  opts: {
    keepLines?: boolean;
    grow?: boolean;
    /**
     * A told film given more pictures under its own lines (`fillFilm`,
     * phase1253): no line is written, so none is voiced again.
     */
    fill?: boolean;
    /**
     * Grow with these photos only (phase1069.8 — owner: 「对以前的片子增补哪些
     * 曾经被认为是拒绝的照片 但是在新规则和人工校准下是可以用的」): every shot
     * of the film stays, a rejected one too, for the reviewer to judge.
     */
    supplement?: ReadonlySet<string> | 'usable';
    /**
     * Shots to put back as they were cut (phase1069.14 — photos the owner
     * called usable again): each after its place's last shot, nothing moved.
     */
    restore?: ReadonlyArray<{ photo_id: string; duration_s: number }>;
    /**
     * THE TRIAL OF phase1347, not for main: which prompt writes a told film's
     * lines. `v7` is main's; `facts` gives it the community's Facts; `short`
     * gives the Facts to the short prompt (`slimPrompt`).
     */
    lines?: LinesTrial;
  } = {},
) {
  const photosStep = (run.step_results.photos ?? {}) as {
    results?: Record<string, unknown>;
    auto_tag?: unknown;
  };

  // A CITY FILM IS ITS SCRIPT (phase326). Everything below chooses photos for
  // a community film; a city film's photos are named, line by line, in the
  // city's profile, so its plan is that script timed — or an error naming the
  // lines whose photo the city does not hold.
  //
  // It leaves `poi_photos.status` alone: a city's verdicts are its own, on
  // `city_poi_photos` (phase343), and `planCityFilm` stamps the cut there.
  // An area's film (phase1262) is cut the same way, from its own tables.
  if (filmedAsCity(run.scope)) {
    // A send-back swaps each marked photo for another of its place in the
    // script itself (`swapCityPhotos`); the plan below then cuts that script.
    const swap = keep ? await keepCityShots(sb, run, keep) : undefined;
    const city = await planCityFilm(sb, run);
    const bgm = await chooseBgm(sb, run, city.shots);
    await saveStep(sb, run, 'photos', {
      ...photosStep,
      phase: 'done',
      cut_poi_ids: city.cutPoiIds,
      shots: city.shots,
      dropped: [],
      plan: { city_film: { seconds: city.seconds, warnings: city.narration.warnings } },
      ...(swap ? { kept: swap } : {}),
      narration: city.narration,
      bgm,
    });
    await setRunStatus(sb, run, 'tagging');
    return {
      ok: true,
      shots: city.shots.length,
      dropped: 0,
      approved: city.approved,
      unapproved: city.unapproved,
      plan: { seconds: city.seconds, warnings: city.narration.warnings },
      narration: { lines: city.narration.segments.length, voice: city.narration.voice },
      bgm,
      ...(swap ? { kept: swap } : {}),
    };
  }

  // The candidate set is the TOUR's POI set — what `resolve` picked for this
  // run, plus the links a person approved (the amenity ingest and the admin
  // panel both stamp 'approved'). NOT every non-rejected row in
  // `community_pois`.
  //
  // That table is two sets wearing one name: the Nearby button writes a
  // `candidate` row for 20 places per included type, so a single click leaves a
  // few hundred behind. Reading all of them put TEN POIs into Apremont -
  // Highcroft's fifteen-place cut that the photos step had never fetched,
  // enhanced, tagged or judged for — nine of the twenty-nine shots landed on
  // photos with no ai_tags and no ai_score at all, ordered by `created_at`
  // alone. One was Cornerstone Christian Academy, whose only TAGGED photo the
  // fair-housing filter had just dropped; three untagged ones took the slots it
  // vacated, and nothing had ever looked at them. Owner 2026-08-23: "the scope
  // of plan is only for photos from previous step, which is resolved photos and
  // manual fetched ones."
  //
  // `tourPoiIds` is that definition, already shared by the photos step, the tag
  // step and the review page — this was the last caller reading the raw table,
  // so all four now work on the same places. It is re-derived from
  // `resolve.resolved` on every call rather than replayed from a list an
  // earlier plan froze, which is what once left hand-approved photos
  // unreachable (owner 2026-08-20: "i ran 3 time, cost a lot for this test").
  //
  // Render and assembly need no equivalent change: both read the shot list this
  // step writes, so the scope reaches them through it.
  const resolveStep = run.step_results.resolve as
    | { resolved?: Array<{ place_id: string; score?: number }> }
    | undefined;
  const { ids: scopePoiIds, scoreByPoiId } = await tourPoiSet(
    sb,
    run.entity_id,
    resolveStep?.resolved,
    run.scope,
  );

  const { data: allLinks } = (await sb
    .from(poisTableOf(run.scope))
    .select('poi_id, intent_bucket, distance_m')
    .eq(idColumnOf(run.scope), run.entity_id)
    .neq('status', 'rejected')) as {
    data: Array<{ poi_id: string; intent_bucket: string | null; distance_m: number | null }> | null;
  };

  // Every photo behind every link, once. Three questions need it: which POIs in
  // scope actually have a photo to offer, which POIs the owner has ruled on by
  // hand, and which `approved` rows this plan has to stand down at the end.
  //
  // Chunked, because one `.in()` over every link is a URL a few hundred uuids
  // long and PostgREST sits behind an 8 KB header limit — the 1,000-uuid
  // `.in()` that forced the tour-index rewrite was 37 KB (2026-08-22).
  const linkPoiIds = [...new Set((allLinks ?? []).map((l) => l.poi_id))];
  type LinkedPhoto = {
    id: string;
    poi_id: string;
    status: string | null;
    ai_score: number | null;
    /** `ai_tags.picture_rule` — see `picture-rule.ts`. */
    picture_rule: number | null;
  };
  const linkedPhotos: LinkedPhoto[] = [];
  for (let i = 0; i < linkPoiIds.length; i += 100) {
    const { data: photoRows } = (await sb
      .from('poi_photos')
      .select('id, poi_id, status, ai_score, picture_rule:ai_tags->picture_rule')
      .in('poi_id', linkPoiIds.slice(i, i + 100))) as { data: LinkedPhoto[] | null };
    linkedPhotos.push(...(photoRows ?? []));
  }

  // A hand approval is a verdict on the PHOTO — it is fine to show — and
  // nothing more. It does not bring a place into a film, keep one there, or
  // seat it ahead of others (owner 2026-12-04: "the human approval is on poi /
  // photo level … it is not related to picking which photo to use in a
  // community"). Until phase661 `poi_photos.reviewed_by` did all three, which
  // is how Aberdeen's and Windward's approvals put Halcyon and Avalon into
  // Avensong's first cut; phase660 briefly scoped it per community instead.

  // ...and only the POIs with a photo to offer. A place with none contributes
  // no shots, so leaving it in spends one of the fifteen surrounding slots on
  // nothing.
  const hasPhotos = new Set(
    linkedPhotos.filter((p) => p.status !== 'rejected').map((p) => p.poi_id),
  );
  // A film grown with new places (`growShots`, phase1069.7 — owner: 「我的预期
  // 是大部分tour新增好的素材 而不是减少很多」) may take any place within seven
  // miles with a strong picture, not only what `resolve` picked: the places
  // the page after the film found, whose photos are fetched and judged.
  // `'usable'` (owner 2026-12-20: 「就一个：根据我们最新的标准和tag 照片能不能
  // 用一目了然 然后对之前的视频做一次补充就好」): the photos judged under the
  // latest rule and worth a film — `isStrongPicture`, not rejected.
  const supplement =
    opts.supplement === 'usable'
      ? new Set(
          linkedPhotos
            .filter(
              (p) =>
                p.status !== 'rejected' &&
                (p.picture_rule ?? 0) >= PICTURE_RULE &&
                (p.ai_score ?? 0) >= STRONG_PICTURE_SCORE,
            )
            .map((p) => p.id),
        )
      : opts.supplement;
  const growing = Boolean(
    (opts.grow || supplement) &&
      keep &&
      run.scope.kind === 'community' &&
      !(run.step_results.spotlight as { agent_film_id?: string } | undefined)?.agent_film_id,
  );
  const strongPlaces = new Set(
    growing
      ? linkedPhotos
          .filter(
            (p) =>
              p.status !== 'rejected' &&
              (supplement
                ? supplement.has(p.id)
                : (p.picture_rule ?? 0) >= PICTURE_RULE &&
                  (p.ai_score ?? 0) >= STRONG_PICTURE_SCORE),
          )
          .map((p) => p.poi_id)
      : [],
  );
  const links = (allLinks ?? []).filter(
    (l) =>
      hasPhotos.has(l.poi_id) &&
      (scopePoiIds.has(l.poi_id) ||
        (strongPlaces.has(l.poi_id) &&
          (l.distance_m ?? Number.POSITIVE_INFINITY) <= SEVEN_MILES_M)),
  );
  const resolvedPoiIds = [...new Set(links.map((l) => l.poi_id))];
  if (resolvedPoiIds.length === 0) {
    throw new Error(
      'no resolved or hand-picked POI has photos yet — run research, resolve and Fetch & Tag first',
    );
  }
  const bucketByPoiId = new Map<string, string>(
    links.map((l) => [l.poi_id, l.intent_bucket ?? 'other']),
  );

  // THE BUDGET, applied HERE so the owner's review counts toward it. Amenities
  // are the community's own and never compete; the surrounding places do.
  // A Spotlight's community act is its agent's own material (the Spotlight
  // design, phase435) — not the community's website, and not another agent's
  // upload: two agents filming one community each hold an approved place
  // there, and each film is its agent's own version.
  const spotlightId = (run.step_results.spotlight as { agent_film_id?: string } | undefined)
    ?.agent_film_id;
  let amenityIds = resolvedPoiIds.filter((id) => bucketByPoiId.get(id) === 'amenities');
  if (spotlightId) {
    const { data: own } = await sb
      .from('pois')
      .select('id')
      .eq('google_place_id', `percho:agent-film:${spotlightId}`)
      .maybeSingle();
    amenityIds = amenityIds.filter((id) => id === own?.id);
  }
  // Near places first, on every plan — see `preferNearPois`.
  const distanceByPoiId = new Map(links.map((l) => [l.poi_id, l.distance_m]));
  // A chain is said, not shown — see `withoutChains`.
  const nameByPoiId = new Map<string, string>();
  const outsideIds = resolvedPoiIds.filter((id) => bucketByPoiId.get(id) !== 'amenities');
  for (let i = 0; i < outsideIds.length; i += 100) {
    const { data: named } = await sb
      .from('pois')
      .select('id, display_name')
      .in('id', outsideIds.slice(i, i + 100));
    for (const row of named ?? []) nameByPoiId.set(row.id, row.display_name);
  }
  // An in-town neighborhood told by a day, a month or a walk (`telling.ts`): its
  // film is what can be reached on foot, the neighborhood being the act.
  let telling = run.scope.kind === 'community' ? namedTelling(run.step_results) : null;
  // No way named: one of the six is chosen for it (phase1175), on the Mac, where
  // the facts are looked up. An in-town neighborhood is told by what lies in
  // walking distance of it, and that is settled here, before the cut; which of
  // the other three a community gets is settled once its facts are in
  // (`tellFilm`), `neighbor` standing in till then.
  let picked: { key: Telling; why: string } | null = null;
  const choosing =
    !telling &&
    run.scope.kind === 'community' &&
    !spotlightId &&
    !keep &&
    !opts.keepLines &&
    !opts.fill &&
    !process.env.VERCEL;
  const city =
    choosing || (telling && !keep && !opts.fill) ? await cityTellings(sb, run.entity_id) : null;
  if (choosing) {
    const within = (metres: number) =>
      outsideIds.filter((id) => (distanceByPoiId.get(id) ?? Number.POSITIVE_INFINITY) <= metres);
    const walkable = within(TELLING_REACH_M);
    if (
      within(TELLING_NEAR_M).length >= TELLING_MIN_NEAR &&
      (await isPlainNeighborhood(sb, run.entity_id))
    ) {
      picked = tellingForNeighborhood({
        walkable: walkable.length,
        evenings: walkable.filter((id) =>
          ['dining', 'nightlife'].includes(bucketByPoiId.get(id) ?? ''),
        ).length,
        used: city?.used ?? {},
      });
      telling = picked.key;
    } else {
      telling = 'neighbor';
    }
  }
  const inTown = isInTown(telling);
  const notOurs = inTown ? await notTheNeighborhood(sb, amenityIds) : null;
  if (notOurs) amenityIds = amenityIds.filter((id) => !notOurs.places.has(id));
  const surrounding = preferNearPois({
    surrounding: withoutChains({
      surrounding: inTown
        ? outsideIds.filter(
            (id) => (distanceByPoiId.get(id) ?? Number.POSITIVE_INFINITY) <= TELLING_REACH_M,
          )
        : outsideIds,
      nameOf: (id) => nameByPoiId.get(id) ?? null,
    }),
    bucketOf: (id) => bucketByPoiId.get(id) ?? 'other',
    distanceOf: (id) => distanceByPoiId.get(id) ?? null,
  });
  const bucketOf = (id: string) => bucketByPoiId.get(id) ?? 'other';
  // Incumbents are the places in THIS community's last cut (phase660), not
  // every photo some other community's plan stamped `approved`.
  //
  // And only once there is a film (phase1063.19). The rule keeps what has been
  // reviewed and rendered from being re-shuffled; a plan that has only ever
  // been a board has neither. Old Town Suwanee's first board was planned while
  // PlayTown, Ippolito's and Everett's Music Barn had every photo rejected, so
  // far parks took their places — and when the owner took those photos back,
  // the nine incumbents still held every seat.
  const { data: cutBefore } = await sb
    .from('tour_assemblies')
    .select('id')
    .eq('community_id', run.entity_id)
    .eq('status', 'ready')
    .limit(1);
  const lastCut = new Set(
    cutBefore?.length || run.scope.kind !== 'community'
      ? plannedShots(run).map((sh) => sh.poi_id)
      : [],
  );
  // Photos this community has refused, and the shop allowance once the first
  // cut has shown it is needed. (Until phase1063.19 also every photo with
  // people up close — `showsPeople`; the owner wants those in.)
  const crowded = new Set<string>(keep?.rejected ?? []);
  for (const id of notOurs?.photos ?? []) crowded.add(id);
  // Supplementing, the pool offers a place's OTHER photos: the film's own are
  // already in it.
  if (supplement && growing) for (const id of keep?.shown ?? []) crowded.add(id);
  // This community's own verdicts (phase1032): a photo rejected here — a
  // board's send-back writes one — is never a candidate again. The shared
  // `poi_photos.status` stays the verdict for everywhere.
  {
    const { data: refused } = await sb
      .from('community_poi_photos')
      .select('poi_photo_id')
      .eq('community_id', run.entity_id)
      .eq('status', 'rejected');
    for (const r of refused ?? []) crowded.add(r.poi_photo_id);
  }
  let shopAllowance = Number.POSITIVE_INFINITY;
  // Places in a cut that gave it no shot, and the places a cut may hold — see
  // `fillSurroundings`.
  const barren = new Set<string>();
  // A length the owner named for this film — see `film-length.ts`.
  // Else the length its material asks for (`materialSeconds`): a community's
  // film only, and not an agent's Spotlight, which is cut from the agent's own.
  const strong = surrounding.filter((id) =>
    linkedPhotos.some(
      (p) =>
        p.poi_id === id &&
        p.status !== 'rejected' &&
        !crowded.has(p.id) &&
        (p.picture_rule ?? 0) >= PICTURE_RULE &&
        (p.ai_score ?? 0) >= STRONG_PICTURE_SCORE,
    ),
  );
  const seconds =
    namedSeconds(run.step_results) ??
    (run.scope.kind === 'community' && !spotlightId && !telling && (!keep || growing)
      ? materialSeconds({
          places: strong.filter((id) => !COMMERCIAL_BUCKETS.has(bucketOf(id))).length,
          shops: strong.filter((id) => COMMERCIAL_BUCKETS.has(bucketOf(id))).length,
        })
      : null);
  // Grown, the plan is a pool to take new places from, so it takes them all;
  // `growShots` keeps the film to its length.
  let placeBudget = growing
    ? surrounding.length
    : seconds
      ? lengthBudget(seconds, 0).places
      : telling
        ? surrounding.length
        : SURROUNDING_POI_BUDGET;
  // Made again from every candidate each time — see `surroundingCut`.
  // `resolve`'s own score, not `community_pois.ai_score` — nothing has ever
  // written that column, so this ranking was comparing nulls and the winner
  // was row order. See `tourPoiSet`.
  const cut = () => [
    ...amenityIds,
    ...surroundingCut({
      surrounding,
      bucketOf,
      distanceOf: (id) => distanceByPoiId.get(id) ?? null,
      scoreOf: (id) => scoreByPoiId.get(id) ?? 0,
      incumbents: lastCut,
      shown: (id) =>
        !barren.has(id) &&
        linkedPhotos.some((p) => p.poi_id === id && p.status !== 'rejected' && !crowded.has(p.id)),
      shopAllowance,
      budget: placeBudget,
    }),
  ];

  // A told film is offered places, the nearest and best first, till their
  // pictures would fill it one and a half times over: the writer has a choice
  // to make and the facts are looked up for no more places than that. No count
  // of places is a rule (`tellingPlaces`).
  if (telling && !growing && !seconds) {
    const strongOf = (id: string) =>
      linkedPhotos.filter(
        (p) =>
          p.poi_id === id &&
          p.status !== 'rejected' &&
          !crowded.has(p.id) &&
          (p.picture_rule ?? 0) >= PICTURE_RULE &&
          (p.ai_score ?? 0) >= STRONG_PICTURE_SCORE,
      ).length;
    placeBudget = tellingPlaces(
      surrounding.length,
      (n) => {
        placeBudget = n;
        return cut()
          .filter((id) => bucketOf(id) !== 'amenities')
          .reduce((sum, id) => sum + Math.min(PLACE_PICTURES, Math.max(1, strongOf(id))), 0);
      },
      Math.ceil(1.5 * filmPictures()),
    );
  }

  // The story this film tells (`story.ts`, phase673): which kinds of place it
  // reaches for first, and what the narration is about.
  const story = await storyFor(sb, run, links, amenityIds);
  const lead = story?.lead ?? [];

  const liveOpener = await liveOpenerOf(sb, run);
  // Google photos found to carry a stock photo's mark (`hasStampMark`).
  const stamped = new Set<string>();
  const compute = (ids: string[], roomy = false) =>
    computeFinalShots(
      sb,
      ids,
      bucketByPoiId,
      { scope: run.scope, id: run.entity_id },
      lead,
      liveOpener,
      crowded,
      stamped,
      roomy,
    );
  let cutPoiIds = cut();
  let computed = await compute(cutPoiIds);
  // Shops are a garnish, never the filler — see `commercialAllowance`. Known
  // only once the cut is: the allowance follows the film's other shots.
  {
    const cutShots = computed.shots as Array<{ bucket?: string | null }>;
    const count = (test: (b: string) => boolean) =>
      cutShots.filter((sh) => sh.bucket && sh.bucket !== 'amenities' && test(sh.bucket)).length;
    const allowed = commercialAllowance({
      ownShots: cutShots.filter((sh) => sh.bucket === 'amenities').length,
      otherShots: count((b) => !COMMERCIAL_BUCKETS.has(b)),
    });
    if (count((b) => COMMERCIAL_BUCKETS.has(b)) > allowed) {
      shopAllowance = allowed;
      cutPoiIds = cut();
      computed = await compute(cutPoiIds);
    }
  }
  // People up close leave the cut and the plan is made again without them;
  // the Curator tags a photo only once it is in a plan, so a replacement can
  // bring its own crowd — Ameris Bank Amphitheatre has a crowd in most of its
  // photos, and three passes ended on one of them in Harlow's plan. Until
  // none is found, eight passes at most.
  //
  // A Google photo in the cut is also looked at for a stock photo's mark
  // (phase1052) — only once it is in the cut, as the Curator's tags are, since
  // it means reading the file.
  //
  // And a cut short of its surroundings is filled (phase1055,
  // `fillSurroundings`): a place that gave no shot hands its slot on, and the
  // cut takes more places while there are any.
  for (let pass = 0; pass < 14; pass++) {
    const ids = (computed.shots as Array<{ photo_id?: string }>)
      .map((sh) => sh.photo_id)
      .filter((id): id is string => Boolean(id));
    const { data: tagged } = (await sb
      .from('poi_photos')
      .select('id, source, status, reviewed_by, ai_tags, curator_tags, storage_path')
      .in('id', ids)) as {
      data: Array<{
        id: string;
        source: string | null;
        status: string | null;
        reviewed_by: string | null;
        ai_tags: { description?: string; tags?: string[] } | null;
        curator_tags: unknown;
        storage_path: string | null;
      }> | null;
    };
    // Every Google photo, the owner's own approvals too (phase1060): the mark
    // is Homes.com's, a competitor's — 「如果是不要用 有竞争关系」.
    const marked = await stampedOf(
      sb,
      (tagged ?? []).filter((p) => p.source === 'google_places' && !stamped.has(p.id)),
    );
    for (const id of marked) stamped.add(id);
    if (marked.length === 0) {
      const cutShots = computed.shots as Array<{ poi_id?: string | null; bucket?: string | null }>;
      const fill = fillSurroundings({ shots: cutShots, cutPoiIds, bucketOf, placeBudget });
      if (!fill) break;
      for (const id of fill.barren) barren.add(id);
      placeBudget = fill.placeBudget;
      // Shops may fill what parks and schools leave (`commercialAllowance`).
      if (Number.isFinite(shopAllowance)) {
        const shops = (sh: { bucket?: string | null }) => COMMERCIAL_BUCKETS.has(sh.bucket ?? '');
        const around = cutShots.filter((sh) => sh.bucket !== 'amenities');
        shopAllowance = commercialAllowance({
          ownShots: cutShots.length - around.length,
          otherShots: around.filter((sh) => !shops(sh)).length,
        });
      }
      const next = cut();
      if (fill.barren.length === 0 && next.join() === cutPoiIds.join()) break;
    }
    cutPoiIds = cut();
    computed = await compute(cutPoiIds);
  }
  // The surroundings in balance with the community (`surroundingShotBudget`).
  // Not for a pool to grow a film from: `growShots` keeps that film's length.
  if (!growing && !telling) {
    const all = computed.shots as Array<{
      photo_id?: string;
      poi_id?: string | null;
      bucket?: string | null;
    }>;
    const own = all.filter((sh) => sh.bucket === 'amenities').length;
    // What the owner approved by hand is the last to be trimmed.
    const { data: byHand } = await sb
      .from('poi_photos')
      .select('id')
      .in(
        'id',
        all.map((sh) => sh.photo_id).filter((id): id is string => Boolean(id)),
      )
      .eq('status', 'approved')
      .not('reviewed_by', 'is', null);
    const approved = new Set((byHand ?? []).map((r) => r.id as string));
    computed = {
      ...computed,
      shots: trimSurroundingShots(
        all,
        seconds ? lengthBudget(seconds, own).surroundingShots : surroundingShotBudget(own),
        (sh) => approved.has(sh.photo_id ?? ''),
        (sh) => distanceByPoiId.get(sh.poi_id ?? '') ?? null,
      ),
    };
    if (seconds) {
      computed = {
        ...computed,
        shots: fitToSeconds(
          computed.shots as Array<{ duration_s: number; engine?: string | null }>,
          seconds,
        ),
      };
    }
  }
  // A told film's writer, and a send-back of one, choose among every strong
  // picture of the same places.
  // And a film being filled, among every strong picture of the places it shows.
  if (telling && opts.fill) {
    cutPoiIds = [...new Set([...cutPoiIds, ...plannedShots(run).map((sh) => sh.poi_id)])];
  }
  if (telling) computed = await compute(cutPoiIds, true);
  // A walk is told in minutes by the streets, so it is ordered by them too.
  const walk =
    telling === 'on-foot'
      ? await walkFromCentre(
          sb,
          run,
          (computed.shots as Array<{ poi_id?: string | null }>).map((sh) => sh.poi_id ?? ''),
        )
      : null;
  // No film without the community in it (owner 2026-11-22). The rule was the
  // batch's to remember and nothing enforced it: Halcyon Garden Homes' own
  // shots were a shopping centre's page banners, and with those gone the cut
  // would have been 24 nearby storefronts under the community's name
  // (phase530). Stops before narration is written or a clip rendered —
  // unless the owner let the community go on show without it (phase1068,
  // 2026-12-19: 「没有社区内容也上线 但是内部我们要标记track」); /review tags
  // and lists those as still waiting for footage.
  const ownShotsOf = () =>
    (computed.shots as Array<{ bucket?: string | null }>).filter((sh) => sh.bucket === 'amenities')
      .length;
  const withoutFootage = async () => {
    if (inTown) {
      const near = new Set(
        (computed.shots as Array<{ poi_id?: string | null }>)
          .map((sh) => sh.poi_id ?? '')
          .filter((id) => (distanceByPoiId.get(id) ?? Number.POSITIVE_INFINITY) <= TELLING_NEAR_M),
      );
      if (near.size < TELLING_MIN_NEAR) {
        return {
          error: 'no_community_footage',
          message: `only ${near.size} place(s) shown within half a mile — the neighborhood itself is not in the film`,
        };
      }
    } else if (ownShotsOf() === 0 && !(await filmWithoutOwnFootage(sb, run.entity_id))) {
      return {
        error: 'no_community_footage',
        message:
          'no shot from the community itself — every photo of its own places was dropped, FMLS listing galleries included (run the `listings` step if it has not run); find footage of the community before filming it',
      };
    }
    return null;
  };
  // Asked before the facts are searched for, which is what a plan costs, and
  // again of the shots the script kept.
  const nothingOfIt = telling && !keep ? await withoutFootage() : null;
  if (nothingOfIt) return nothingOfIt;

  // Told from facts, the script comes first and the shots are cut to it
  // (`told-script.ts`, phase1146).
  let told: Awaited<ReturnType<typeof tellFilm>> | undefined;
  if (telling && opts.fill) {
    const filled = await fillFilm(sb, run, {
      telling,
      walk,
      pool: computed.shots as unknown as PoolShot[],
      distanceByPoiId,
      seconds,
    });
    if ('error' in filled) return filled;
    computed = { ...computed, shots: filled.shots };
    cutPoiIds = [...new Set(filled.shots.map((sh) => sh.poi_id ?? ''))].filter(Boolean);
  } else if (telling && !keep) {
    try {
      told = await tellFilm(sb, run, {
        telling,
        walk,
        pool: computed.shots as unknown as PoolShot[],
        distanceByPoiId,
        seconds,
        open: choosing && !picked,
        city,
        lines: opts.lines ?? 'v7',
      });
    } catch (err) {
      return {
        error: 'narration_failed',
        message: `the film could not be told (${(err as Error).message.slice(-300)}) — plan again`,
      };
    }
    if (told.telling) {
      picked = told.telling;
      telling = picked.key;
    }
    computed = { ...computed, shots: told.shots };
    cutPoiIds = [...new Set(told.shots.map((sh) => sh.poi_id ?? ''))].filter(Boolean);
  }
  // A send-back keeps the board it answers (phase1032): the shots shown stay
  // where they were, the marked ones take the fresh plan's nearest match.
  let kept:
    | { replaced: number[]; emptied: number[]; added?: number[]; restored?: number[] }
    | undefined;
  if (keep) {
    const shown = plannedShots(run) as unknown as Array<{ photo_id: string }>;
    if (shown.map((sh) => sh.photo_id).join() !== keep.shown.join()) {
      return {
        error: 'board_changed',
        message: 'the plan is no longer the one the board showed — open a new board for it',
      };
    }
    const out = keepShots(
      shown as Array<{ photo_id: string; poi_id?: string | null; bucket?: string | null }>,
      keep.rejected,
      computed.shots as Array<{ photo_id: string }>,
      COMMUNITY_SEEDANCE_MAX_CLIPS,
    );
    // Grown with the new places the fresh plan found, within the length its
    // material asks for (`growShots`) — and to a minute at least: a film cut
    // short by its rejections is filled before anything else.
    const grown = growing
      ? growShots(
          out.shots as Array<{ photo_id: string; duration_s: number }>,
          computed.shots as Array<{ photo_id: string; duration_s: number }>,
          supplement ? MATERIAL_SECONDS_MAX : Math.max(seconds ?? 0, FILM_SECONDS_MIN),
          TOUR_XFADE_S,
          (b) => COMMERCIAL_BUCKETS.has(b),
          (id) => distanceByPoiId.get(id) ?? Number.POSITIVE_INFINITY,
          supplement ? (id) => supplement.has(id) : undefined,
        )
      : null;
    let shots = grown ? grown.shots : out.shots;
    const back = opts.restore?.length
      ? growShots(
          shots as Array<{ photo_id: string; duration_s: number }>,
          opts.restore as Array<{ photo_id: string; duration_s: number }>,
          Number.POSITIVE_INFINITY,
          TOUR_XFADE_S,
          () => false,
          undefined,
          () => true,
        )
      : null;
    if (back) shots = back.shots;
    if (telling) shots = keepStops(shown, shots);
    computed = { ...computed, shots };
    cutPoiIds = [
      ...new Set(shots.map((sh) => (sh as { poi_id?: string | null }).poi_id ?? '')),
    ].filter(Boolean);
    kept = {
      replaced: out.replaced,
      emptied: out.emptied,
      ...(grown ? { added: grown.added } : {}),
      ...(back ? { restored: back.added } : {}),
    };
  }
  const { dropped, plan } = computed;

  const ownShots = ownShotsOf();
  const without = await withoutFootage();
  if (without) return without;

  // An agent's video plays as itself (phase457): the shots whose photo is a
  // video's frame take the `footage` engine — see `asFootage`.
  const shotIds = (computed.shots as Array<{ photo_id?: string }>)
    .map((sh) => sh.photo_id)
    .filter((id): id is string => Boolean(id));
  const footageS = new Map<string, number>();
  for (let i = 0; i < shotIds.length; i += 100) {
    const { data: rows } = await sb
      .from('poi_photos')
      .select('id, footage')
      .in('id', shotIds.slice(i, i + 100))
      .not('footage', 'is', null);
    for (const r of rows ?? []) {
      const d = Number((r.footage as { duration_s?: unknown } | null)?.duration_s);
      if (Number.isFinite(d) && d > 0) footageS.set(r.id, d);
    }
  }
  const plannedCut = asFootage(computed.shots as Array<{ photo_id: string }>, footageS);

  // NARRATION — written here, because the cut only exists here.
  //
  // It used to be written against the film's total runtime, which meant
  // nothing tied a sentence to a shot and the error compounded: on the last
  // Aberdeen cut the narration named Halcyon 4.6s early and was 28.7s ahead by
  // the closing Publix shot, talking about groceries over a park. Anchored to
  // the shot list instead, each line is spoken over the clips it describes.
  //
  // Text only. Synthesis and placement belong to the worker, which is the only
  // place the real timeline is known — see `NarrationSection.startClip`.
  const narration =
    told?.narration ??
    (await writeNarration(
      sb,
      run,
      plannedCut,
      telling ? { telling, walk } : (story?.brief ?? null),
      keep || opts.keepLines || opts.fill
        ? (await import('../tour-orchestrator/narration')).standingScriptOf(run.step_results.photos)
        : undefined,
    ));
  // A failed call used to leave the previous cut's script in place, marked ok
  // (phase825: Hemingway re-planned to 20 shots under a script written for
  // 17). A script belongs to its cut: with no fresh one the plan stops, and
  // nothing is saved. Nor does a first plan go on without one (phase1139:
  // Legacy Park reached /review with no line written).
  if (!narration.ok || 'stale' in narration) {
    return {
      error: 'narration_failed',
      message: `the narration could not be written (${String(narration.error).slice(0, 200)}) — plan again`,
    };
  }
  // Each line's shots are given the time its words need, so the worker never
  // has to push a line later or drop the last one (`roomForLines`, phase841).
  const shots = roomForLines(
    plannedCut as Array<{ duration_s: number; engine?: string | null }>,
    (narration.segments ?? []) as Array<{ text?: string; startClip?: number; endClip?: number }>,
    telling ? TOLD_STILL_MAX_S : undefined,
  );

  // THE MUSIC, chosen here rather than rolled by the worker.
  //
  // `pick_bgm()` took a uniform random pick from a folder, which is how the
  // loudest and most dynamic track in the library ended up under the first
  // narrated cut (owner: "the background music is too big"). Deciding in the
  // plan puts it beside every other decision about the film and makes it
  // reviewable before anything renders — owner 2026-08-20: "planner to
  // decide".
  // A film that only gains pictures keeps its music.
  const bgm =
    (opts.fill && (photosStep as { bgm?: Awaited<ReturnType<typeof chooseBgm>> }).bgm) ||
    (await chooseBgm(sb, run, shots));

  // NO reframing is queued here. Owner 2026-09-03, after Windward's plan queued
  // 16 outpaints in a single step: "never reframe automatically" — the function
  // stays, the automatic trigger does not. A reframe is now only ever started by
  // the Reframe button in the admin photo table (`requeueOutpaint`).
  //
  // Two behaviours went with it, deliberately. A badly framed photo in the cut
  // is centre-cropped again, as it was before phase71. And an undersized photo
  // is no longer rescued into eligibility — it stays out of the cut until
  // someone reframes it by hand, which is the loop phase73.23 automated away.

  // `approved` = in the cut. Stamped HERE, because this is where the cut is
  // decided — owner 2026-08-19: "approved can not be 82!!… they should already
  // be approved" of the photos in the video. Anything previously approved that
  // this plan did not pick goes back to 'pending': still usable, no longer in
  // the film. Rejected rows are never touched; that verdict is the review's.
  const chosen = new Set(
    (shots as Array<{ photo_id?: string }>).map((sh) => sh.photo_id).filter(Boolean) as string[],
  );
  //
  // Read across EVERY link, not only the POIs in this cut. Narrowing the cut to
  // the tour's own POI set (see the top of this step) strands rows an earlier,
  // wider plan stamped 'approved' — nine of them on Apremont - Highcroft — and
  // a photo claiming to be in the cut of a film that has never heard of its POI
  // is the very lie this stamp exists to prevent.
  // A rejected photo a film keeps — a send-back's other shots, or one kept for
  // the reviewer's call (phase1069.8) — stays rejected: until phase1069.9 this
  // stamped it `approved` and undid the reviewer's "the photo itself" (eleven
  // photos, 2026-12-20).
  //
  // A trial's run is no film (`cityTellings`): its cut stamps nothing, and the
  // film's own photos keep what its own plan said of them.
  const stamps = !run.step_results.trial;
  const promote = linkedPhotos
    .filter((r) => stamps && chosen.has(r.id) && r.status !== 'approved' && r.status !== 'rejected')
    .map((r) => r.id);
  const demote = linkedPhotos
    .filter((r) => stamps && !chosen.has(r.id) && r.status === 'approved')
    .map((r) => r.id);
  // Chunked for the same 8 KB header limit as the read above: `demote` is now
  // community-wide, so it is no longer bounded by one cut's worth of photos.
  for (let i = 0; i < promote.length; i += 100) {
    const batch = promote.slice(i, i + 100);
    await mustWrite(
      `approve ${batch.length} photo(s) in the cut`,
      sb.from('poi_photos').update({ status: 'approved' }).in('id', batch),
    );
  }
  for (let i = 0; i < demote.length; i += 100) {
    const batch = demote.slice(i, i + 100);
    await mustWrite(
      `un-approve ${batch.length} photo(s) no longer in the cut`,
      sb.from('poi_photos').update({ status: 'pending' }).in('id', batch),
    );
  }

  await saveStep(sb, run, 'photos', {
    ...photosStep,
    phase: 'done',
    cut_poi_ids: cutPoiIds,
    ...(telling
      ? {
          story: {
            key: telling,
            why: picked?.why ?? 'named for this film',
            ...(told?.theme ? { theme: told.theme } : {}),
          },
        }
      : story
        ? { story: { key: story.key, why: story.why } }
        : {}),
    shots,
    dropped,
    plan,
    narration,
    bgm,
    ...(kept ? { kept } : {}),
  });
  if (picked) await saveStep(sb, run, 'telling', { ...picked, chosen: true });
  await setRunStatus(sb, run, 'tagging');
  return {
    ok: true,
    ...(telling
      ? { told: { key: telling, why: picked?.why ?? 'named', theme: told?.theme ?? null } }
      : {}),
    shots: shots.length,
    dropped: dropped.length,
    approved: promote.length,
    unapproved: demote.length,
    ownShots,
    plan,
    narration: {
      lines: narration.segments.length,
      voice: narration.voice,
      error: narration.error,
      ...(narration.kept ? { kept: narration.kept } : {}),
    },
    bgm,
  };
}

/**
 * The track this film will play, or null to leave the choice to the worker.
 *
 * Reads the library straight from Storage and its review state from the
 * sidecar, so only tracks a human approved are candidates — the same rule the
 * worker's sync applies, checked here because this is where the decision now
 * happens. Returning null is a real outcome, not a failure: an empty library
 * or an unreachable bucket should fall back to the worker's own pick rather
 * than produce a silent film.
 */
export async function chooseBgm(
  sb: TourDb,
  run: RunRow,
  shots: unknown[],
  /** The films' music, when the caller holds it already — else it is read. */
  films?: readonly FilmMusic[],
) {
  try {
    const [
      { selectBgm, paletteForCommunity, musicSwitchAt },
      { placeKey, readFilmMusic, shippedTrack, tracksInUse },
      { stylesForPlace },
      { readBgmState },
      { BGM_BUCKET, BGM_VIBES, barredTracks },
    ] = await Promise.all([
      import('@/lib/bgm/select'),
      import('@/lib/bgm/in-use'),
      import('@/lib/bgm/styles'),
      import('@/lib/bgm/state-store'),
      import('@/lib/bgm/storage'),
    ]);
    type Candidate = Parameters<typeof selectBgm>[0]['candidates'][number];
    const state = await readBgmState();
    const blocked = barredTracks(state);
    const lengths = state.seconds ?? {};

    const candidates: Candidate[] = [];
    for (const vibe of BGM_VIBES) {
      const { data } = await sb.storage.from(BGM_BUCKET).list(vibe, { limit: 1000 });
      for (const obj of data ?? []) {
        if (!/\.mp3$/i.test(obj.name)) continue;
        const path = `${vibe}/${obj.name}`;
        if (blocked.has(path)) continue;
        const seconds = lengths[path];
        candidates.push({
          path,
          meta: state.meta?.[path],
          ...(seconds !== undefined ? { seconds } : {}),
        });
      }
    }
    if (candidates.length === 0) return null;

    // Counts and distance, not a set of names: the pipeline forces bucket
    // variety, so which buckets EXIST says almost nothing.
    const bucketCounts: Record<string, number> = {};
    for (const sh of shots as Array<{ bucket?: string | null }>) {
      const b = sh.bucket ?? 'other';
      bucketCounts[b] = (bucketCounts[b] ?? 0) + 1;
    }
    const { data: links } = await sb
      .from(poisTableOf(run.scope))
      .select('distance_m')
      .eq(idColumnOf(run.scope), run.entity_id)
      .not('distance_m', 'is', null);
    const miles = (links ?? []).map((l) => (l.distance_m as number) / 1609).sort((a, b) => a - b);
    const medianMiles = miles.length > 0 ? (miles[Math.floor(miles.length / 2)] ?? null) : null;
    const vibe = paletteForCommunity({ bucketCounts, medianMiles });

    // How long the film will run: the clips joined by their crossfades, plus
    // the end card. A shorter track would loop (phase366.25).
    const clipSeconds = (shots as Array<{ duration_s?: number }>).map((sh) => sh.duration_s ?? 0);
    const filmSeconds =
      clipSeconds.reduce((a, b) => a + b, 0) -
      TOUR_XFADE_S * Math.max(0, clipSeconds.length - 1) +
      TOUR_END_CARD_S;

    // What this film last went out with, and what the others have. Keeping the
    // first is what makes the choice stable: the seed only picks an index, so
    // growing the library moves every index and a re-render would come back
    // with music nobody reviewed.
    //
    // City films and neighbourhood films are counted together (phase366.25):
    // they play in the same deck. So are the plans not rendered yet, and a
    // city film's second track (phase1276, `lib/bgm/in-use.ts`).
    const music = films ?? (await readFilmMusic(sb));
    const entity = `${run.scope.kind} ${run.entity_id}`;
    const cityLike = filmedAsCity(run.scope);
    const { data: where } = (await (cityLike
      ? sb.from(cityTablesOf(run.scope).place).select('city:name, state').eq('id', run.entity_id)
      : sb
          .from('communities')
          .select('name, city, state, homes:profile->homeFacts, age:profile->age')
          .eq('id', run.entity_id)
    ).maybeSingle()) as {
      data: {
        name?: string;
        city: string | null;
        state: string | null;
        homes?: { built?: { mid?: number }; lotAcres?: { mid?: number } } | null;
        age?: unknown;
      } | null;
    };
    const { usage, near } = tracksInUse(music, {
      entity,
      place: placeKey(where?.city, where?.state),
    });
    const incumbent = shippedTrack(music, entity);
    // A city is every kind of place at once: its styles only take turns.
    const shown = shots as Array<{ home?: boolean; bucket?: string | null; poi_name?: string }>;
    const isOwn = (sh: (typeof shown)[number]) => sh.home === true || sh.bucket === 'amenities';
    const names = (list: typeof shown) => list.map((sh) => sh.poi_name ?? '');
    const styles = cityLike
      ? []
      : stylesForPlace({
          own: [where?.name ?? '', ...names(shown.filter(isOwn))],
          around: names(shown.filter((sh) => !isOwn(sh))),
          built: where?.homes?.built?.mid ?? null,
          lotAcres: where?.homes?.lotAcres?.mid ?? null,
          ageRule: Boolean(where?.age),
          onFoot: medianMiles !== null && medianMiles <= 1,
        });

    // A city film longer than any one track of its choice plays two, changing
    // at a chapter (phase868) — so the newer, shorter tracks are in its choice.
    if (cityLike) {
      const first = selectBgm({
        candidates,
        vibe,
        role: 'bed',
        seed: run.entity_id,
        incumbent,
        usage,
        near,
        styles,
      });
      if (first?.seconds !== undefined && first.seconds < filmSeconds) {
        const second = selectBgm({
          candidates: candidates.filter(
            (c) => c.path !== first.path && c.path.split('/')[0] === first.path.split('/')[0],
          ),
          vibe,
          role: 'bed',
          seed: `${run.entity_id}:2`,
          usage,
          near,
          styles,
        });
        const boundaries: number[] = [];
        let at = 0;
        let prev: string | null = null;
        for (const sh of shots as Array<{ bucket?: string | null; duration_s?: number }>) {
          if (prev !== null && sh.bucket !== prev) boundaries.push(at);
          prev = sh.bucket ?? null;
          at += (sh.duration_s ?? 0) - TOUR_XFADE_S;
        }
        const switchAt =
          second?.seconds !== undefined
            ? musicSwitchAt(boundaries, first.seconds, second.seconds, filmSeconds)
            : null;
        if (second && switchAt !== null) {
          return {
            path: first.path,
            title: first.meta?.title ?? null,
            vibe,
            role: 'bed' as const,
            next: { path: second.path, title: second.meta?.title ?? null, at_s: switchAt },
          };
        }
      }
    }

    // 'bed' always: this film is narrated, and a track that surges fights the
    // voice however well it suits the place.
    const picked = selectBgm({
      candidates,
      vibe,
      role: 'bed',
      seed: run.entity_id,
      incumbent,
      usage,
      near,
      styles,
      minSeconds: filmSeconds,
    });
    if (!picked) return null;
    return { path: picked.path, title: picked.meta?.title ?? null, vibe, role: 'bed' as const };
  } catch (e) {
    console.warn(`music not chosen, left to the worker: ${e instanceof Error ? e.message : e}`);
    return null;
  }
}

/**
 * The narration for this cut, or an empty script if the call fails.
 *
 * Never throws: the tour shipped with music alone until this week, so losing
 * narration is a downgrade, while a plan step that dies on a text-generation
 * call after paying for Curator is a regression. The reason is kept on the
 * step result so the admin table can say why the column is empty.
 */
/** Schools within this of the community are said when the film cannot show them. */
const UNSEEN_SCHOOL_RADIUS_M = SEVEN_MILES_M;

async function writeNarration(
  sb: TourDb,
  run: RunRow,
  shots: unknown[],
  /** The story's brief — or an in-town film's telling, briefed here once its places are known. */
  told: string | null | { telling: Telling; walk: Map<string, number> | null } = null,
  standing?: StandingScript,
) {
  const telling = told && typeof told === 'object' ? told.telling : null;
  const { runNarration } = await import('../tour-orchestrator/narration');
  // A city (phase318) has no `city` or `narration_voice` column — its name is
  // the city, and the voice falls back to the seeded pick.
  const { data: community } = (await (filmedAsCity(run.scope)
    ? sb.from(cityTablesOf(run.scope).place).select('name, state').eq('id', run.entity_id)
    : sb.from('communities').select('name, city, state, narration_voice').eq('id', run.entity_id)
  ).maybeSingle()) as {
    data: {
      name: string;
      city?: string | null;
      state: string | null;
      narration_voice?: string | null;
    } | null;
  };

  // `narrative_angle` is the research step's one-line read on the place. It has
  // been written on every run since research shipped and consumed by nothing;
  // it is what stops every community opening the same way.
  const agents = (
    run.step_results.agent_research as { agents?: Record<string, unknown> } | undefined
  )?.agents;
  const narrativeAngle =
    Object.values((agents ?? {}) as Record<string, { parsed?: { narrative_angle?: unknown } }>)
      .map((a) => a?.parsed?.narrative_angle)
      .find((v): v is string => typeof v === 'string' && v.length > 0) ?? null;

  // What we know about each place beyond its name. Without this the model can
  // only caption the picture, which is exactly what it did (owner 2026-08-21:
  // "the narrative is just talking about the pics").
  const poiIds = [
    ...new Set(
      (shots as Array<{ poi_id?: string }>).map((sh) => sh.poi_id).filter(Boolean) as string[],
    ),
  ];
  const facts: Record<string, PlaceFact> = {};
  if (poiIds.length > 0) {
    const { data: links } = await sb
      .from(poisTableOf(run.scope))
      .select(
        'poi_id, distance_m, intent_bucket, poi:pois(display_name, primary_type, rating, user_ratings_total)',
      )
      .eq(idColumnOf(run.scope), run.entity_id)
      .in('poi_id', poiIds);
    for (const l of links ?? []) {
      const poi = l.poi as unknown as {
        display_name?: string;
        primary_type?: string | null;
        rating?: number | null;
        user_ratings_total?: number | null;
      } | null;
      facts[l.poi_id as string] = {
        name: poi?.display_name ?? '',
        kind: poi?.primary_type ?? null,
        bucket: (l.intent_bucket as string) ?? 'other',
        miles: l.distance_m == null ? null : (l.distance_m as number) / 1609,
        rating: poi?.rating ?? null,
        reviews: poi?.user_ratings_total ?? null,
      };
    }
    // What each place's shots actually show — the tagger's one-line
    // description — so a line can be about the picture instead of invented.
    const shotList = shots as Array<{ poi_id?: string; photo_id?: string }>;
    const photoIds = shotList.map((sh) => sh.photo_id).filter(Boolean) as string[];
    const { data: described } = (await sb
      .from('poi_photos')
      .select('id, ai_tags')
      .in('id', photoIds)) as {
      data: Array<{ id: string; ai_tags: { description?: string } | null }> | null;
    };
    const descById = new Map((described ?? []).map((p) => [p.id, p.ai_tags?.description ?? '']));
    for (const sh of shotList) {
      const fact = sh.poi_id ? facts[sh.poi_id] : undefined;
      const desc = sh.photo_id ? descById.get(sh.photo_id)?.trim() : '';
      if (fact && desc) fact.seen = [...(fact.seen ?? []), desc.slice(0, 160)];
    }
  }

  let story = typeof told === 'string' ? told : null;
  if (telling) {
    const known = researchedWhy(agents);
    const walk = typeof told === 'object' ? told?.walk : null;
    story = tellingBrief(
      telling,
      poiIds.flatMap((id) => {
        const minutes = walk?.get(id);
        const name = facts[id]?.name;
        return minutes && name ? [{ name, minutes }] : [];
      }),
    );
    // The line is about being there: no miles to recite (`telling.ts`).
    for (const f of Object.values(facts)) {
      f.miles = null;
    }
    // A place new to a told film is told from what is known of it.
    const looked = factsOn(run.step_results)?.places ?? {};
    for (const [id, f] of Object.entries(facts)) {
      f.knownFor =
        looked[id]?.facts.map((x) => x.fact).join(' ') || (known.get(placeKey(f.name)) ?? null);
    }
  }

  // Schools the film has no picture of are said instead (phase837).
  const unseenSchools = filmedAsCity(run.scope)
    ? []
    : await unseenSchoolsOf(sb, run.entity_id, poiIds);

  // The chains nearby are said in a clause, never shown (phase1065,
  // `withoutChains`).
  // Not in a telling: "tacos, with errands close at Publix and Ross" is not a day.
  const unseenChains =
    filmedAsCity(run.scope) || telling ? [] : await chainsNear(sb, run.entity_id);

  const fresh = await runNarration(
    shots as Array<{
      bucket?: string | null;
      poi_name?: string | null;
      poi_id?: string | null;
      photo_id?: string | null;
      duration_s: number;
    }>,
    {
      communityName: community?.name ?? `this ${run.scope.kind}`,
      placeKind: filmedAsCity(run.scope) ? 'city' : 'community',
      // A city is its own name; "Suwanee, Suwanee, GA" helps nobody.
      city: filmedAsCity(run.scope) ? null : (community?.city ?? null),
      state: community?.state ?? null,
      narrativeAngle,
      story,
      ...(telling ? { byPlace: true } : {}),
      seed: run.entity_id,
      voiceOverride: community?.narration_voice ?? null,
      ...(unseenSchools.length ? { unseenSchools } : {}),
      ...(unseenChains.length ? { unseenChains } : {}),
      facts,
    },
    standing,
  );

  // A FAILED RUN MUST NOT ERASE A GOOD SCRIPT.
  //
  // The generator retries, but it can still come back empty, and this used to
  // save whatever it returned — so one bad reply replaced a working narration
  // with nothing, and the next assembly shipped a silent film without anything
  // going red. Keep the old script and carry the error alongside it, so the
  // admin says what happened and the film still speaks.
  const previous = (run.step_results.photos as { narration?: { segments?: unknown[] } } | undefined)
    ?.narration;
  if (!fresh.ok && (previous?.segments?.length ?? 0) > 0) {
    return { ...previous, error: fresh.error, stale: true } as typeof fresh & { stale: true };
  }
  // At least one line was written now, not kept from the cut before (phase1310).
  // Which model wrote them is the narration's own to say; the stamp leaves it out.
  if (fresh.ok && fresh.segments.length > (fresh.kept ?? 0))
    await stamp(sb, { ...stampOf(run), model: null }, ['lines.narration']);
  return fresh;
}

/** Whose content a run's stamp is of, for the lines the script writer (`scripted`) wrote. */
export const stampOf = (run: RunRow) => ({
  level: run.scope.kind,
  placeId: run.entity_id,
  runId: run.id,
  model: RESEARCH_CODEX_MODEL,
});

export interface CityTellings {
  /** Films of the same city by telling. */
  used: Record<string, number>;
  /** How a few of them begin and end. */
  heard: string[];
}

/**
 * The told films of a community's city, other than its own: a telling is
 * chosen against what they use, and a script is written clear of how they
 * begin and end. A trial's run is no film.
 */
export async function cityTellings(sb: TourDb, communityId: string): Promise<CityTellings> {
  const out: CityTellings = { used: {}, heard: [] };
  const { data: own } = await sb
    .from('communities')
    .select('city, state')
    .eq('id', communityId)
    .maybeSingle();
  if (!own?.city) return out;
  const { data: runs } = (await sb
    .from('community_tour_runs')
    .select(
      'community_id, key:step_results->telling->>key, trial:step_results->trial, segments:step_results->photos->narration->segments, communities!inner(city, state)',
    )
    .eq('communities.city', own.city)
    .eq('communities.state', own.state ?? '')
    .neq('community_id', communityId)
    .not('step_results->telling', 'is', null)
    .order('created_at', { ascending: false })
    .limit(200)) as unknown as {
    data: Array<{
      community_id: string;
      key: string | null;
      trial: unknown;
      segments: Array<{ text?: string }> | null;
    }> | null;
  };
  const seen = new Set<string>();
  for (const r of runs ?? []) {
    if (seen.has(r.community_id) || r.trial || !r.key || !r.segments?.length) continue;
    seen.add(r.community_id);
    out.used[r.key] = (out.used[r.key] ?? 0) + 1;
    if (out.heard.length < 12) {
      const first = r.segments[0]?.text?.split(/(?<=[.!?])\s+/)[0];
      const last = r.segments.at(-1)?.text;
      if (first) out.heard.push(`begins: "${first}"`);
      if (last) out.heard.push(`ends: "${last}"`);
    }
  }
  return out;
}

/** An in-town neighborhood, by the film targets' own reading of it (`fmls-stats/targets.ts`). */
async function isPlainNeighborhood(sb: TourDb, communityId: string): Promise<boolean> {
  const { data } = await sb
    .from('film_targets')
    .select('form')
    .eq('community_id', communityId)
    .limit(1);
  return data?.[0]?.form === 'plain';
}

/** The everyday chains near a community, by brand (`chainsToSay`). */
export async function chainsNear(sb: TourDb, communityId: string) {
  const { data: near } = (await sb
    .from('community_pois')
    .select('distance_m, poi:pois(display_name)')
    .eq('community_id', communityId)
    .neq('status', 'rejected')
    .neq('intent_bucket', 'amenities')
    .lte('distance_m', NEAR_TIER_M)) as {
    data: Array<{
      distance_m: number | null;
      poi: { display_name: string | null } | null;
    }> | null;
  };
  return chainsToSay(
    (near ?? []).flatMap((l) =>
      l.poi?.display_name ? [{ name: l.poi.display_name, distance_m: l.distance_m }] : [],
    ),
    NEAR_TIER_M,
  );
}

/** A school a buyer asks after; the bucket holds nurseries, tutors and a diving shop too. */
const GRADE_SCHOOL = /\b(elementary|primary|intermediate|middle|high)\b/i;
/** Gwinnett's GIVE Centers, "Give West High School" on Google: where pupils are sent, not zoned (phase1209). */
const SENT_TO_SCHOOL = /\b(give (center|east|west)|alternative)\b/i;
/** A school a film may name as nearby. PURE. */
export const isNamedSchool = (name: string): boolean =>
  GRADE_SCHOOL.test(name) && !SENT_TO_SCHOOL.test(name);

/** The nearest schools, three at most, that no shot shows. */
export async function unseenSchoolsOf(sb: TourDb, communityId: string, shown: readonly string[]) {
  const out: Array<{ name: string; miles: number }> = [];
  const { data: schools } = (await sb
    .from('community_pois')
    .select('poi_id, distance_m, poi:pois(display_name)')
    .eq('community_id', communityId)
    .eq('intent_bucket', 'schools')
    .lte('distance_m', UNSEEN_SCHOOL_RADIUS_M)
    .order('distance_m', { ascending: true })) as {
    data: Array<{
      poi_id: string;
      distance_m: number;
      poi: { display_name: string | null } | null;
    }> | null;
  };
  for (const s of schools ?? []) {
    if (shown.includes(s.poi_id) || !isNamedSchool(s.poi?.display_name ?? '')) continue;
    if (out.length >= 3) break;
    out.push({ name: s.poi?.display_name ?? '', miles: s.distance_m / 1609 });
  }
  return out;
}

type PoolShot = {
  photo_id: string;
  poi_id?: string | null;
  poi_name?: string | null;
  duration_s: number;
  clip_s?: number;
} & Record<string, unknown>;
/** THE TRIAL OF phase1347: the prompt a told film's lines are written by. */
export type LinesTrial = 'v7' | 'facts' | 'short';

/** Tries the script gets before what is still wrong with it is only noted. */
const SCRIPT_TRIES = 3;

/**
 * A script from the writer, sent back with what is wrong with it until nothing
 * is or the tries are spent: the best there was. A try that fails after one was
 * written — the plan's allowance ran out between the two (2026-12-22) — does
 * not take that one with it.
 */
export async function scripted<S extends { problems: readonly string[] }>(
  label: string,
  place: string,
  prompt: (last?: { text: string; problems: readonly string[] }) => string,
  read: (text: string) => S | null,
): Promise<S | null> {
  let best: S | null = null;
  let last: { text: string; problems: readonly string[] } | undefined;
  for (let i = 0; i < SCRIPT_TRIES && best?.problems.length !== 0; i++) {
    let text: string;
    try {
      ({ text } = await runCodex(prompt(last), {
        model: RESEARCH_CODEX_MODEL,
        reasoning: 'high',
        search: false,
        label,
        place,
      }));
    } catch (err) {
      if (best) break;
      throw err;
    }
    const script = read(text);
    if (!script) continue;
    last = { text, problems: script.problems };
    if (!best || script.problems.length < best.problems.length) best = script;
  }
  return best;
}

/**
 * A told film given more pictures under its own lines (phase1253 — owner
 * 2026-12-24, of the films on show that play 14 pictures: 「补之前内容不足的」,
 * and of doing it with no new line and no new recording: 「这样最好」). Its
 * lines as they are, each over its pictures; `fillLines` gives a still held
 * long another picture of the same place. Every shot keeps its line's `stop`,
 * so every line stands (`standingLines`) and the writer is not called.
 */
async function fillFilm(
  sb: TourDb,
  run: RunRow,
  of: {
    telling: Telling;
    walk: Map<string, number> | null;
    pool: readonly PoolShot[];
    distanceByPoiId: ReadonlyMap<string, number | null>;
    seconds: number | null;
  },
): Promise<{ shots: PoolShot[] } | { error: string; message: string }> {
  const { standingScriptOf } = await import('../tour-orchestrator/narration');
  const script = standingScriptOf(run.step_results.photos);
  const film = plannedShots(run) as unknown as Array<PoolShot & { stop?: number }>;
  const made = await madeClips(
    sb,
    [...film, ...of.pool].map((sh) => sh.photo_id),
  );
  const asMade = <T extends PoolShot>(sh: T): T => {
    const clip = made.get(sh.photo_id);
    return clip === undefined ? sh : { ...sh, clip_s: clip };
  };
  const pool: Array<PoolShot & { stop?: number }> = of.pool.map(asMade);
  const stops = tellingStops(pool, of.telling, {
    out: (id) => {
      const metres = of.distanceByPoiId.get(id) ?? null;
      return of.walk && metres !== 0 ? (of.walk.get(id) ?? null) : metres;
    },
    time: () => null,
  });
  const shots = script
    ? fillTold(film.map(asMade), script, stops, of.seconds ?? tellingSeconds(of.telling))
    : null;
  return shots
    ? { shots }
    : {
        error: 'not_told',
        message:
          'this film was not cut to a script of its own: there are no lines to put pictures under',
      };
}

/**
 * An in-town film told from facts (phase1146): its places in the telling's
 * order with every strong picture of each, what was found out about them, the
 * script written from both, and the shots cut to the script.
 */
async function tellFilm(
  sb: TourDb,
  run: RunRow,
  of: {
    telling: Telling;
    walk: Map<string, number> | null;
    pool: readonly PoolShot[];
    distanceByPoiId: ReadonlyMap<string, number | null>;
    /** The length named for it, if one was. */
    seconds: number | null;
    /** No way was named and the place has its own act: which of the three is chosen here. */
    open?: boolean;
    city?: CityTellings | null;
    lines: LinesTrial;
  },
) {
  const { buildSections, voiceForCommunity } = await import('../tour-orchestrator/narration');
  const { countWords } = await import('../tour-orchestrator/vo-pass');
  const [{ data: photos }, { data: pois }, { data: community }] = await Promise.all([
    sb
      .from('poi_photos')
      .select('id, ai_tags, curator_tags')
      .in(
        'id',
        of.pool.map((sh) => sh.photo_id),
      ),
    sb
      .from('pois')
      .select('id, display_name, formatted_address')
      .in('id', [...new Set(of.pool.map((sh) => sh.poi_id ?? ''))].filter(Boolean)),
    sb
      .from('communities')
      .select('name, city, state, narration_voice')
      .eq('id', run.entity_id)
      .single(),
  ]);
  if (!community) throw new Error('no such community');
  const photoById = new Map((photos ?? []).map((p) => [p.id, p]));
  const poiById = new Map((pois ?? []).map((p) => [p.id, p]));
  const seen = (id: string) =>
    (photoById.get(id)?.ai_tags as { description?: string } | null)?.description ?? '';
  const made = await madeClips(
    sb,
    of.pool.map((sh) => sh.photo_id),
  );
  const pool = of.pool.map((sh) => {
    const clip = made.get(sh.photo_id);
    return clip === undefined ? sh : { ...sh, clip_s: clip };
  });
  const stops = tellingStops(pool, of.telling, {
    out: (id) => {
      const metres = of.distanceByPoiId.get(id) ?? null;
      return of.walk && metres !== 0 ? (of.walk.get(id) ?? null) : metres;
    },
    time: (id) =>
      (photoById.get(id)?.curator_tags as { time_of_day?: number } | null)?.time_of_day ?? null,
  }).map((stop) => ({
    ...stop,
    name: stop.home
      ? community.name
      : (poiById.get(stop.id)?.display_name ?? stop.shots[0]?.poi_name ?? ''),
    seen: stop.shots.map((sh) => seen(sh.photo_id)),
  }));
  // Its pool is the community as much as its gate is. With neither, only where
  // the owner let the film go without (`filmWithoutOwnFootage`).
  const unseen = !stops.some((stop) => stop.home || stop.own);
  if (unseen && !(await filmWithoutOwnFootage(sb, run.entity_id)))
    throw new Error('no picture of the community itself');
  // Such a film opens on the nearest place that is nobody's business: a school,
  // a park, before the takeaway at the corner.
  if (unseen) {
    const first = stops.findIndex(
      (stop) => !COMMERCIAL_BUCKETS.has(String(stop.shots[0]?.bucket ?? '')),
    );
    if (first > 0) stops.unshift(...stops.splice(first, 1));
  }
  const places = stops.filter((stop) => !stop.home && !stop.own);
  const found = await factsFor(
    sb,
    run,
    community,
    places.map((stop) => ({
      id: stop.id,
      name: stop.name,
      address: poiById.get(stop.id)?.formatted_address ?? null,
      seen: stop.seen,
    })),
    aboutPlace(of.telling),
  );
  const facts = unseen ? { ...found, neighborhood: withoutPaperwork(found.neighborhood) } : found;
  const picked = of.open
    ? tellingForCommunity({
        stories: facts.neighborhood.filter(isStory).length,
        own: stops.filter((stop) => stop.own).length,
        unseen,
        used: of.city?.used ?? {},
      })
    : null;
  const telling = picked?.key ?? of.telling;
  // A guide may say how far a thing is: the film's own label for it.
  const told = isInTown(telling)
    ? stops
    : stops.map((stop) => {
        const away = stop.home || stop.own ? null : stop.shots[0]?.label_distance;
        return typeof away === 'string' && telling !== 'neighbor' ? { ...stop, away } : stop;
      });
  const where = await whereItSits(sb, run);
  // A neighborhood told by a day, a month or a walk keeps main's prompt: by
  // the short one, three of them drawn at random came back with 12, 15 and 20
  // pictures where main's prompt, the same day, gave 19, 18 and 23, and a walk
  // came back a list of minutes. Their Facts name places the film has no
  // picture of, so they are not given them yet either.
  const short = of.lines === 'short' && !isInTown(telling);
  const own =
    of.lines === 'v7' || (of.lines === 'short' && !short)
      ? []
      : await ownFactsOf(sb, run.entity_id);
  const onFoot = places.flatMap((stop) => {
    const minutes = of.walk?.get(stop.id);
    return minutes ? [{ name: stop.name, minutes }] : [];
  });
  const ask: ScriptAsk<PoolShot> = {
    ...community,
    ...(own.length ? { own } : {}),
    ...(short ? { slim: tellingHint(telling, onFoot) } : {}),
    voice: tellingVoice(telling),
    ...(of.city?.heard.length ? { others: of.city.heard } : {}),
    brief: tellingBrief(telling, onFoot),
    mustKnow: mustKnow(telling),
    ...(isInTown(telling)
      ? {}
      : { chains: (await chainsNear(sb, run.entity_id)).map((chain) => chain.name) }),
    stops: told,
    facts,
    seconds: of.seconds ?? toldSeconds(tellingSeconds(telling), told),
    year: new Date().getFullYear(),
    unseenSchools: (
      await unseenSchoolsOf(
        sb,
        run.entity_id,
        places.map((stop) => stop.id),
      )
    ).map((school) => school.name),
    // Where it sits, when its research says (v8): one sentence of the film, no picture.
    ...(where ? { where } : {}),
  };
  const best = await scripted<ToldScript<PoolShot>>(
    `narration ${run.entity_id}`,
    community.name,
    (last) => scriptPrompt(ask, last),
    (text) => readScript(text, ask),
  );
  if (!best) throw new Error('no script came back');
  // The lines were written now, by this wording (`content_stamps`, phase1310):
  // a plan that keeps its lines or only adds pictures writes none.
  await stamp(sb, stampOf(run), ['lines.told']);
  const lines = fillLines(best.lines, told, ask.seconds);
  const shots = toldShots(lines);
  const sections = buildSections(shots, TOUR_XFADE_S, true);
  const narration: NarrationResult = {
    ok: true,
    sections,
    segments: lines.flatMap((line, i) => {
      const at = sections[i];
      if (!at) return [];
      const { index, startClip, endClip, startS, endS } = at;
      const words = countWords(line.text);
      const facts = line.facts?.length ? { facts: line.facts } : {};
      return [
        {
          index,
          startClip,
          endClip,
          startS,
          endS,
          text: line.text,
          words,
          trimmed: false,
          ...facts,
        },
      ];
    }),
    voice: voiceForCommunity(run.entity_id, [], community.narration_voice),
    angles: [],
    warnings: best.problems,
  };
  return { shots, narration, telling: picked, theme: best.theme };
}

const placeKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

/** What the research says of each place it named, by the place's name. */
function researchedWhy(agents: Record<string, unknown> | undefined): Map<string, string> {
  const out = new Map<string, string>();
  for (const a of Object.values(agents ?? {})) {
    const parsed = (
      a as {
        parsed?: {
          pois?: Array<{ name?: string; why?: string }>;
          around?: Array<{ name?: string; highlight?: string }>;
        };
      } | null
    )?.parsed;
    for (const p of parsed?.around ?? [])
      if (p.name && p.highlight) out.set(placeKey(p.name), p.highlight);
    for (const p of parsed?.pois ?? []) if (p.name && p.why) out.set(placeKey(p.name), p.why);
  }
  return out;
}

/**
 * Minutes on foot from the neighborhood's centre to each place of the film,
 * by the streets (OpenStreetMap's foot router, free). A film told by them
 * cannot guess them: no answer stops the plan.
 */
async function walkFromCentre(
  sb: TourDb,
  run: RunRow,
  poiIds: readonly string[],
): Promise<Map<string, number>> {
  const ids = [...new Set(poiIds)].filter(Boolean);
  const [{ data: centre }, { data: pois }] = await Promise.all([
    sb.from('communities').select('lat, lng').eq('id', run.entity_id).maybeSingle(),
    sb.from('pois').select('id, raw_place').in('id', ids),
  ]);
  const stops = (pois ?? []).flatMap((p) => {
    const at = (p.raw_place as { location?: { latitude?: number; longitude?: number } } | null)
      ?.location;
    return at?.latitude && at.longitude
      ? [{ id: p.id as string, lat: at.latitude, lng: at.longitude }]
      : [];
  });
  if (!centre?.lat || !centre.lng || stops.length === 0) return new Map();
  const points = [{ lat: centre.lat, lng: centre.lng }, ...stops]
    .map((p) => `${p.lng},${p.lat}`)
    .join(';');
  const res = await fetch(
    `https://routing.openstreetmap.de/routed-foot/table/v1/foot/${points}?sources=0&annotations=duration`,
    { headers: { 'user-agent': 'percho/1.0' }, signal: AbortSignal.timeout(30_000) },
  );
  if (!res.ok) throw new Error(`walking minutes: the router answered ${res.status}`);
  const table = (await res.json()) as { durations?: Array<Array<number | null>> };
  return new Map(
    stops.flatMap((s, i) => {
      const seconds = table.durations?.[0]?.[i + 1];
      return typeof seconds === 'number'
        ? [[s.id, Math.max(1, Math.round(seconds / 60))] as const]
        : [];
    }),
  );
}

/**
 * What came in as an in-town neighborhood's own and is not: the apartment
 * complexes that carry its name, and the listing galleries' private pools and
 * lounges.
 */
async function notTheNeighborhood(sb: TourDb, amenityIds: readonly string[]) {
  const places = new Set<string>();
  const photos: string[] = [];
  for (let i = 0; i < amenityIds.length; i += 100) {
    const ids = amenityIds.slice(i, i + 100);
    const [{ data: pois }, { data: own }] = await Promise.all([
      sb.from('pois').select('id, primary_type, types').in('id', ids),
      sb.from('poi_photos').select('id, attribution, ai_tags').in('poi_id', ids),
    ]);
    for (const p of pois ?? [])
      if (isComplex([p.primary_type, ...(p.types ?? [])])) places.add(p.id);
    for (const p of own ?? []) {
      const listing = Boolean((p.attribution as { fmls?: unknown } | null)?.fmls);
      const seen = (p.ai_tags as { description?: string } | null)?.description;
      if (listing && isPrivateAmenity(seen)) photos.push(p.id);
    }
  }
  return { places, photos };
}

// ─── step: tag ──────────────────────────────────────────────────────────────

/**
 * The clip Percho's live film of this community opens on, for `openerFirst`.
 * Not for a Spotlight (the agent's material leads it) or a city film.
 */
async function liveOpenerOf(sb: TourDb, run: RunRow): Promise<LiveOpener | undefined> {
  if (run.scope.kind !== 'community' || run.step_results.spotlight) return undefined;
  const { data } = await sb
    .from('tour_assemblies')
    .select('ordered_clips')
    .eq('community_id', run.entity_id)
    .eq('status', 'ready')
    .is('agent_film_id', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const first = Array.isArray(data?.ordered_clips) ? data.ordered_clips[0] : null;
  if (!first || typeof first !== 'object' || Array.isArray(first)) return undefined;
  return typeof first.photo_id === 'string' ? (first as LiveOpener) : undefined;
}

/** Whether the owner let this community's film go on show without its own footage (phase1068). */
async function filmWithoutOwnFootage(sb: TourDb, communityId: string): Promise<boolean> {
  const { data } = await sb
    .from('communities')
    .select('film_without_own_footage_at')
    .eq('id', communityId)
    .maybeSingle();
  return Boolean(data?.film_without_own_footage_at);
}

/**
 * The facts a community's story is chosen from (`chooseStory`): its own
 * places, the places around it, and the card's figures from its profile.
 * A city film has no story of this kind (its script names its chapters).
 */
async function storyFor(
  sb: TourDb,
  run: RunRow,
  links: Array<{ poi_id: string; intent_bucket: string | null; distance_m: number | null }>,
  amenityIds: string[],
) {
  if (run.scope.kind !== 'community') return null;
  const { chooseStory, parseUsd } = await import('../tour-orchestrator/story');
  const { data: community } = (await sb
    .from('communities')
    .select('name, profile')
    .eq('id', run.entity_id)
    .maybeSingle()) as { data: { name: string; profile: unknown } | null };
  const profile = (community?.profile ?? {}) as {
    estimate?: { display?: string };
    homeValue?: { area?: string; series?: Array<{ value?: number }> };
    highway?: { display?: string; label?: string };
    ranks?: { rows?: Array<{ group?: string; percentile?: number }> };
  };
  const ids = [...new Set(links.map((l) => l.poi_id))];
  const pois = new Map<string, { name: string; type: string | null; types: string[] }>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = (await sb
      .from('pois')
      .select('id, display_name, primary_type, types')
      .in('id', ids.slice(i, i + 100))) as {
      data: Array<{
        id: string;
        display_name: string;
        primary_type: string | null;
        types: string[] | null;
      }> | null;
    };
    for (const p of data ?? []) {
      pois.set(p.id, { name: p.display_name, type: p.primary_type, types: p.types ?? [] });
    }
  }
  const own = new Set(amenityIds);
  const schools = (profile.ranks?.rows ?? [])
    .filter((r) => r.group === 'Schools' && typeof r.percentile === 'number')
    .map((r) => r.percentile as number);
  const minutes = Number.parseInt(profile.highway?.display ?? '', 10);
  return chooseStory({
    name: community?.name ?? null,
    ownWords: [...own].flatMap((id) => (pois.get(id) ? [pois.get(id)?.name ?? ''] : [])),
    places: links
      .filter((l) => !own.has(l.poi_id))
      .flatMap((l) => {
        const p = pois.get(l.poi_id);
        return p
          ? [
              {
                name: p.name,
                bucket: l.intent_bucket ?? 'other',
                type: p.type,
                types: p.types,
                miles: l.distance_m == null ? null : l.distance_m / 1609.344,
              },
            ]
          : [];
      }),
    priceUsd: parseUsd(profile.estimate?.display),
    townUsd: profile.homeValue?.series?.at(-1)?.value ?? null,
    townName: profile.homeValue?.area ?? null,
    schoolPercentile: schools.length ? Math.max(...schools) : null,
    highwayMin: Number.isFinite(minutes) ? minutes : null,
    highwayName: profile.highway?.label?.replace(/^to\s+/, '') ?? null,
  });
}
