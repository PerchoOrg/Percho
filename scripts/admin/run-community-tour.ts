/**
 * Drive a community tour end to end from the command line.
 *
 * The admin page runs these steps one button at a time, which is right for
 * reviewing but slow for iterating on the pipeline itself — and the photos
 * step could not be scripted at all until `PoiActor` existed, because its
 * Places fetch went through a session check that a script has no session for.
 *
 * Runs as `actor: 'service'`. CLAUDE.md §3 permits that here: this file lives
 * in scripts/admin/ and is invoked by hand. Nothing reachable from a browser
 * may pass 'service'.
 *
 * Usage, from apps/web:
 *   pnpm tour <community-slug>            # research -> facts -> resolve -> photos, then STOPS
 *   pnpm tour aberdeen-2 --steps plan,generate,explore,assemble   # after the manual review
 *   pnpm tour suwanee-ga --city                           # a city film (phase318)
 *   pnpm tour roswell-ga --city
 *                      # a city's highlights and their photos from every source, tagged:
 *                      # research,resolve,photos,ingest,commons,listings,schools,tag (phase849)
 *   pnpm tour roswell-ga --city --steps profile,script,plan,generate,assemble --off-air
 *                      # a city film with nobody writing it: profile and script by the
 *                      # pipeline, then the cut, off air (phase843)
 *   pnpm tour st-ives --steps assemble --run <id> --agent-film <spotlight-id>
 *                      # an agent's Spotlight: their watermark, end card, voice (phase440)
 *                      # — `pnpm spotlights` runs these by itself (phase556)
 *   pnpm tour avensong --steps around --notes-only --run <id>   # the places' sentences only
 *   pnpm tour avensong --steps around --dry --run <id>   # which places it would add; nothing written
 *   pnpm tour avensong --steps facts [--city | --area]
 *                      # its Good to know / Trade-off asked alone and put in plain words
 *                      # (phase1307); once a place, so a second run only words what is unworded
 *   pnpm tour canton-ga --city --steps script --run <id> --draft draft.json
 *                      # a draft the writer already wrote taken as the script, no call
 *   pnpm tour greater-atlanta-ga --area --run <id> --steps script --keep-lines
 *                      # an area's script kept as written, only its opening photograph chosen
 *                      # again by the rule (phase1413); then `--steps plan` for its board
 *   pnpm tour greater-atlanta-ga --area --run <id> --steps script,plan,generate,assemble --keep-photos --off-air
 *                      # an area's film told again over the photographs it has, in their order
 *                      # (phase1429): new lines and their cards, no new picture and no new board
 *   pnpm tour greater-atlanta-ga --area --steps film
 *                      # an AREA's film (phase1262; its own tables and `--area` since
 *                      # phase1303; `pnpm area:seed` / `area:add` make its row): research
 *                      # by chapter, its places across the metro, their photos, the script, the
 *                      # plan — and it stops there, for the board; then `--steps generate,assemble`
 *   pnpm tour windward --steps film   # a community's whole film, off air (phase871)
 *   pnpm tour aberdeen-2 --steps plan,generate,explore,assemble --off-air
 *                      # cut it without putting it on show; `pnpm film:review` shows and
 *                      # releases it (phase841)
 *   pnpm tour windward --run <id> --steps plan --replace <photo-id,…>
 *                      # those shots filled again, every other shot and line kept (phase1069.4)
 *   pnpm tour windward --run <id> --steps plan --grow [--replace <photo-id,…>]
 *                      # every shot kept, new nearby places with strong pictures added to the
 *                      # length the material asks for (phase1069.7)
 *   pnpm tour windward --run <id> --steps plan --supplement scripts/admin/data/returned-photos-2026-12-19.json
 *                      # every shot kept; only the listed photos added (phase1069.8)
 *   pnpm tour windward --run <id> --steps plan --restore <photo-id,…>
 *                      # those shots back as a cut had them, every other kept (phase1069.14)
 *   pnpm tour windward --run <id> --steps plan --keep-lines
 *                      # planned again; a section showing the same photos keeps its line
 *   pnpm tour windward --run <id> --steps plan --fill
 *                      # a told film given more pictures under its own lines; no line is
 *                      # written or voiced again (phase1253)
 *   pnpm tour windward --run <id> --steps plan --keep-board <board-id>
 *                      # re-plan after a /review send-back: only the marked shots change
 *                      # (phase1032; the Mac runs it for the board)
 *   pnpm tour old-town-suwanee --steps plan --seconds 90         # a film of the length the owner
 *                      # named (60–120), kept on the run and carried to later ones (phase1063.20)
 *   pnpm tour windward --steps plan --telling guide          # how a film is told: neighbor, guide or
 *                      # one-story, kept and carried as the length is (phase1139). With none
 *                      # named, `plan` and `retell` choose one from the film's material (phase1175).
 *   pnpm tour windward --run <id> --steps retell,generate,assemble --off-air
 *                      # the run's film with its photos and their order untouched, new lines
 *                      # written from facts (phase1162); --liked <file> keeps lines;
 *                      # --regroup puts the same photos together by kind first (phase1373)
 *   pnpm tour windward --run <id> --steps where,generate,assemble --off-air
 *                      # the run's film with its FIRST line written again to say where the
 *                      # community sits; every other line and every photo kept (phase1367)
 *   pnpm tour windward --steps research,resolve,photos --fresh   # research again; without
 *                      # --fresh a community researched before keeps that research (phase707)
 *                      # FMLS galleries even though the community has photos of its own
 *
 * Steps run in the order given and stop at the first failure. `assemble`
 * enqueues the job; the render worker finishes it out of band.
 */
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { linesInChinese } from './board-chinese.js';
import { translateLines } from './translate-new.js';

/** The steps that write a film's lines, or put pictures under them: a run that ends on one stops for its board. */
const LINES_LAST: ReadonlySet<string> = new Set(['plan', 'retell', 'where', 'section']);

const ALL_STEPS = [
  // A city film's direction — angle, storyline, highlights, the pictures each
  // needs — set by the strongest model first (`tour-steps/city-story.ts`,
  // phase850). City only.
  'story',
  'research',
  // The place's Good to know and Trade-off, asked for by themselves on the
  // Codex plan and put in plain words (`tour-steps/facts.ts`, phase1307).
  // After `research` for a community and a metro area, after `profile` for a
  // city; once a place — a second run words what is unworded and asks nothing.
  'facts',
  'resolve',
  'photos',
  // The community's own website (`tour-steps/ingest.ts`) — the admin's "Fetch
  // Sites" chip. Missing here until phase366.6, which is how site photos came
  // in through a side script that skipped Tag & Filter.
  'ingest',
  // FMLS listing galleries, when the community's own places have no photo
  // (`tour-steps/listing-galleries.ts`, owner 2026-12-03). Before `tag`, so
  // these are tagged and filtered with everything else.
  'listings',
  // A school's own website, for a school Google has no photo of
  // (`tour-steps/school-sites.ts`, phase837). Before `tag`, like `listings`.
  'schools',
  // Wikimedia Commons photos of a city's highlights (`tour-steps/city-commons.ts`,
  // phase849). City only; before `tag`.
  'commons',
  // The pictures a city's direction asks for, searched one by one
  // (`tour-steps/city-shots.ts`, phase859). City only; before `tag`.
  'shots',
  // `tag` was reachable only from the admin chip until 2026-09-03, which
  // made it unrunnable for photos that arrive outside the pipeline —
  // `ingest-community-photos.ts` creates amenity POIs after `photos` has
  // already run, and its own header tells you to tag them afterwards.
  'tag',
  // The places for the page after the film (`tour-steps/around.ts`, phase673):
  // the ones research named for it, one photo each. Not the film's.
  'around',
  // Picture fingerprints, which find copies of one picture (`tour-steps/
  // fingerprint.ts`, phase859). After `tag`; on the Mac (Pillow).
  'fingerprint',
  // A city film's profile and script, written by the pipeline (phase843):
  // census figures and checked research, then the film's lines and their
  // photos. City only; a profile written by hand keeps its page, and only its film is told again.
  'profile',
  'script',
  // More figure cards on a film already written, its lines and photos kept
  // (`city-script.ts` runCityCards, phase936). City only; by name, not in `film`.
  'cards',
  // One section of a city film rewritten, the other four kept word for word
  // (`city-section.ts`, phase955): `--section homes [--notes "…"]`. City
  // only; by name, not in `film`.
  'section',
  'plan',
  // New lines over the film a run holds, its photos and their order untouched
  // (`tour-steps/retell.ts`, phase1162). Community only; by name, not in `film`.
  'retell',
  // The first line of the film a run holds, written again to say where the
  // community sits; every other line and every photo kept
  // (`tour-steps/opening-where.ts`, phase1367). Community only; by name, not in `film`.
  'where',
  'generate',
  // The Explore page and the card's figures, and the check that they are all
  // there (`community-explore-step.ts`, phase527). Before `assemble` on
  // purpose: a film whose page is incomplete is never cut.
  'explore',
  'assemble',
  // The rest of a city's page — its schools, hazards, everyday places and the
  // places after the film (`tour-steps/city-page.ts`, phase863). City only.
  'page',
] as const;
type Step = (typeof ALL_STEPS)[number];
/**
 * The steps that write what a place's pages say, the Explore page apart:
 * `community:profile` sees to its own. A city's page and a metro area's print
 * what `facts` keeps.
 */
const PAGE_TEXT_STEPS: ReadonlySet<Step> = new Set<Step>(['around', 'facts', 'profile', 'page']);

/**
 * What a bare `pnpm tour <slug>` runs — the automated first half only.
 *
 * It stops at the review gate rather than driving through to a film. The owner
 * reviews the approved AND rejected photos by hand between `photos` and `plan`
 * (2026-08-19); resume with `--steps plan,generate,explore,assemble`.
 */
const DEFAULT_STEPS: readonly Step[] = [
  'research',
  'facts',
  'resolve',
  'photos',
  'ingest',
  'listings',
  'schools',
];

/**
 * A city's merged steps (phase886 — owner: 「做」 on 16 → 14): one chip on the
 * admin page, its sources run one after the other — Google's photos then
 * Commons', the city's sites then the schools', tags then fingerprints.
 */
const CITY_STEP_PARTS: Partial<Record<Step, readonly Step[]>> = {
  photos: ['photos', 'commons'],
  ingest: ['ingest', 'schools'],
  tag: ['tag', 'fingerprint'],
};

/**
 * A city's film from nothing to an off-air cut, every step by the pipeline
 * (phase861 — owner 2026-12-09: 「出片 把所有流程都自动化进管线」): the
 * research everything stands on (phase875 — 「这一步应该是全部管线的基础」),
 * its places on the map, the checked figures, the direction set from them by
 * the strongest model, every picture it asks for from every source, the
 * fingerprints and scenes, the script beat by beat, the plan, the clips and
 * the cut — which stays off air until the owner puts it on show.
 *
 *   pnpm tour <slug> --city --steps film     (the admin's "Run automated steps")
 */
//
// The places' photos are fetched and tagged BEFORE the film is written
// (phase892 — owner: 「现在改规则」 after Johns Creek's direction chose places
// with none). No separate direction since phase896 (owner: 「research 或者
// script 本身可以代替story这个步骤吗」 → 「做」): research sets the telling,
// Pictures searches what research said the camera should show, and the script
// tells it from the photos there are.
const CITY_FILM_STEPS: readonly Step[] = [
  'research',
  'resolve',
  'profile',
  'facts',
  'photos',
  'ingest',
  'listings',
  'tag',
  'shots',
  'tag',
  'script',
  'plan',
  'generate',
  'assemble',
  'page',
];

/**
 * An AREA's film (phase1262) — a metro area's (`metro_areas`, phase1303), told in its own
 * five chapters: research by chapter, its places looked up across the metro,
 * their photos, the homes of communities already filmed in its cities, the
 * script and the plan. It stops at the plan: the owner looks
 * at the photographs before anything is cut (2026-12-12: 「以后给我review照片和
 * 编排」). No city limits, census place or page: an area is
 * none of a city's administrative things, and its page comes after its film.
 */
const AREA_FILM_STEPS: readonly Step[] = [
  'research',
  'facts',
  'resolve',
  'photos',
  'listings',
  'tag',
  'script',
  'plan',
];
/** A city's steps that an area's row has nothing for; asked for by name, each is passed over. */
const NOT_AN_AREAS: ReadonlySet<Step> = new Set<Step>([
  'story',
  'ingest',
  'schools',
  'commons',
  'shots',
  'profile',
  'cards',
  'section',
  'page',
]);

/**
 * A community's film from nothing to an off-air cut (phase871): the two halves
 * `pnpm tour:batch` runs, as one command — what the admin's "Start film" box
 * queues on the Mac.
 *
 *   pnpm tour <slug> --steps film
 */
const COMMUNITY_FILM_STEPS: readonly Step[] = [
  'research',
  'facts',
  'resolve',
  'photos',
  'ingest',
  'listings',
  'schools',
  'tag',
  'around',
  'plan',
  'generate',
  'explore',
  'assemble',
];

/**
 * A bare `pnpm tour <slug> --city`: the city's highlights and their photos
 * from every source, described and filtered (phase849). `profile`, `script`
 * and the cut follow by name.
 */
const CITY_DEFAULT_STEPS: readonly Step[] = [
  'research',
  'resolve',
  'photos',
  'ingest',
  'listings',
  'tag',
];

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name}. Source .env.local first.`);
  return v;
}

function flagValue(argv: string[], name: string): string | undefined {
  const inline = argv.find((a) => a.startsWith(`--${name}=`));
  if (inline) return inline.split('=').slice(1).join('=');
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

function parseArgs(): {
  slug: string;
  steps: Step[];
  /** `--steps film`: the whole film, whose steps an area's row has its own list of. */
  film: boolean;
  runId?: string;
  /** Made the city film's way: a city's (`--city`) or an area's (`--area`). */
  city: boolean;
  /** `--area`: a metro area's film, from its own tables (phase1303). */
  area: boolean;
  notesOnly: boolean;
  /** No Seedance clip is bought (phase897). */
  noSeedance: boolean;
  fresh: boolean;
  /** `--seconds N`: the film's length, as typed. */
  seconds?: string;
  /** `--telling KEY`: how a film is told (`telling.ts`). */
  telling?: string;
  /** The cut stays off air (a city's always does). */
  offAir: boolean;
  agentFilm?: string;
} {
  const argv = process.argv.slice(2);
  const slug = argv.find(
    (a) =>
      !a.startsWith('--') &&
      argv[argv.indexOf(a) - 1] !== '--steps' &&
      argv[argv.indexOf(a) - 1] !== '--run' &&
      argv[argv.indexOf(a) - 1] !== '--agent-film' &&
      argv[argv.indexOf(a) - 1] !== '--from' &&
      argv[argv.indexOf(a) - 1] !== '--notes' &&
      argv[argv.indexOf(a) - 1] !== '--section' &&
      argv[argv.indexOf(a) - 1] !== '--draft' &&
      argv[argv.indexOf(a) - 1] !== '--keep-board' &&
      argv[argv.indexOf(a) - 1] !== '--replace' &&
      argv[argv.indexOf(a) - 1] !== '--supplement' &&
      argv[argv.indexOf(a) - 1] !== '--restore' &&
      argv[argv.indexOf(a) - 1] !== '--liked',
  );
  if (!slug) {
    console.error(
      'Usage: pnpm tour <slug> [--city | --area] [--steps a,b,c] [--run <run-id>] [--fresh]',
    );
    process.exit(1);
  }
  const area = argv.includes('--area');
  if (area && argv.includes('--city')) {
    console.error('--city or --area, not both: an area has its own tables (phase1303).');
    process.exit(1);
  }
  // An area's film is made by the city film's steps (`filmedAsCity`).
  const cityLike = area || argv.includes('--city');
  const raw = flagValue(argv, 'steps');
  const listed = raw
    ? raw === 'film'
      ? [...(cityLike ? CITY_FILM_STEPS : COMMUNITY_FILM_STEPS)]
      : (raw.split(',').map((s) => s.trim()) as Step[])
    : cityLike
      ? [...CITY_DEFAULT_STEPS]
      : [...DEFAULT_STEPS];
  // A merged step's parts, a step listed twice beside itself once; a step
  // may come back later in the list (the film tags twice, phase892).
  const steps = cityLike
    ? listed
        .flatMap((s) => CITY_STEP_PARTS[s] ?? [s])
        .filter((s, i, all) => i === 0 || all[i - 1] !== s)
    : listed;
  const bad = steps.filter((s) => !ALL_STEPS.includes(s));
  if (bad.length) {
    console.error(`Unknown step(s): ${bad.join(', ')}. Known: ${ALL_STEPS.join(', ')}`);
    process.exit(1);
  }
  // Newest-run is the wrong default once a community has several part-finished
  // runs — the newest may be the one that only got as far as research.
  const agentFilm = flagValue(argv, 'agent-film');
  return {
    slug,
    steps,
    film: raw === 'film',
    runId: flagValue(argv, 'run'),
    city: cityLike,
    area,
    notesOnly: argv.includes('--notes-only'),
    noSeedance: argv.includes('--no-seedance'),
    fresh: argv.includes('--fresh'),
    seconds: flagValue(argv, 'seconds'),
    telling: flagValue(argv, 'telling'),
    // A city's cut is always off air: only the owner puts a city on show
    // (`film:review live`, or Put on show on the page). So is a whole film.
    offAir: argv.includes('--off-air') || cityLike || raw === 'film',
    ...(agentFilm ? { agentFilm } : {}),
  };
}

/**
 * `--replace <photo-id,…>` (phase1069.4): the run's plan as it stands, these
 * shots filled again the way a send-back fills them and every other shot, its
 * line and its recording kept — how `tour:batch --replan` takes the photos
 * rejected since a film was cut out of it.
 */
function replacing(stepResults: unknown, ids: string | undefined, always = false) {
  if (!ids && !always) return undefined;
  const shots =
    (stepResults as { photos?: { shots?: Array<{ photo_id?: string }> } } | null)?.photos?.shots ??
    [];
  return {
    shown: shots.map((s) => s.photo_id ?? ''),
    rejected: new Set((ids ?? '').split(',').filter(Boolean)),
  };
}

/**
 * `--keep-board <id>` (phase1032): the board a reviewer sent shots back on —
 * the shots it showed and the ones marked — so `plan` keeps every other shot
 * where it was. A photo refused for every film since the board was planned
 * goes with the marked ones (phase1280). Run by the Mac for /review; the board
 * must be this run's, or the run's this one re-tells.
 */
async function keepBoardOf(
  // biome-ignore lint/suspicious/noExplicitAny: the step modules take TourDb
  sb: any,
  boardId: string | undefined,
  runId: string,
): Promise<{ shown: string[]; rejected: Set<string> } | undefined> {
  if (!boardId) return undefined;
  const { data: board } = await sb
    .from('film_boards')
    .select('run_id, kind, photo_ids, created_at')
    .eq('id', boardId)
    .maybeSingle();
  if (!board) throw new Error(`no board ${boardId}`);
  if (board.run_id !== runId) {
    // A film already cut is sent back on a run of its own, which carries the
    // board's (phase1308, `retellingRun`).
    const scope = board.kind === 'area' ? 'metro_area_tour_runs' : 'city_tour_runs';
    const { data: run } =
      board.kind === 'community'
        ? { data: null }
        : await sb
            .from(scope)
            .select('from:step_results->>carried_from')
            .eq('id', runId)
            .maybeSingle();
    if (run?.from !== board.run_id) throw new Error(`board ${boardId} is not run ${runId}'s`);
  }
  const { data: marks } = await sb
    .from('film_board_marks')
    .select('photo_id')
    .eq('board_id', boardId);
  const { refusedOn } = await import('../../apps/web/lib/review/boards.js');
  return {
    shown: board.photo_ids as string[],
    rejected: new Set([
      ...((marks ?? []) as Array<{ photo_id: string }>).map((m) => m.photo_id),
      ...(await refusedOn(sb, board)),
    ]),
  };
}

async function main() {
  const {
    slug,
    steps: asked,
    film,
    runId: explicitRun,
    city,
    area,
    agentFilm,
    notesOnly,
    noSeedance,
    fresh,
    seconds,
    telling,
    offAir,
  } = parseArgs();
  const { AREA_TOUR, CITY_TOUR, COMMUNITY_TOUR } = await import(
    '../../apps/web/lib/poi/tour-steps/scope.js'
  );
  const { getRun, saveStep } = await import('../../apps/web/lib/poi/tour-steps/shared.js');
  const { RETELLING_STEPS, retellingRun } = await import(
    '../../apps/web/lib/poi/tour-steps/city-draft.js'
  );
  const scope = area ? AREA_TOUR : city ? CITY_TOUR : COMMUNITY_TOUR;
  // biome-ignore lint/suspicious/noExplicitAny: the step modules take TourDb
  const sb: any = createClient(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
  );

  const { data: community } = await sb
    .from(scope.entityTable)
    .select(
      area ? 'id, name, state' : city ? 'id, name, state, geo_unit_id' : 'id, name, city, state',
    )
    .eq('slug', slug)
    .maybeSingle();
  if (!community) throw new Error(`No ${scope.kind} with slug "${slug}"`);
  // A row left in `cities` from before areas had their own tables (phase1303)
  // is not filmed as a city: its research, radius and steps are an area's.
  const { isAreaUnit } = await import('../../apps/web/lib/cities/area-research.js');
  if (city && !area && isAreaUnit(community.geo_unit_id)) {
    throw new Error(
      `${community.name} is a metro area: its film is made with --area, from its own tables (pnpm tour ${slug} --area …).`,
    );
  }
  console.log(
    `${community.name} (${community.city ?? (area ? 'area' : 'city')}, ${community.state})\n`,
  );
  // An area's whole film is its own list of steps; tags are followed by fingerprints as a city's are.
  const steps: Step[] =
    area && film
      ? AREA_FILM_STEPS.flatMap((s) => (s === 'tag' ? (CITY_STEP_PARTS.tag ?? [s]) : [s]))
      : asked;

  // A county plat or one side of a community is not what a buyer calls the
  // place (phase527: three films were cut under "… Phase 4a 5a" names while
  // the whole community had a row of its own). Refused before any API is
  // called; film the community's own row, or rename this one first.
  if (!city && steps.includes('research')) {
    const { communityNameIssue } = await import('../../apps/web/lib/communities/explore-audit.js');
    const issue = communityNameIssue(community.name);
    if (issue) {
      console.error(`name … FAILED ${issue}`);
      process.exit(1);
    }
  }

  // Reuse the newest run so a partial pipeline can be continued; `research`
  // makes a fresh one, matching what the Run button does on the page.
  let runId: string | undefined = explicitRun;
  // A whole film on a run the page already made keeps it (`--run`); otherwise
  // `research` starts a fresh one. A city's `story` is set from its run's
  // research (phase875), so it stays on the newest run.
  if (!runId && !steps.includes('research')) {
    const { data: latest } = await sb
      .from(scope.runsTable)
      .select('id')
      .eq(scope.idColumn, community.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    runId = latest?.id;
  }
  // A city's or an area's film that has been cut is not written over
  // (phase1308): its script or its plan made again is a re-telling, on a run
  // of its own that carries what the first holds. The run behind a film on
  // show stays that film's record.
  if (runId && city && steps.some((s) => RETELLING_STEPS.has(s))) {
    const next = await retellingRun(sb, scope, community.id, runId);
    if (next.carriedFrom) {
      console.log(`run ${runId} has been cut — its re-telling is run ${next.runId}`);
    }
    runId = next.runId;
  }
  // A community researched before keeps that research (phase707): the grounded
  // call answers the same question it answered last time, and was paid again
  // by every full run. `resolve` still runs on it. `--fresh` asks anew.
  let carried: { from: string; steps: Record<string, unknown> } | null = null;
  if (!runId && !city && !agentFilm && !fresh) {
    const { data: earlier } = await sb
      .from(scope.runsTable)
      .select('id, step_results')
      .eq(scope.idColumn, community.id)
      .order('created_at', { ascending: false })
      .limit(10);
    const { carriedResearch } = await import('../../apps/web/lib/poi/tour-steps/research.js');
    for (const run of earlier ?? []) {
      const steps = carriedResearch(run.step_results);
      if (steps) {
        carried = { from: run.id, steps };
        break;
      }
    }
    // A length the owner named for this film stays the film's (`film-length.ts`).
    const named = (earlier ?? [])
      .map(
        (run: { step_results: unknown }) =>
          (run.step_results as { length?: unknown } | null)?.length,
      )
      .find(Boolean);
    if (carried && named) carried.steps.length = named;
    // And how it is told (`telling.ts`).
    const told = (earlier ?? [])
      .map(
        (run: { step_results: unknown }) =>
          (run.step_results as { telling?: unknown } | null)?.telling,
      )
      .find(Boolean);
    if (carried && told) carried.steps.telling = told;
  }
  if (!runId) {
    const { data: created, error } = await sb
      .from(scope.runsTable)
      // A Spotlight's run says whose it is: the plan keeps the community act to
      // that agent's own material (phase556).
      .insert({
        [scope.idColumn]: community.id,
        step_results: agentFilm
          ? { spotlight: { agent_film_id: agentFilm } }
          : (carried?.steps ?? {}),
      })
      .select('id')
      .single();
    if (error || !created) throw new Error(`Could not create run: ${error?.message}`);
    runId = created.id;
  }
  console.log(`run ${runId}\n`);

  // `--seconds 90`: this film's length, on the owner's word (`film-length.ts`).
  if (seconds !== undefined) {
    const { FILM_SECONDS_MAX, FILM_SECONDS_MIN } = await import(
      '../../apps/web/lib/poi/tour-steps/film-length.js'
    );
    const n = Number(seconds);
    if (city || !(n >= FILM_SECONDS_MIN && n <= FILM_SECONDS_MAX)) {
      throw new Error(
        `--seconds is a community film's length, ${FILM_SECONDS_MIN}–${FILM_SECONDS_MAX}; got "${seconds}"`,
      );
    }
    const { getRun, saveStep } = await import('../../apps/web/lib/poi/tour-steps/shared.js');
    const current = await getRun(sb, runId as string, scope);
    if (!current) throw new Error(`run ${runId} vanished`);
    await saveStep(sb, current, 'length', { seconds: n });
    console.log(`length … ${n} s\n`);
  }
  // `--telling guide`: how this film is told (`telling.ts`).
  if (telling !== undefined) {
    const { TELLINGS } = await import('../../apps/web/lib/poi/tour-orchestrator/telling.js');
    const key = TELLINGS.find((t) => t === telling);
    if (city || !key)
      throw new Error(`--telling is one of ${TELLINGS.join(', ')}; got "${telling}"`);
    const { getRun, saveStep } = await import('../../apps/web/lib/poi/tour-steps/shared.js');
    const current = await getRun(sb, runId as string, scope);
    if (!current) throw new Error(`run ${runId} vanished`);
    await saveStep(sb, current, 'telling', { key });
    console.log(`telling … ${key}\n`);
  }

  const { runResearch } = await import('../../apps/web/lib/poi/tour-steps/research.js');
  const { runFacts } = await import('../../apps/web/lib/poi/tour-steps/facts.js');
  const { runResolve } = await import('../../apps/web/lib/poi/tour-steps/resolve.js');
  const { runPhotos } = await import('../../apps/web/lib/poi/tour-steps/photos.js');
  const { runIngest } = await import('../../apps/web/lib/poi/tour-steps/ingest.js');
  const { runListingGalleries } = await import(
    '../../apps/web/lib/poi/tour-steps/listing-galleries.js'
  );
  const { runSchoolSites } = await import('../../apps/web/lib/poi/tour-steps/school-sites.js');
  const { runCityPage } = await import('../../apps/web/lib/poi/tour-steps/city-page.js');
  const { runCityShots } = await import('../../apps/web/lib/poi/tour-steps/city-shots.js');
  const { runFingerprint } = await import('../../apps/web/lib/poi/tour-steps/fingerprint.js');
  const { runCityStory } = await import('../../apps/web/lib/poi/tour-steps/city-story.js');
  const { runCitySites } = await import('../../apps/web/lib/poi/tour-steps/city-sites.js');
  const { runCityHomes } = await import('../../apps/web/lib/poi/tour-steps/city-homes.js');
  const { runCityCommons } = await import('../../apps/web/lib/poi/tour-steps/city-commons.js');
  const { runCityProfile } = await import('../../apps/web/lib/poi/tour-steps/city-profile.js');
  const { runCityScript, runCityCards } = await import(
    '../../apps/web/lib/poi/tour-steps/city-script.js'
  );
  const { runAreaHomes } = await import('../../apps/web/lib/poi/tour-steps/area-homes.js');
  const { runAreaScript } = await import('../../apps/web/lib/poi/tour-steps/area-script.js');
  const { runCitySection } = await import('../../apps/web/lib/poi/tour-steps/city-section.js');
  const { runPlan } = await import('../../apps/web/lib/poi/tour-steps/plan.js');
  const { runRetell } = await import('../../apps/web/lib/poi/tour-steps/retell.js');
  const { runOpeningWhere } = await import('../../apps/web/lib/poi/tour-steps/opening-where.js');
  const { runTag } = await import('../../apps/web/lib/poi/tour-steps/tag.js');
  const { runAround } = await import('../../apps/web/lib/poi/tour-steps/around.js');
  const { runGenerate, fallBackRefusedShots, withoutNewSeedance } = await import(
    '../../apps/web/lib/poi/tour-steps/generate.js'
  );
  const { runAssemble } = await import('../../apps/web/lib/poi/tour-steps/assemble.js');
  const { runExplore, runPage } = await import('./community-explore-step.js');
  const { didTheWork, stampStep } = await import('../../apps/web/lib/content/stamps.js');

  // `tag` and what has to follow it, for the step itself and for the `plan`
  // fallback below.
  const tagAll = async (): Promise<unknown> => {
    const current = await getRun(sb, runId as string, scope);
    if (!current) throw new Error(`run ${runId} vanished`);
    let result: unknown = await runTag(sb, current);
    while ((result as { unreached?: number }).unreached) {
      const again = await getRun(sb, runId as string, scope);
      if (!again) throw new Error(`run ${runId} vanished`);
      result = await runTag(sb, again);
    }
    // `tag` queues enhancement for the photos the plan has to see enhanced
    // (`enhanceTargets`); the render worker does the work out of band. The
    // photo table auto-approves 'ready' rows when an admin opens it, so this
    // is the same policy, not a new one.
    if (!(result as { error?: unknown }).error) {
      await settleEnhancements(sb, scope, community.id, runId as string, undefined);
    }
    return result;
  };

  for (const step of steps) {
    // Re-read: every step reads what the previous one persisted.
    const run = await getRun(sb, runId as string, scope);
    if (!run) throw new Error(`run ${runId} vanished`);

    const startedAt = Date.now();
    // Which step and place each Google Maps call is for (`recordPlaces`, phase1022.15).
    process.env.PERCHO_STEP = step;
    process.env.PERCHO_PLACE = slug;
    process.stdout.write(`${step} … `);
    let result: unknown;
    if (area && NOT_AN_AREAS.has(step)) {
      console.log('skipped (an area film has no such step)');
      continue;
    }
    switch (step) {
      case 'story':
        // `--from <run>`: revise that run's direction instead of starting over.
        result = city
          ? await runCityStory(sb, run, {
              from: flagValue(process.argv.slice(2), 'from'),
              // `--notes "…"`: what to change in the kept direction (phase860).
              notes: flagValue(process.argv.slice(2), 'notes'),
            })
          : { skipped: 'community film' };
        break;
      case 'research':
        result = carried ? { reused: `run ${carried.from}` } : await runResearch(sb, run);
        break;
      case 'facts':
        // Whether its research was made in this run or carried from another.
        result = await runFacts(sb, run);
        // A community that has its film reads its facts off its page: a new
        // answer is put on it now (the `page` step, phase1306), unless this
        // run builds the page itself further on (`explore`). A page that
        // could not be written stops nothing here.
        if (
          !city &&
          (result as { asked?: boolean }).asked &&
          !steps.slice(steps.indexOf(step) + 1).some((s) => s === 'explore' || s === 'page') &&
          (await hasReadyFilm(sb, community.id))
        ) {
          const page = await runPage(sb, slug);
          console.log(
            'error' in page
              ? `\n  its page NOT written again: ${page.message.slice(0, 200)}`
              : '\n  its page written again with them',
          );
        }
        break;
      case 'resolve':
        result = await runResolve(sb, run);
        break;
      case 'photos':
        result = await runPhotos(sb, run, 'service');
        break;
      case 'ingest':
        // A community's own site; a city's government and visitors' sites.
        result = city ? await runCitySites(sb, run) : await runIngest(sb, run);
        break;
      case 'listings':
        // The FMLS galleries: a community's own footage, a city's neighbourhoods.
        // …an area's Budget chapter: the homes of communities filmed in its cities.
        result = area
          ? await runAreaHomes(sb, run)
          : city
            ? await runCityHomes(sb, run)
            : await runListingGalleries(sb, run);
        break;
      case 'schools':
        result = await runSchoolSites(sb, run);
        break;
      case 'commons':
        result = city ? await runCityCommons(sb, run) : { skipped: 'community film' };
        break;
      case 'page':
        // A city's: the rest of its page. A community's (phase1306): its page
        // written again from what is kept — no importer run, no film touched.
        if (city) result = await runCityPage(sb, run);
        else {
          result = await runPage(sb, slug);
          await saveStep(sb, run, 'page', result);
        }
        break;
      case 'shots':
        result = city ? await runCityShots(sb, run) : { skipped: 'community film' };
        break;
      case 'fingerprint':
        result = await runFingerprint(sb, run);
        break;
      case 'profile':
        result = city ? await runCityProfile(sb, run) : { skipped: 'community film' };
        break;
      case 'script':
        {
          const draft = flagValue(process.argv.slice(2), 'draft');
          result = area
            ? await runAreaScript(sb, run, {
                keepLines: process.argv.includes('--keep-lines'),
                keepPhotos: process.argv.includes('--keep-photos'),
              })
            : city
              ? await runCityScript(
                  sb,
                  run,
                  draft ? { draft: JSON.parse(readFileSync(draft, 'utf8')) as unknown } : {},
                )
              : { skipped: 'community film' };
        }
        break;
      case 'cards':
        result = city ? await runCityCards(sb, run) : { skipped: 'community film' };
        break;
      case 'section': {
        const argv = process.argv.slice(2);
        const section = flagValue(argv, 'section');
        const notes = flagValue(argv, 'notes');
        result = city
          ? await runCitySection(sb, run, {
              ...(section ? { section } : {}),
              ...(notes ? { notes } : {}),
            })
          : { skipped: 'community film' };
        break;
      }
      case 'tag':
        // Tags every untagged photo the tour can see and then filters them,
        // which is what fills the statuses the review gate is about. Bounded
        // internally at 220s, so a large pile needs the step run twice — the
        // script goes round itself, so a batch needs no second invocation.
        result = await tagAll();
        break;
      case 'around':
        result = city
          ? { skipped: 'city film' }
          : await runAround(sb, run, { notesOnly, dry: process.argv.includes('--dry') });
        break;
      case 'retell':
        {
          // `--liked <file>`: a JSON list of lines written before, to keep;
          // `--keep-opening`: but the film's present first line stays the first;
          // `--regroup`: the same pictures put together by kind first.
          const liked = flagValue(process.argv.slice(2), 'liked');
          result = await runRetell(sb, run, {
            keepOpening: process.argv.includes('--keep-opening'),
            regroup: process.argv.includes('--regroup'),
            ...(liked ? { liked: JSON.parse(readFileSync(liked, 'utf8')) as string[] } : {}),
          });
        }
        break;
      case 'where':
        result = city ? { skipped: 'city film' } : await runOpeningWhere(sb, run);
        break;
      case 'plan':
        // Copies of one picture are found by fingerprint (phase860): the photos
        // the plan can see are hashed first, on the Mac. Quick when they are.
        if (!city) {
          const printed = await runFingerprint(sb, run);
          if ((printed as { hashed?: number }).hashed) {
            process.stdout.write(`${(printed as { hashed: number }).hashed} fingerprinted · `);
          }
        }
        {
          const current = (await getRun(sb, runId as string, scope)) ?? run;
          const argv = process.argv.slice(2);
          // `--supplement <file>`: a JSON list of photo ids (phase1069.8).
          const listed = flagValue(argv, 'supplement');
          // `--supplement usable`: the photos the latest rule judges worth a film.
          const supplement =
            listed === 'usable'
              ? ('usable' as const)
              : listed
                ? new Set<string>(JSON.parse(readFileSync(listed, 'utf8')) as string[])
                : undefined;
          // `--restore <photo-id,…>`: those shots back as the community's last
          // cut holding each had them (phase1069.14).
          const restoring = (flagValue(argv, 'restore') ?? '').split(',').filter(Boolean);
          const restore: Array<{ photo_id: string; duration_s: number }> = [];
          if (restoring.length) {
            const { data: cuts } = await sb
              .from('tour_assemblies')
              .select('ordered_clips')
              .eq('community_id', community.id)
              .eq('status', 'ready')
              .order('created_at', { ascending: false })
              .limit(20);
            for (const id of restoring) {
              const clip = ((cuts ?? []) as Array<{ ordered_clips: unknown }>)
                .flatMap((c) =>
                  Array.isArray(c.ordered_clips)
                    ? (c.ordered_clips as Array<{ photo_id?: string; duration_s?: number }>)
                    : [],
                )
                .find((c) => c.photo_id === id);
              if (clip?.photo_id) restore.push(clip as { photo_id: string; duration_s: number });
              else console.warn(`  ${id}: in no cut of this community — not put back`);
            }
          }
          const keep =
            (await keepBoardOf(sb, flagValue(argv, 'keep-board'), runId as string)) ??
            replacing(
              current.step_results,
              flagValue(argv, 'replace'),
              argv.includes('--grow') || Boolean(supplement) || restore.length > 0,
            );
          result = await runPlan(sb, current, keep, {
            keepLines: argv.includes('--keep-lines'),
            fill: argv.includes('--fill'),
            grow: argv.includes('--grow'),
            supplement,
            restore,
          });
          // One that came out unfit to show is out of a plan made again: a new
          // community film's. A city's photos are its script's, and a film
          // planned from what it shows keeps the rest where it is.
          if (
            !(result as { error?: string }).error &&
            (await enlargeFilm(sb, scope, runId as string)).unfit.length > 0 &&
            !city &&
            !keep
          ) {
            const again = await getRun(sb, runId as string, scope);
            if (!again) throw new Error(`run ${runId} vanished`);
            result = await runPlan(sb, again);
          }
          // A film told over its photographs — told again (`retell`), or new since
          // phase1419 — and sent back stays one: the plan has swapped the marked
          // photos where they stood, and its lines are written again over what now
          // stands (phase1373).
          const retold = (
            current.step_results.photos as
              | { story?: { retold?: { regroup?: boolean } } }
              | undefined
          )?.story?.retold;
          if (retold && argv.includes('--keep-board') && !(result as { error?: string }).error) {
            const swapped = await getRun(sb, runId as string, scope);
            if (!swapped) throw new Error(`run ${runId} vanished`);
            const again = await runRetell(sb, swapped, { regroup: Boolean(retold.regroup) });
            result = (again as { error?: string }).error
              ? again
              : { ...(result as Record<string, unknown>), retold: again };
          }
        }
        // The community's own photos were all dropped by `tag`, so `listings`
        // saw them pending and stood aside. Now that they are gone it runs
        // (owner 2026-12-03: FMLS listing photos when there is no footage).
        if (
          (result as { error?: string }).error === 'no_community_footage' &&
          !city &&
          !agentFilm
        ) {
          const fromListings = await runListingGalleries(sb, run);
          if ((fromListings as { added?: number }).added) {
            await tagAll();
            const again = await getRun(sb, runId as string, scope);
            if (!again) throw new Error(`run ${runId} vanished`);
            result = await runPlan(sb, again);
          }
        }
        // The film's photos are all large before its board is looked at.
        if (!(result as { error?: string }).error) {
          const enlarged = await enlargeFilm(sb, scope, runId as string);
          result = { ...(result as Record<string, unknown>), enlarged };
        }
        break;
      case 'generate':
        // Of a film planned on the admin's page nobody has asked for them yet.
        await enlargeFilm(sb, scope, runId as string);
        // `--no-seedance`: no Seedance clip is bought — a shot whose clip is
        // not made yet plays as Ken Burns (phase897).
        if (noSeedance) {
          const swapped = await withoutNewSeedance(sb, run);
          if (swapped > 0) {
            console.warn(`  ${swapped} Seedance shot(s) play as Ken Burns (--no-seedance)`);
          }
        }
        result = await runGenerate(
          sb,
          noSeedance ? ((await getRun(sb, runId as string, scope)) ?? run) : run,
        );
        // Wait for the worker before moving on. `generate` only enqueues, so
        // `--steps generate,assemble` used to assemble while clips were still
        // rendering: the assembly skips a shot whose clip is not ready, and
        // the film comes up short with no error anywhere.
        await waitForClips(sb, runId as string, scope);
        // A Seedance shot that was refused plays as Ken Burns instead of
        // being skipped (`fallBackRefusedShots`, phase841).
        {
          const settled = await getRun(sb, runId as string, scope);
          const swapped = settled ? await fallBackRefusedShots(sb, settled) : 0;
          const replanned = swapped > 0 ? await getRun(sb, runId as string, scope) : null;
          if (replanned) {
            console.log(`\n  ${swapped} refused Seedance shot(s) → Ken Burns`);
            await runGenerate(sb, replanned);
            await waitForClips(sb, runId as string, scope);
          }
        }
        break;
      case 'explore':
        // Community only: a city's page is built by its own scripts, and an
        // agent's Spotlight plays on a community whose page already exists —
        // unless it is the community's first film (phase555: Park Meadows'
        // page had to be built by a second command).
        result =
          city || (agentFilm && (await hasReadyFilm(sb, community.id)))
            ? { skipped: true }
            : await runExplore(sb, slug);
        // On the run, so the page's Explore chip reads it whoever ran the
        // step — the page's queue only knows the runs it asked for (phase657).
        if (!(result as { skipped?: boolean }).skipped) await saveStep(sb, run, 'explore', result);
        break;
      case 'assemble':
        result = await runAssemble(
          sb,
          run,
          undefined,
          undefined,
          true,
          agentFilm,
          undefined,
          offAir,
        );
        if (result && typeof result === 'object' && !('error' in result)) {
          const assembled = result as { assemblyIds?: string[] };
          const [filmId] = assembled.assemblyIds ?? [];
          if (filmId) result = { ...assembled, film: await waitForFilm(sb, filmId, scope) };
        }
        break;
    }
    const secs = ((Date.now() - startedAt) / 1000).toFixed(0);
    const summary = summarise(step, result);
    console.log(`${summary}  (${secs}s)`);
    if (typeof result === 'object' && result && 'error' in result) {
      console.error(`\nstopped: ${JSON.stringify(result)}`);
      process.exit(1);
    }
    // Which version of its prompt and rules this step's work stands on
    // (`content_stamps`, phase1302). A record, written after the work.
    if (didTheWork(result) && !(result as { dry?: boolean } | null)?.dry)
      await stampStep(
        sb,
        {
          level: area ? 'area' : city ? 'city' : 'community',
          placeId: community.id,
          runId: runId as string,
        },
        step,
      );
  }
  // An area's plan goes to /review as a community's and a city's do (owner
  // 2026-12-25: 「把community 和city的board review process也 apply到metro area」):
  // a run that ends on a new plan opens its board, where he marks photographs,
  // sends it back or passes it. Not a re-plan the Mac made for a board
  // (`--keep-board`: it opens the next version itself), nor a render's.
  if (area && steps.at(-1) === 'plan' && !process.argv.includes('--keep-board')) {
    const { openBoard } = await import('../../apps/web/lib/review/boards.js');
    const board = await openBoard(sb, 'area', community.id, runId as string);
    console.log(`board v${board.version} on /review`);
  }
  // Lines just written and going to a board: in Chinese too, for a reviewer who
  // reads in it (phase1395). A run that goes on to the cut has its subtitles.
  if (LINES_LAST.has(steps.at(-1) ?? '') && !agentFilm) {
    const said = await linesInChinese(sb, scope, runId as string, community.name).catch((e) => {
      console.warn(`its lines are not in Chinese yet: ${e instanceof Error ? e.message : e}`);
      return 0;
    });
    if (said > 0) console.log(`${said} line(s) in Chinese for the review`);
  }
  // The page's text written again for a place that has a film (phase1218); a
  // new film's comes with its cut, from the render worker.
  if (steps.some((s) => PAGE_TEXT_STEPS.has(s)) && !process.argv.includes('--dry'))
    translateLines([slug], area ? 'area' : city ? 'city' : 'community');
}

/** Whether any film of the community has been cut — Percho's or an agent's. */
// biome-ignore lint/suspicious/noExplicitAny: service client
async function hasReadyFilm(sb: any, communityId: string): Promise<boolean> {
  const { count } = await sb
    .from('tour_assemblies')
    .select('id', { count: 'exact', head: true })
    .eq('community_id', communityId)
    .eq('status', 'ready');
  return (count ?? 0) > 0;
}

/** Block until no clip is pending or processing. */
async function waitForClips(
  // biome-ignore lint/suspicious/noExplicitAny: service client
  sb: any,
  runId: string,
  scope: import('../../apps/web/lib/poi/tour-steps/scope.js').TourScope,
): Promise<void> {
  // THIS film's clips only (phase524). Waiting on every pending clip in the
  // table made each of a batch's parallel runs wait for the others' renders.
  const { data: run } = await sb
    .from(scope.runsTable)
    .select('step_results')
    .eq('id', runId)
    .single();
  const photoIds: string[] = [
    ...new Set(
      ((run?.step_results?.photos?.shots ?? []) as Array<{ photo_id: string }>).map(
        (s) => s.photo_id,
      ),
    ),
  ];
  const deadline = Date.now() + 40 * 60_000;
  for (;;) {
    let pending = 0;
    for (let i = 0; i < photoIds.length; i += 100) {
      const { count } = await sb
        .from('photo_clips')
        .select('id', { count: 'exact', head: true })
        .in('photo_id', photoIds.slice(i, i + 100))
        .in('status', ['pending', 'processing']);
      pending += count ?? 0;
    }
    if (!pending) break;
    if (Date.now() > deadline) {
      console.log(`\n  (${pending} clip(s) still rendering after 40 min — continuing)`);
      break;
    }
    process.stdout.write(`\r  rendering ${pending} clip(s)…      `);
    await new Promise((r) => setTimeout(r, 5_000));
  }
}

/**
 * Wait for the worker to cut the film this run just queued, and say how it
 * came out (phase841). `assemble` only enqueues; a batch that moved on at once
 * never learned that a film failed or came out short of its plan.
 */
async function waitForFilm(
  // biome-ignore lint/suspicious/noExplicitAny: service client
  sb: any,
  assemblyId: string,
  scope: import('../../apps/web/lib/poi/tour-steps/scope.js').TourScope,
): Promise<{ id: string; status: string; shots: number; error?: string }> {
  const { assembliesTableOf } = await import('../../apps/web/lib/poi/tour-steps/scope.js');
  const deadline = Date.now() + 30 * 60_000;
  for (;;) {
    const { data } = await sb
      .from(assembliesTableOf(scope))
      .select('id, status, ordered_clips, error')
      .eq('id', assemblyId)
      .maybeSingle();
    if (data && (data.status === 'ready' || data.status === 'failed')) {
      return {
        id: data.id,
        status: data.status,
        shots: (data.ordered_clips ?? []).length,
        ...(data.error ? { error: data.error } : {}),
      };
    }
    if (Date.now() > deadline) {
      return { id: assemblyId, status: 'not finished after 30 min', shots: 0 };
    }
    process.stdout.write('\r  cutting the film…      ');
    await new Promise((r) => setTimeout(r, 10_000));
  }
}

/**
 * Wait for the render worker to finish enhancing, approve what it produced,
 * then recompute the shot list.
 *
 * Enhancement is the one asynchronous hop inside an otherwise synchronous
 * step, and the shot list computed at the end of `runPhotos` cannot see its
 * results — they land minutes later. Recomputing here is what makes the
 * script's answer the same as the page's.
 */
async function settleEnhancements(
  // biome-ignore lint/suspicious/noExplicitAny: service client, dynamic tables
  sb: any,
  scope: import('../../apps/web/lib/poi/tour-steps/scope.js').TourScope,
  communityId: string,
  runId: string,
  photosResult: unknown,
): Promise<unknown> {
  // Use the POI set runPhotos settled on, NOT every link on the community:
  // runPhotos trims the surrounding places to a budget, and re-reading the
  // table here would quietly undo that and put all 22 back in the film.
  const { data: runRow } = await sb
    .from(scope.runsTable)
    .select('step_results')
    .eq('id', runId)
    .single();
  const budgeted: string[] =
    (runRow?.step_results as Record<string, { resolved_poi_ids?: string[] }> | undefined)?.photos
      ?.resolved_poi_ids ?? [];

  const { data: links } = await sb
    .from(scope.poisTable)
    .select('poi_id, intent_bucket')
    .eq(scope.idColumn, communityId)
    .neq('status', 'rejected');
  const inFilm = new Set(budgeted);
  const scoped = (links ?? []).filter((l: { poi_id: string }) =>
    inFilm.size ? inFilm.has(l.poi_id) : true,
  );
  const poiIds: string[] = scoped.map((l: { poi_id: string }) => l.poi_id);
  if (poiIds.length === 0) return photosResult;
  // The community's own places are waited for whether `photos` listed them or
  // not: `ingest` and `listings` make theirs after it. Raintree Forest was
  // planned while thirty-four of its own waited to be enlarged, and lost them
  // as too low in resolution (phase1431).
  const waitedFor = [
    ...new Set([
      ...poiIds,
      ...(links ?? [])
        .filter((l: { intent_bucket: string | null }) => l.intent_bucket === 'amenities')
        .map((l: { poi_id: string }) => l.poi_id),
    ]),
  ];

  // As long as they keep coming (phase1474). It was 20 minutes in all: renders
  // go before enhancement, so 82 of the board loop's 357 runs gave up with
  // photos still waiting, and `plan` drops what was not enlarged.
  const { waitForEnlarged } = await import('../../apps/web/lib/poi/tour-steps/enlarged.js');
  const left = await waitForEnlarged(
    sb,
    { places: waitedFor },
    { waiting: (n) => process.stdout.write(`\r  enhancing ${n} photo(s)…      `) },
  );
  if (left > 0) {
    console.log(
      `\n  (still enhancing ${left} photo(s), none done for any place in an hour — continuing)`,
    );
  }

  const { data: approved } = await sb
    .from('poi_photos')
    .update({ enhanced_status: 'approved' })
    .in('poi_id', waitedFor)
    .eq('enhanced_status', 'ready')
    .select('id');
  if (approved?.length) process.stdout.write(`\r  approved ${approved.length} enhanced file(s)   `);

  // A city's or an area's film is its script cut by `plan`, never this pick
  // of photographs (phase1308). Until now a `tag` on such a run — after a late
  // photo fetch, say — wrote the community's kind of shot list over the plan,
  // and the board and the cut were of shots nobody had scripted.
  const { tagMayPickShots } = await import('../../apps/web/lib/cities/film-draft.js');
  if (
    !tagMayPickShots(
      scope.kind,
      (runRow?.step_results as Record<string, unknown> | undefined)?.photos,
    )
  ) {
    return photosResult;
  }

  const buckets = new Map<string, string>(
    scoped.map((l: { poi_id: string; intent_bucket: string }) => [l.poi_id, l.intent_bucket]),
  );
  const { computeFinalShots } = await import('../../apps/web/lib/poi/tour-steps/shots.js');
  const recomputed = await computeFinalShots(sb, poiIds, buckets, { scope, id: communityId });

  // Persist, or generate and assemble would read the empty list runPhotos
  // wrote before the enhancements landed.
  const { data: run } = await sb
    .from(scope.runsTable)
    .select('step_results')
    .eq('id', runId)
    .single();
  const sr = (run?.step_results ?? {}) as Record<string, unknown>;
  sr.photos = {
    ...((sr.photos as Record<string, unknown>) ?? {}),
    ...recomputed,
    resolved_poi_ids: poiIds,
    ran_at: new Date().toISOString(),
  };
  await sb.from(scope.runsTable).update({ step_results: sr }).eq('id', runId);
  return recomputed;
}

/**
 * The photographs the run's plan shows, enlarged now that they are chosen
 * (phase1550), so that its board is looked at and its clips are cut from the
 * large files (`enlargeShown`).
 */
async function enlargeFilm(
  // biome-ignore lint/suspicious/noExplicitAny: service client
  sb: any,
  scope: import('../../apps/web/lib/poi/tour-steps/scope.js').TourScope,
  runId: string,
): Promise<{ left: number; unfit: string[] }> {
  const { getRun } = await import('../../apps/web/lib/poi/tour-steps/shared.js');
  const { plannedShots } = await import('../../apps/web/lib/poi/tour-steps/shots.js');
  const { enlargeShown } = await import('../../apps/web/lib/poi/tour-steps/enlarged.js');
  const run = await getRun(sb, runId, scope);
  if (!run) throw new Error(`run ${runId} vanished`);
  const stills = plannedShots(run).filter((s) => s.engine !== 'footage');
  return enlargeShown(sb, [...new Set(stills.map((s) => s.photo_id))], {
    waiting: (n) => process.stdout.write(`\r  enhancing ${n} photo(s)…      `),
  });
}

/** One line per step — the full payloads are megabytes of shot lists. */
function summarise(step: Step, result: unknown): string {
  const r = (result ?? {}) as Record<string, unknown>;
  if (r.error) return `FAILED ${String(r.message ?? r.error)}`;
  switch (step) {
    case 'research': {
      const fell = r.fellBack as { to: 'memory' | 'map'; why: string } | undefined;
      if (!r.started) return 'reused previous result';
      if (!fell) return 'done';
      return `done\n  WARNING the web search gave no places (${fell.why}) — ${
        fell.to === 'memory'
          ? "they come from the model's memory, checked against the map"
          : 'the film gets nearby map places only'
      }`;
    }
    case 'facts':
      if (r.skipped) return `skipped — ${r.skipped}`;
      // Not a step that failed (`failedStep` reads "… FAILED"): the film goes on.
      if (r.not_asked)
        return `NOT ASKED ${String(r.not_asked).replace(/…/g, '...')}\n  the film goes on; the step asks again the next time it runs`;
      return `${r.asked ? 'asked' : 'asked before'}: ${r.found} fact(s), ${r.worded} in plain words`;
    case 'resolve':
      return `${r.resolved} resolved, ${r.dropped} dropped`;
    case 'photos':
      // Read `shots`, which the step has not returned since the fetch was
      // split from the plan — every run said "0 shots" (phase968).
      return `${r.fetched ?? 0} new Google photo(s), ${r.photoCount ?? 0} held for ${r.poiCount ?? 0} place(s)`;
    case 'ingest':
      if (r.pages_read !== undefined)
        return `${r.added ?? 0} photo(s) from ${r.pages_read} page(s) of the city's sites`;
      return `${r.added ?? 0} site photo(s) from ${r.pagesDone ?? 0} page(s)${
        r.pagesLeft ? `, ${r.pagesLeft} page(s) left — run ingest again` : ''
      }`;
    case 'page':
      // A community's page reads as its `explore` does; a city's by its parts.
      if (typeof r.links === 'number')
        return `${r.links} links${((r.warnings as string[] | undefined) ?? [])
          .map((w) => `\n  WARNING ${w}`)
          .join('')}`;
      return r.skipped
        ? `skipped — ${r.skipped}`
        : ((r.parts as Array<{ what: string; said: string }> | undefined) ?? [])
            .map((p) => `${p.what}: ${p.said}`)
            .join(' · ');
    case 'shots':
      return r.skipped
        ? `skipped — ${r.skipped}`
        : `${r.searched} wanted picture(s) searched: ${r.places} place(s) found, ${r.commons} Commons photo(s)`;
    case 'fingerprint':
      return `${r.hashed} photo(s) fingerprinted${r.failed ? `, ${r.failed} failed` : ''}, ${r.grouped ?? 0} photo(s) grouped into scenes`;
    case 'story':
      return r.skipped
        ? `skipped — ${r.skipped}`
        : `${r.beats} beats, ${r.seconds} s, ${r.highlights} highlights, ${r.order}${(
            (r.problems as string[] | undefined) ?? []
          )
            .map((p) => `\n  WARNING ${p}`)
            .join('')}`;
    case 'commons':
      return r.skipped
        ? `skipped — ${r.skipped}`
        : `${r.added} Commons photo(s) for ${r.places} place(s)`;
    case 'listings':
      if (r.neighbourhoods !== undefined)
        return `${r.added} photo(s) of ${r.neighbourhoods} neighbourhood(s), ${r.linked} filmed communit${r.linked === 1 ? 'y' : 'ies'} linked${
          r.lent === undefined ? '' : `, ${r.lent} place(s) of ${r.cities} city film(s) lent`
        }`;
      return r.skipped
        ? `skipped — ${r.skipped}`
        : `${r.added} community photo(s) from ${r.listings} FMLS listing(s)`;
    case 'schools':
      return r.skipped
        ? `skipped — ${r.skipped}`
        : `${r.added} photo(s) from ${(r.schools as unknown[] | undefined)?.length ?? 0} school site(s)`;
    case 'profile':
      return r.skipped
        ? `skipped — ${r.skipped}`
        : `${r.rankings} ranking(s), ${r.history} history, ${r.planning} plan(s), ${r.schools} school(s) stood; ${r.dropped} dropped; highlights: ${r.highlights}${(
            (r.warnings as string[] | undefined) ?? []
          )
            .map((w) => `\n  WARNING ${w}`)
            .join('')}`;
    case 'script':
      return r.skipped
        ? `skipped — ${r.skipped}`
        : `${r.lines} lines over ${r.shots} shots of ${r.places} places, ${r.seconds} s, ${r.order}, draft ${r.attempts}`;
    case 'section':
      return r.skipped
        ? `skipped — ${r.skipped}`
        : `${r.section}: ${(r.before as unknown[] | undefined)?.length ?? 0} line(s) → ${(r.after as unknown[] | undefined)?.length ?? 0}, ${r.kept} kept; cards ${((r.cards as string[] | undefined) ?? []).join(' · ') || 'none'}`;
    case 'cards':
      return r.skipped
        ? `skipped — ${r.skipped}`
        : `${r.before} → ${r.after} card(s) (${r.offered} offered): ${((r.cards as string[] | undefined) ?? []).join(' · ')}`;
    case 'tag':
      return `${r.tagged}/${r.total} tagged${
        r.unreached ? `, ${r.unreached} not reached — run tag again` : ''
      }${r.failed ? `, ${r.failed} failed` : ''}`;
    case 'around':
      if (r.dry) {
        const would = r.would_add as Array<{ name: string; kind: string }>;
        return `dry — research named ${r.named}, ${r.named_linked} linked already, ${r.named_found} found, ${would.length} would be added\n${would.map((w) => `    ${w.kind.padEnd(8)} ${w.name}`).join('\n')}`;
      }
      return r.skipped
        ? `skipped — ${r.skipped}`
        : `research named ${r.named ?? 0} (${r.named_linked ?? 0} linked already), ${r.added} new place(s), ${r.photos} photo(s), ${r.tagged} tagged, ${Object.keys((r.highlights as object | undefined) ?? {}).length} place note(s), ${r.written ?? 0} written now${r.notes_error ? ` (notes call failed: ${r.notes_error})` : ''}`;
    case 'plan': {
      // A city plan's warnings name the lines that will not fit their clips.
      const warnings = ((r.plan as { warnings?: unknown[] } | undefined)?.warnings ?? []).map(
        (w) =>
          typeof w === 'string'
            ? w
            : `${(w as { code?: string }).code ?? ''}: ${(w as { detail?: string }).detail ?? ''}`,
      );
      const { left = 0, unfit = [] } =
        (r.enlarged as { left?: number; unfit?: string[] } | undefined) ?? {};
      if (left > 0)
        warnings.push(`${left} photo(s) not enlarged: none was, for any place, in an hour`);
      if (unfit.length > 0)
        warnings.push(`enlarged, still too small or with words on: ${unfit.join(', ')}`);
      return `${toldLine(r)}${r.shots} shots${r.ownShots === undefined ? '' : ` (${r.ownShots} in the community)`}, ${r.approved} approved, ${r.unapproved} unapproved${warnings
        .map((w) => `\n  WARNING ${w}`)
        .join('')}`;
    }
    case 'retell':
      return `${toldLine(r)}${r.lines} lines over the same ${r.shots} shots, ${r.seconds} s${((r.warnings as string[] | undefined) ?? []).map((w) => `\n  WARNING ${w}`).join('')}`;
    case 'where':
      return r.after
        ? `first line ${r.words} words longer, film ${r.was} s → ${r.seconds} s\n  was: ${r.before}\n  now: ${r.after}`
        : String(r.skipped ?? r.message ?? '');
    case 'generate':
      return `${r.created} clips queued, ${r.requeued} requeued`;
    case 'explore':
      return r.skipped
        ? 'skipped'
        : `${r.links} links${((r.warnings as string[] | undefined) ?? [])
            .map((w) => `\n  WARNING ${w}`)
            .join('')}`;
    case 'assemble': {
      if (!r.approved) return 'not approved';
      const film = r.film as { status?: string; shots?: number; error?: string } | undefined;
      const planned = (r.ordered as unknown[] | undefined)?.length ?? 0;
      if (!film) return `enqueued ${planned} clips — worker renders it`;
      if (film.status !== 'ready') return `FAILED — ${film.error ?? film.status}`;
      return `${film.shots} of ${planned} shots in the film${
        film.shots === planned ? '' : '\n  WARNING the film is short of its plan'
      }${
        r.scriptOnRow
          ? `\n  its script is on the row now (the page's fundamentals: the ${r.scriptOnRow}'s)`
          : ''
      }${r.scriptNotOnRow ? `\n  WARNING its script is not on the row: ${r.scriptNotOnRow}` : ''}`;
    }
  }
}

/** How the film is told and why, when it is told from facts. */
function toldLine(r: Record<string, unknown>): string {
  const t = r.told as { key?: string; why?: string; theme?: string | null } | undefined;
  return t?.key ? `told as ${t.key} (${t.why})${t.theme ? `, turns on: ${t.theme}` : ''}\n  ` : '';
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
