/**
 * Storyboards as the reviewers see them (phase1032): opened when a film's plan
 * is made, held by one reviewer at a time, passed (rendered, then put on show
 * — one step since phase1042) or sent back (the marked shots replaced).
 *
 * Everything here runs with the service key: from the /review routes after
 * `requireReviewer`, and from the Mac's scripts (CLAUDE.md §3). The Mac does
 * the minutes of work — re-plan, render and put on show — when a board leaves it
 * a `host_commands` row (`action = 'board'`); `scripts/admin/mac-report.ts`
 * runs it and moves the board on.
 */
import { sectionOf } from '@/lib/cities/chapters';
import type { FilmShot, NarrationSegment } from '@/lib/cities/film';
import { sameShots } from '@/lib/cities/film-draft';
import { BOARD_REASON_PREFIX, bindsEveryCity } from '@/lib/cities/photo-verdict';
import { reorderedCityFilm } from '@/lib/cities/reorder';
import { photoSizedUrl } from '@/lib/photos/sizes';
import { filmKind, inParts } from '@/lib/poi/tour-orchestrator/film-kind';
import { reorderedFilm } from '@/lib/poi/tour-orchestrator/reorder';
import { onScreenS } from '@/lib/poi/tour-orchestrator/scheduler';
import { isOffAir } from '@/lib/poi/tour-steps/assemble';
import { readScript, retellingRun, storeScript } from '@/lib/poi/tour-steps/city-draft';
import { COMMERCIAL_BUCKETS } from '@/lib/poi/tour-steps/photos';
import {
  type TourKind,
  type TourScope,
  assembliesTableOf,
  cityTablesOf,
  idColumnOf,
  runsTableOf,
  tourScopeOf,
} from '@/lib/poi/tour-steps/scope';
import { type RunRow, type TourDb, getRun, saveStep } from '@/lib/poi/tour-steps/shared';
import { HOST_NAME } from '@/lib/worker-hub/report';
import {
  type BoardGroup,
  type BoardState,
  HOLD_MS,
  type ShotGroup,
  groupShots,
  heldByOther,
  isPhotoProblem,
  newSince,
  toSwap,
} from './board-view';
import { chineseLines, chineseOfRuns } from './chinese';
import { type BoardFact, type BoardFacts, dropFacts, readFacts } from './facts';
import { type Order, orderOf, sameOrder } from './order';
import { type Level, levelOf } from './queue-view';

/** A board's kind is its film's: a community's, a city's, or a metro area's (phase1303). */
export type BoardKind = TourKind;
export const scopeOf = (kind: BoardKind): TourScope => tourScopeOf(kind);
/** The board's column that holds its place: named as its scope's owning FK is. */
const ownerColumn = (kind: BoardKind) => scopeOf(kind).idColumn;
/** `{ <that column>: id }` for a new board. */
const placedAt = (kind: BoardKind, id: string) =>
  kind === 'community'
    ? { community_id: id }
    : kind === 'city'
      ? { city_id: id }
      : { metro_area_id: id };
const OWNER_COLUMNS = ['community_id', 'city_id', 'metro_area_id'] as const;

/** What the Mac is asked to do for a board. */
export const BOARD_COMMANDS = ['replan', 'render', 'live', 'resource', 'retell'] as const;
export type BoardCommand = (typeof BOARD_COMMANDS)[number];

/** Ids per `.in()` read: a filter of ~600 uuids is a URL the API refuses. */
const IN_CHUNK = 100;
const chunks = <T>(xs: T[]): T[][] =>
  Array.from({ length: Math.ceil(xs.length / IN_CHUNK) }, (_, i) =>
    xs.slice(i * IN_CHUNK, (i + 1) * IN_CHUNK),
  );

interface PlanShot {
  photo_id: string;
  poi_id?: string | null;
  poi_name?: string | null;
  label?: string | null;
  bucket?: string | null;
  engine?: string | null;
  duration_s?: number | null;
  label_distance?: string | null;
  callout?: {
    big?: string;
    label?: string;
    /** A plan of phase1424–1443 may hold a line's figures as one list card: the rows `up`..`to` arrived on this photograph. */
    rows?: Array<{ big: string; label: string }>;
    up?: number;
    to?: number;
  } | null;
}
/** The figure a photograph brings on screen, as the board prints it under the photograph. */
function cardWords(card: PlanShot['callout']): string | null {
  const said = card?.rows
    ? card.rows.slice(card.up ?? 0, card.to ?? card.rows.length)
    : card?.big
      ? [{ big: card.big, label: card.label ?? '' }]
      : [];
  return said.length ? said.map((r) => `${r.big} · ${r.label}`).join(' / ') : null;
}
interface PlanStep {
  shots?: PlanShot[];
  narration?: {
    segments?: Array<{ text?: string; startClip?: number; endClip?: number }>;
    /** Its lines in Chinese, by their English (`scripts/admin/board-chinese.ts`). */
    zh?: Record<string, string>;
  };
}

/**
 * The plans of these runs, by run id. The plan alone, never the whole of
 * `step_results`: that is some 400 KB a run, most of it the places it
 * resolved, and the list on /review reads ten at once.
 */
async function plansOf(sb: TourDb, kind: BoardKind, runIds: string[]) {
  const reads = await Promise.all(
    chunks([...new Set(runIds)]).map((part) =>
      sb
        .from(runsTableOf(scopeOf(kind)))
        .select('id, photos:step_results->photos')
        .in('id', part),
    ),
  );
  const out = new Map<string, PlanStep>();
  for (const { data, error } of reads) {
    if (error) throw new Error(error.message);
    for (const r of (data ?? []) as unknown as Array<{ id: string; photos: PlanStep | null }>)
      out.set(r.id, r.photos ?? {});
  }
  return out;
}

/** The shots of a community run's plan taken inside the community. */

export async function ownShotsOf(sb: TourDb, runId: string): Promise<number> {
  const plan = (await plansOf(sb, 'community', [runId])).get(runId);
  return (plan?.shots ?? []).filter((s) => s.bucket === 'amenities').length;
}

/**
 * Whether a board's run still holds the plan the board shows: the same
 * photographs in the same order (phase1308). A render cuts what was passed,
 * so the Mac asks before it does: a run planned again since the pass shows
 * its new plan on a board first.
 */
export async function planIsTheBoards(
  sb: TourDb,
  board: Pick<BoardRow, 'kind' | 'run_id' | 'photo_ids'>,
): Promise<boolean> {
  const plan = (await plansOf(sb, board.kind as BoardKind, [board.run_id])).get(board.run_id);
  return sameShots(board.photo_ids, plan?.shots);
}

/**
 * A new board for a place's run: the shots its plan holds now. Any board still
 * open for the place is closed — the newest plan is the one to look at —
 * unless it is this very plan, still waiting, which is returned as it is.
 */
export async function openBoard(
  sb: TourDb,
  kind: BoardKind,
  placeId: string,
  runId: string,
  note: string | null = null,
) {
  const shots = (await plansOf(sb, kind, [runId])).get(runId)?.shots ?? [];
  if (shots.length === 0) throw new Error('that run has no plan to show');
  const owner = ownerColumn(kind);
  // The same plan already waiting is that board, not a new version: the batch
  // opens one and `film:review board` may be run over the same films.
  const ids = shots.map((s) => s.photo_id);
  const { data: open } = await sb
    .from('film_boards')
    .select('id, version, run_id, photo_ids')
    .eq(owner, placeId)
    .eq('state', 'review')
    .maybeSingle();
  if (open && !note && open.run_id === runId && open.photo_ids.join() === ids.join()) {
    return open;
  }
  const { data: last } = await sb
    .from('film_boards')
    .select('version')
    .eq(owner, placeId)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle();
  const closed = await sb
    .from('film_boards')
    .update({ state: 'closed', updated_at: new Date().toISOString() })
    .eq(owner, placeId)
    .neq('state', 'closed');
  if (closed.error) throw new Error(closed.error.message);
  const { data, error } = await sb
    .from('film_boards')
    .insert({
      kind,
      ...placedAt(kind, placeId),
      run_id: runId,
      version: (last?.version ?? 0) + 1,
      photo_ids: ids,
      note,
    })
    .select('id, version, photo_ids')
    .single();
  if (error) throw new Error(error.message);
  return data;
}

/** Leave the Mac a board's next piece of work. */
export async function askMac(
  sb: TourDb,
  boardId: string,
  command: BoardCommand,
  requestedBy: string | null,
) {
  const { error } = await sb.from('host_commands').insert({
    host: HOST_NAME,
    action: 'board',
    target: command,
    args: { boardId },
    requested_by: requestedBy,
  });
  if (error) throw new Error(error.message);
}

// ─── reads ─────────────────────────────────────────────────────────────────

export interface QueueItem {
  id: string;
  kind: BoardKind;
  level: Level;
  name: string;
  /** The city it is in; a city's film, its own name; an area, none. */
  city: string | null;
  place: string;
  slug: string;
  state: BoardState;
  version: number;
  shots: number;
  fresh: number;
  thumbs: string[];
  heldBy: string | null;
  heldMine: boolean;
  error: string | null;
  note: string | null;
  who: string | null;
  at: string;
  /** When this board came in to be reviewed. */
  cameIn: string;
  /** The cut's Stream uid, once rendered. */
  stream: string | null;
  /** The owner let it go on show without footage of the community itself (phase1068). */
  withoutOwnFootage: boolean;
}

type BoardRow = {
  id: string;
  kind: string;
  community_id: string | null;
  city_id: string | null;
  metro_area_id: string | null;
  run_id: string;
  version: number;
  photo_ids: string[];
  state: string;
  error: string | null;
  note: string | null;
  held_by: string | null;
  held_at: string | null;
  passed_by: string | null;
  passed_at: string | null;
  assembly_id: string | null;
  shown_by: string | null;
  shown_at: string | null;
  created_at: string;
  updated_at: string;
};
const BOARD_COLUMNS =
  'id, kind, community_id, city_id, metro_area_id, run_id, version, photo_ids, state, error, note, held_by, held_at, passed_by, passed_at, assembly_id, shown_by, shown_at, created_at, updated_at';

async function placesOf(sb: TourDb, boards: BoardRow[]) {
  const ids = (k: (typeof OWNER_COLUMNS)[number]) => [
    ...new Set(boards.map((b) => b[k]).filter((x): x is string => Boolean(x))),
  ];
  const [communities, cities, areas] = await Promise.all([
    Promise.all(
      chunks(ids('community_id')).map((part) =>
        sb
          .from('communities')
          .select('id, name, slug, city, state, film_without_own_footage_at')
          .in('id', part),
      ),
    ),
    Promise.all(
      chunks(ids('city_id')).map((part) =>
        sb.from('cities').select('id, name, slug, county, geo_unit_id').in('id', part),
      ),
    ),
    Promise.all(
      chunks(ids('metro_area_id')).map((part) =>
        sb.from('metro_areas').select('id, name, slug, states').in('id', part),
      ),
    ),
  ]);
  const out = new Map<
    string,
    {
      name: string;
      slug: string;
      place: string;
      level: Level;
      city: string | null;
      withoutOwnFootage?: boolean;
    }
  >();
  for (const c of communities.flatMap((r) => r.data ?? []) as Array<{
    id: string;
    name: string;
    slug: string;
    city: string | null;
    state: string | null;
    film_without_own_footage_at: string | null;
  }>)
    out.set(c.id, {
      name: c.name,
      slug: c.slug,
      place: c.city ?? '',
      level: 'community',
      city: c.city,
      withoutOwnFootage: Boolean(c.film_without_own_footage_at),
    });
  for (const c of cities.flatMap((r) => r.data ?? []) as Array<{
    id: string;
    name: string;
    slug: string;
    county: string | null;
    geo_unit_id: string | null;
  }>) {
    const level = levelOf('city', c.geo_unit_id);
    out.set(c.id, {
      name: c.name,
      slug: c.slug,
      place: c.county ? `${c.county} County` : '',
      level,
      city: level === 'city' ? c.name : null,
    });
  }
  for (const a of areas.flatMap((r) => r.data ?? []) as Array<{
    id: string;
    name: string;
    slug: string;
    states: string[] | null;
  }>)
    out.set(a.id, {
      name: a.name,
      slug: a.slug,
      place: (a.states ?? []).join(' · '),
      level: 'area',
      city: null,
    });
  return out;
}

async function agentNames(sb: TourDb, ids: Array<string | null>) {
  const want = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (want.length === 0) return new Map<string, string>();
  const { data } = await sb.from('agents').select('id, name').in('id', want);
  return new Map((data ?? []).map((a) => [a.id, a.name.split(' ')[0] ?? a.name]));
}

async function photoPaths(sb: TourDb, ids: string[]) {
  const out = new Map<
    string,
    {
      path: string;
      /** When the enhanced file was last written: it is rewritten in place. */
      at: string | null;
      source: string;
      fmls: boolean;
      pins: number;
      words: number;
      cleaned: boolean;
    }
  >();
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await sb
      .from('poi_photos')
      .select(
        'id, source, attribution, storage_path, enhanced_path, enhanced_at, ai_tags, enhanced_meta',
      )
      .in('id', ids.slice(i, i + 100));
    for (const r of data ?? []) {
      const tags = (r.ai_tags ?? {}) as { pins?: unknown[]; text?: unknown[] };
      const meta = (r.enhanced_meta ?? {}) as Record<string, unknown>;
      out.set(r.id, {
        path: r.enhanced_path ?? r.storage_path ?? '',
        at: r.enhanced_path ? r.enhanced_at : null,
        source: r.source ?? '',
        fmls: Boolean((r.attribution as { fmls?: unknown } | null)?.fmls),
        pins: tags.pins?.length ?? 0,
        words: tags.text?.length ?? 0,
        cleaned: 'pins_removed' in meta || 'text_removed' in meta,
      });
    }
  }
  return out;
}

const placeIdOf = (b: Pick<BoardRow, (typeof OWNER_COLUMNS)[number]>) =>
  (b.metro_area_id ?? b.city_id ?? b.community_id) as string;

/**
 * What a person has already looked at of each board's place, by board id: the
 * photos of every earlier version passed, or sent back with marks (`seen`),
 * and of the last of those alone (`last`). The version just before will not
 * do: the pipeline may plan a film again while its board waits, and then what
 * nobody has seen would not be "new". The same rule as `photo:review`'s.
 */
interface Before {
  seen: string[];
  last: string[];
}
async function judgedBefore(sb: TourDb, boards: BoardRow[]): Promise<Map<string, Before>> {
  const later = boards.filter((b) => b.version > 1);
  const reads = await Promise.all(
    OWNER_COLUMNS.flatMap((owner) =>
      // A place holds a dozen versions at most: 50 places stay under the API's 1000 rows.
      Array.from({ length: Math.ceil(later.length / 50) }, (_, i) =>
        later
          .slice(i * 50, (i + 1) * 50)
          .map((b) => b[owner])
          .filter((x): x is string => Boolean(x)),
      )
        .filter((ids) => ids.length > 0)
        .map((ids) =>
          sb
            .from('film_boards')
            .select(
              'community_id, city_id, metro_area_id, version, photo_ids, passed_at, film_board_marks(id)',
            )
            .in(owner, ids)
            .order('version', { ascending: false }),
        ),
    ),
  );
  const judged = new Map<string, Array<{ version: number; photoIds: string[] }>>();
  for (const { data, error } of reads) {
    if (error) throw new Error(error.message);
    for (const r of data ?? []) {
      if (!r.passed_at && r.film_board_marks.length === 0) continue;
      const of = placeIdOf(r);
      judged.set(of, [...(judged.get(of) ?? []), { version: r.version, photoIds: r.photo_ids }]);
    }
  }
  const out = new Map<string, Before>();
  for (const b of later) {
    const earlier = (judged.get(placeIdOf(b)) ?? []).filter((v) => v.version < b.version);
    const last = earlier[0];
    if (last) out.set(b.id, { seen: earlier.flatMap((v) => v.photoIds), last: last.photoIds });
  }
  return out;
}

/** The cuts' Stream uids by assembly id, for every board on show at once. */
async function streamsOf(sb: TourDb, boards: BoardRow[]) {
  const out = new Map<string, string>();
  for (const kind of ['community', 'city', 'area'] as const) {
    const ids = [
      ...new Set(
        boards
          .filter((b) => b.kind === kind && (b.state === 'show' || b.state === 'live'))
          .map((b) => b.assembly_id)
          .filter((x): x is string => Boolean(x)),
      ),
    ];
    const reads = await Promise.all(
      chunks(ids).map((part) =>
        sb
          .from(assembliesTableOf(scopeOf(kind)))
          .select('id, cf_stream_uid')
          .in('id', part),
      ),
    );
    for (const r of reads.flatMap(
      (x) => (x.data ?? []) as Array<{ id: string; cf_stream_uid: string | null }>,
    ))
      if (r.cf_stream_uid) out.set(r.id, r.cf_stream_uid);
  }
  return out;
}

/**
 * Every open board — On show is every film on show, not a week's worth
 * (owner 2026-12-19: 「这里要包括所有的」) — paged past the API's 1000-row cap.
 */
export async function readQueue(
  sb: TourDb,
  me: string,
  /** What only a card shows: four photos and how many are new. The list reads its page's own. */
  cards: boolean,
): Promise<QueueItem[]> {
  const boards: BoardRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from('film_boards')
      .select(BOARD_COLUMNS)
      .neq('state', 'closed')
      .order('updated_at', { ascending: false })
      .order('id')
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    boards.push(...((data ?? []) as BoardRow[]));
    if ((data ?? []).length < 1000) break;
  }
  const [places, names, paths, streams, before] = await Promise.all([
    placesOf(sb, boards),
    agentNames(
      sb,
      boards.flatMap((b) => [b.held_by, b.passed_by, b.shown_by]),
    ),
    photoPaths(sb, cards ? [...new Set(boards.flatMap((b) => b.photo_ids.slice(0, 4)))] : []),
    streamsOf(sb, cards ? boards : []),
    judgedBefore(sb, cards ? boards.filter((b) => b.state === 'review') : []),
  ]);
  const now = Date.now();
  return boards.map((b) => {
    const kind = b.kind as BoardKind;
    const place = places.get(placeIdOf(b));
    const held = b.state === 'review' && heldByOther(b, me, now);
    const who = b.state === 'review' ? null : b.state === 'show' ? b.shown_by : b.passed_by;
    return {
      id: b.id,
      kind,
      level: place?.level ?? kind,
      name: place?.name ?? '—',
      city: place?.city ?? null,
      place: place?.place ?? '',
      slug: place?.slug ?? '',
      state: b.state as BoardState,
      version: b.version,
      shots: b.photo_ids.length,
      fresh: newSince(b.photo_ids, before.get(b.id)?.seen ?? null).size,
      thumbs: b.photo_ids.slice(0, 4).flatMap((id) => {
        const p = paths.get(id);
        return p?.path ? [photoSizedUrl(p.path, 'square', p.at)] : [];
      }),
      heldBy: held && b.held_by ? (names.get(b.held_by) ?? 'someone') : null,
      heldMine: b.held_by === me && !heldByOther(b, me, now) && b.state === 'review',
      error: b.error,
      note: b.note,
      who: who ? (names.get(who) ?? null) : null,
      at: b.shown_at ?? b.passed_at ?? b.updated_at,
      cameIn: b.created_at,
      stream:
        (b.state === 'show' || b.state === 'live') && b.assembly_id
          ? (streams.get(b.assembly_id) ?? null)
          : null,
      withoutOwnFootage: place?.withoutOwnFootage ?? false,
    };
  });
}

/**
 * Communities whose film the owner let go on show without footage of the
 * community itself (phase1068, 2026-12-19: 「没有社区内容也上线 但是内部我们要
 * 标记track」) — the list kept on /review until the footage comes and the mark
 * is cleared.
 */
export async function readWithoutOwnFootage(
  sb: TourDb,
): Promise<Array<{ name: string; slug: string; place: string; since: string }>> {
  const { data, error } = await sb
    .from('communities')
    .select('name, slug, city, film_without_own_footage_at')
    .not('film_without_own_footage_at', 'is', null)
    .order('name');
  if (error) throw new Error(error.message);
  return (data ?? []).map((c) => ({
    name: c.name,
    slug: c.slug,
    place: c.city ?? '',
    since: c.film_without_own_footage_at as string,
  }));
}

export interface BoardShot {
  n: number;
  photoId: string;
  url: string;
  /** The photo as the film frames it, small; and as wide as most photos are. */
  thumb: string;
  tile: string;
  label: string;
  kind: string;
  /** What kind of place it shows (`filmKind`), of a community's film; the part its line is told in, of a city's or a metro area's. */
  group: ShotGroup | null;
  distance: string;
  source: string;
  paid: boolean;
  fresh: boolean;
  flag: string | null;
  flagBad: boolean;
  card: string | null;
}

export interface BoardDetail {
  id: string;
  kind: BoardKind;
  level: Level;
  name: string;
  place: string;
  slug: string;
  state: BoardState;
  version: number;
  note: string | null;
  error: string | null;
  heldBy: string | null;
  /** When it came in to be reviewed, was passed, and went on show; and by whom. */
  cameIn: string;
  passedAt: string | null;
  passedBy: string | null;
  shownAt: string | null;
  shownBy: string | null;
  withoutOwnFootage: boolean;
  shots: BoardShot[];
  groups: BoardGroup[];
  /** It came with its photos put together, by kind or by the parts of the film: each is headed by its name. */
  byKind: boolean;
  own: number;
  seconds: number;
  gone: number;
  stream: string | null;
  /** What research found about the community itself, less what a reviewer dropped (phase1288). */
  facts: BoardFacts | null;
  /** The plan moved since this board was opened: it cannot be judged as shown, and has no lines. */
  stale: boolean;
}

const SOURCE: Record<string, string> = {
  google_places: 'Google',
  google_streetview: 'Street View',
  community_site: 'Community site',
  school_site: 'School site',
  city_site: 'City site',
  wikimedia_commons: 'Commons',
  agent_upload: 'Uploaded',
};

export async function readBoard(
  sb: TourDb,
  id: string,
  me: string,
  zh = false,
): Promise<BoardDetail | null> {
  return (await readBoards(sb, [id], me, zh))[0] ?? null;
}

/** What Google says each of these places is, by its id: what a photo's kind is told by. */
async function typesOf(sb: TourDb, ids: readonly string[]) {
  const reads = await Promise.all(
    chunks([...new Set(ids)]).map((part) =>
      sb.from('pois').select('id, primary_type, types').in('id', part),
    ),
  );
  return new Map(
    reads.flatMap(({ data, error }) => {
      if (error) throw new Error(error.message);
      return data.map((p) => [p.id, p] as const);
    }),
  );
}

/**
 * These boards with every shot and line, in the order asked for: one, or a page
 * of the list. With `zh`, their lines and facts in Chinese beside the English,
 * wherever they have been written (`chinese.ts`).
 */
export async function readBoards(
  sb: TourDb,
  ids: string[],
  me: string,
  zh = false,
): Promise<BoardDetail[]> {
  if (ids.length === 0) return [];
  const { data, error } = await sb.from('film_boards').select(BOARD_COLUMNS).in('id', ids);
  if (error) throw new Error(error.message);
  const byId = new Map(((data ?? []) as BoardRow[]).map((b) => [b.id, b]));
  const boards = ids.flatMap((id) => byId.get(id) ?? []);
  const runs = (kind: BoardKind) =>
    plansOf(
      sb,
      kind,
      boards.filter((b) => b.kind === kind).map((b) => b.run_id),
    );
  const [places, names, paths, before, streams, facts, communityPlans, cityPlans, areaPlans] =
    await Promise.all([
      placesOf(sb, boards),
      agentNames(
        sb,
        boards.flatMap((b) => [b.held_by, b.passed_by, b.shown_by]),
      ),
      photoPaths(sb, [...new Set(boards.flatMap((b) => b.photo_ids))]),
      judgedBefore(sb, boards),
      streamsOf(sb, boards),
      readFacts(sb, boards),
      runs('community'),
      runs('city'),
      runs('area'),
    ]);
  const plansByKind = { community: communityPlans, city: cityPlans, area: areaPlans };
  const [types, saidZh, factsZh] = await Promise.all([
    typesOf(
      sb,
      [...communityPlans.values()].flatMap((p) => (p.shots ?? []).flatMap((s) => s.poi_id ?? [])),
    ),
    zh ? linesInChinese(sb, plansByKind) : null,
    zh
      ? chineseLines(
          sb,
          [...facts.values()].flatMap((f) =>
            [...f.good, ...f.watch].flatMap((x) => [x.line, x.why]),
          ),
        )
      : null,
  ]);
  const nameOf = (id: string | null) => (id ? (names.get(id) ?? 'someone') : null);
  const now = Date.now();
  return boards.map((b) => {
    const kind = b.kind as BoardKind;
    const plan = plansByKind[kind].get(b.run_id) ?? {};
    const planned = plan.shots ?? [];
    const place = places.get(placeIdOf(b));
    const looked = before.get(b.id) ?? null;
    // The lines are the plan's: a run planned again since has none for these shots.
    const stale = planned.map((s) => s.photo_id).join() !== b.photo_ids.join();
    const said = saidZh?.get(`${kind} ${b.run_id}`);
    const shots = shotsOf(b, planned, paths, looked?.seen ?? null, types);
    return {
      id: b.id,
      kind,
      level: place?.level ?? kind,
      name: place?.name ?? '—',
      place: place?.place ?? '',
      slug: place?.slug ?? '',
      state: b.state as BoardState,
      version: b.version,
      note: b.note,
      error: b.error,
      heldBy: b.state === 'review' && heldByOther(b, me, now) ? nameOf(b.held_by) : null,
      cameIn: b.created_at,
      passedAt: b.passed_at,
      passedBy: nameOf(b.passed_by),
      shownAt: b.shown_at,
      shownBy: nameOf(b.shown_by),
      withoutOwnFootage: place?.withoutOwnFootage ?? false,
      shots,
      groups: stale
        ? [{ say: null, from: 1, to: b.photo_ids.length }]
        : groupShots(b.photo_ids.length, plan.narration?.segments ?? []).map((g) => {
            const words = g.say ? said?.get(g.say) : undefined;
            // A city's and a metro area's film is told in parts, each line in one of them.
            const part = kind === 'community' ? undefined : partOf(planned[g.from - 1]?.bucket);
            return { ...g, ...(words ? { zh: words } : {}), ...(part ? { part } : {}) };
          }),
      byKind:
        kind === 'community'
          ? inParts(shots.map((s) => s.group ?? undefined))
          : shots.every((s) => s.group),
      own: planned.filter((s) => s.bucket === 'amenities').length,
      seconds: planned.length
        ? Math.round(onScreenS(planned.map((s) => Number(s.duration_s ?? 0))))
        : 0,
      gone: looked ? looked.last.filter((x) => !b.photo_ids.includes(x)).length : 0,
      stream: (b.assembly_id && streams.get(b.assembly_id)) || null,
      facts: withChinese(facts.get(b.id) ?? null, factsZh),
      stale,
    };
  });
}

/** Every run's lines in Chinese, by its kind and id. */
async function linesInChinese(sb: TourDb, plans: Record<BoardKind, Map<string, PlanStep>>) {
  const all = await Promise.all(
    (Object.keys(plans) as BoardKind[]).map(async (kind) => {
      const runs = [...plans[kind]].map(([id, plan]) => ({
        id,
        lines: (plan.narration?.segments ?? []).flatMap((s) => s.text?.trim() || []),
        ...(plan.narration?.zh ? { zh: plan.narration.zh } : {}),
      }));
      return [...(await chineseOfRuns(sb, kind, runs))].map(
        ([id, said]) => [`${kind} ${id}`, said] as const,
      );
    }),
  );
  return new Map(all.flat());
}

/** A board's facts with what of them there is in Chinese beside each. PURE. */
function withChinese(
  facts: BoardFacts | null,
  said: ReadonlyMap<string, string> | null,
): BoardFacts | null {
  if (!facts || !said) return facts;
  const both = (f: BoardFact): BoardFact => {
    const line = said.get(f.line);
    const why = said.get(f.why);
    return line || why ? { ...f, zh: { ...(line ? { line } : {}), ...(why ? { why } : {}) } } : f;
  };
  return { ...facts, good: facts.good.map(both), watch: facts.watch.map(both) };
}

/** The part of a city's or a metro area's film that a shot is in, by the chapter its plan has it under. */
const partOf = (bucket: string | null | undefined) => (bucket ? sectionOf(bucket)?.key : undefined);

function shotsOf(
  b: BoardRow,
  planned: PlanShot[],
  paths: Awaited<ReturnType<typeof photoPaths>>,
  seen: string[] | null,
  types: Awaited<ReturnType<typeof typesOf>>,
): BoardShot[] {
  const byId = new Map(planned.map((s) => [s.photo_id, s]));
  const fresh = newSince(b.photo_ids, seen);
  return b.photo_ids.map((photoId, i) => {
    const s = byId.get(photoId);
    const p = paths.get(photoId);
    const marked = (p?.pins ?? 0) > 0 || (p?.words ?? 0) > 0;
    const kindOf =
      b.kind !== 'community'
        ? ''
        : s?.bucket === 'amenities'
          ? 'In community'
          : s?.bucket && COMMERCIAL_BUCKETS.has(s.bucket)
            ? 'Shops'
            : 'Nearby';
    return {
      n: i + 1,
      photoId,
      url: p?.path ? photoSizedUrl(p.path, 'full', p.at) : '',
      thumb: p?.path ? photoSizedUrl(p.path, 'frame', p.at) : '',
      tile: p?.path ? photoSizedUrl(p.path, 'around', p.at) : '',
      label: s?.label ?? s?.poi_name ?? '',
      kind: kindOf,
      group:
        b.kind === 'community' && s
          ? filmKind({
              bucket: s.bucket,
              primaryType: types.get(s.poi_id ?? '')?.primary_type,
              types: types.get(s.poi_id ?? '')?.types,
              name: s.label ?? s.poi_name ?? '',
            })
          : (partOf(s?.bucket) ?? null),
      distance: s?.label_distance ?? '',
      source: p?.fmls ? 'FMLS' : (SOURCE[p?.source ?? ''] ?? p?.source ?? ''),
      paid: s?.engine === 'seedance',
      fresh: fresh.has(photoId),
      flag: marked
        ? `${p?.pins ? 'Map pin' : 'Overlaid words'} ${p?.cleaned ? 'removed' : 'NOT removed'}`
        : null,
      flagBad: marked && !p?.cleaned,
      card: cardWords(s?.callout),
    };
  });
}

// ─── writes ────────────────────────────────────────────────────────────────

/**
 * Take a board to review, or keep it: free, mine, or left alone past the hold
 * time. One statement, so two reviewers opening it together cannot both win.
 */
export async function holdBoard(sb: TourDb, id: string, me: string): Promise<boolean> {
  const stale = new Date(Date.now() - 30 * 60_000).toISOString();
  const now = new Date().toISOString();
  const { data, error } = await sb
    .from('film_boards')
    .update({ held_by: me, held_at: now })
    .eq('id', id)
    .eq('state', 'review')
    .or(`held_by.is.null,held_by.eq.${me},held_at.lt.${stale}`)
    .select('id');
  if (error) throw new Error(error.message);
  return (data ?? []).length === 1;
}

export async function releaseBoard(sb: TourDb, id: string, me: string) {
  await sb
    .from('film_boards')
    .update({ held_by: null, held_at: null })
    .eq('id', id)
    .eq('held_by', me);
}

async function boardOf(sb: TourDb, id: string) {
  const { data } = await sb.from('film_boards').select(BOARD_COLUMNS).eq('id', id).maybeSingle();
  const b = data as BoardRow | null;
  if (!b) throw new BoardError(404, 'no such board');
  return b;
}

export class BoardError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * This board's photos refused for every film since it was planned (`toSwap`):
 * a refusal binds the plans made after it, not the boards already open.
 */
export async function refusedOn(
  sb: TourDb,
  board: Pick<BoardRow, 'kind' | 'created_at' | 'photo_ids'>,
): Promise<string[]> {
  const reads = await Promise.all(
    chunks(board.photo_ids).map((part) =>
      sb
        .from('poi_photos')
        .select('id, rejection_reason, reviewed_at')
        .eq('status', 'rejected')
        .in('id', part),
    ),
  );
  const refused = new Map<string, string | null>();
  for (const { data, error } of reads) {
    if (error) throw new Error(error.message);
    for (const r of data ?? [])
      if (bindsEveryCity(r.rejection_reason)) refused.set(r.id, r.reviewed_at);
  }
  return toSwap(board, refused);
}

/**
 * Refused photos out of every board still waiting (phase1280; owner 2026-12-25,
 * having sent one picture back four times: 「这个照片本身我已经拒绝很多次了
 * 为啥一直出现？」): each such board goes to the Mac as a send-back does, which
 * swaps those shots and keeps every other. A board somebody is marking is left
 * to them: its pass, or its send-back, swaps them too. Returns how many went.
 */
export async function swapRefused(
  sb: TourDb,
  photoIds: string[],
  requestedBy: string | null,
): Promise<number> {
  const boards = new Map<string, BoardRow>();
  for (const part of chunks(photoIds)) {
    const { data, error } = await sb
      .from('film_boards')
      .select(BOARD_COLUMNS)
      .eq('state', 'review')
      .overlaps('photo_ids', part);
    if (error) throw new Error(error.message);
    for (const b of (data ?? []) as BoardRow[]) boards.set(b.id, b);
  }
  let went = 0;
  for (const b of boards.values()) {
    if ((await refusedOn(sb, b)).length === 0) continue;
    const { data, error } = await sb
      .from('film_boards')
      .update({
        state: 'fixing',
        held_by: null,
        held_at: null,
        error: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', b.id)
      .eq('state', 'review')
      .or(`held_by.is.null,held_at.lt.${new Date(Date.now() - HOLD_MS).toISOString()}`)
      .select('id');
    if (error) throw new Error(error.message);
    if ((data ?? []).length === 0) continue;
    await askMac(sb, b.id, 'replan', requestedBy);
    went += 1;
  }
  return went;
}

/**
 * The same for whatever a person refused in the last day, wherever they did
 * (the Mac, every five minutes): a board opened from a plan made before the
 * refusal, and one whose reviewer marked it and left.
 */
export async function sweepRefused(sb: TourDb): Promise<number> {
  const { data, error } = await sb
    .from('poi_photos')
    .select('id')
    .eq('status', 'rejected')
    .like('rejection_reason', `${BOARD_REASON_PREFIX}%`)
    .gt('reviewed_at', new Date(Date.now() - 24 * 60 * 60_000).toISOString());
  if (error) throw new Error(error.message);
  return swapRefused(
    sb,
    (data ?? []).map((r) => r.id),
    null,
  );
}

/**
 * Pass: the film is rendered as shown and put on show. A board still holding a
 * photo refused elsewhere has it swapped first (`swapping`), and comes back
 * with the new photo alone to look at.
 */
export async function passBoard(
  sb: TourDb,
  id: string,
  me: string,
  userId: string | null,
): Promise<{ swapping: number }> {
  const b = await boardOf(sb, id);
  if (b.state !== 'review') throw new BoardError(409, 'this board is not waiting for review');
  if (heldByOther(b, me, Date.now())) throw new BoardError(409, 'someone else is reviewing it');
  const swapping = (await refusedOn(sb, b)).length;
  const now = new Date().toISOString();
  const { error } = await sb
    .from('film_boards')
    .update({
      state: swapping > 0 ? 'fixing' : 'rendering',
      passed_by: me,
      passed_at: now,
      held_by: null,
      held_at: null,
      error: null,
      updated_at: now,
    })
    .eq('id', id)
    .eq('state', 'review');
  if (error) throw new Error(error.message);
  await askMac(sb, id, swapping > 0 ? 'replan' : 'render', userId);
  return { swapping };
}

/**
 * A board's photographs in the order the reviewer gave them (phase1392; owner
 * 2026-12-28: 「应该允许拖拉照片人工调整顺序 尤其是选择第一张」): the run's film is put
 * in it, its lines as they are (`reorderedFilm`; `reorderCity` for a city's and
 * a metro area's), and the board shows it. Sent with the board's answer, so what
 * is passed is what was looked at. An order already taken is taken again without
 * a change: the answer after it may have been refused.
 *
 * A film put in order by a person is not put together by kind again when it is
 * told again (`retold.regroup`).
 */
export async function reorderBoard(sb: TourDb, id: string, me: string, order: Order) {
  const b = await boardOf(sb, id);
  if (b.state !== 'review') throw new BoardError(409, 'this board is not waiting for review');
  if (heldByOther(b, me, Date.now())) throw new BoardError(409, 'someone else is reviewing it');
  const run = await getRun(sb, b.run_id, scopeOf(b.kind as BoardKind));
  const step = run?.step_results.photos as unknown as
    | {
        shots?: Array<{ photo_id: string; duration_s: number }>;
        narration?: { segments?: Array<{ text?: string; startClip?: number; endClip?: number }> };
        story?: { retold?: unknown };
      }
    | undefined;
  const film = { shots: step?.shots ?? [], segments: step?.narration?.segments ?? [] };
  const stale = new BoardError(409, 'this board changed since the page was opened: reload it');
  if (!run || !sameShots(b.photo_ids, film.shots)) throw stale;
  const now = orderOf({
    shots: film.shots.map((s) => ({ photoId: s.photo_id })),
    groups: groupShots(film.shots.length, film.segments),
  });
  const photosOf = (o: Order) => JSON.stringify(o.map((l) => l.photos));
  if (sameOrder(order, now) || photosOf(order) === photosOf(now)) return;
  if (b.kind !== 'community') {
    if (!(await reorderCity(sb, b, run, order))) throw stale;
    return;
  }
  const put = reorderedFilm(film, order);
  if (!put) throw stale;
  const { shots, segments, sections } = put;
  await saveStep(sb, run, 'photos', {
    ...step,
    shots,
    narration: { ...step?.narration, segments, sections },
    ...(step?.story?.retold ? { story: { ...step.story, retold: { regroup: false } } } : {}),
  });
  const { error } = await sb
    .from('film_boards')
    .update({ photo_ids: shots.map((s) => s.photo_id), updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('state', 'review');
  if (error) throw new Error(error.message);
}

/**
 * The same for a city's film or a metro area's (phase1410): its plan, and the
 * script the plan was cut from, so a send-back after it plans the film in this
 * order. False when the script is no longer the one the board shows.
 *
 * The run of a film that has been cut is that film's record (phase1308): what
 * is put in order is the run of its re-telling, as for a send-back
 * (`mac-report.ts`), and the board is that run's from then on.
 */
async function reorderCity(sb: TourDb, b: BoardRow, run: RunRow, order: Order): Promise<boolean> {
  const step = run.step_results.photos as unknown as {
    shots: FilmShot[];
    narration: { segments: NarrationSegment[] };
    plan?: { city_film?: object };
  };
  const script = await readScript(sb, run);
  const put =
    script &&
    reorderedCityFilm(
      { shots: step.shots, segments: step.narration.segments, script: script.film },
      order,
    );
  if (!put) return false;
  const { runId } = await retellingRun(sb, run.scope, placeIdOf(b), run.id);
  const to = runId === run.id ? run : await getRun(sb, runId, run.scope);
  const kept = to && (await readScript(sb, to));
  if (!to || !kept) throw new Error(`run ${runId} has no script to put in order`);
  await storeScript(sb, to, kept.from, put.script);
  await saveStep(sb, to, 'photos', {
    ...step,
    shots: put.shots,
    cut_poi_ids: [...new Set(put.shots.map((s) => s.poi_id))],
    plan: { ...step.plan, city_film: { ...step.plan?.city_film, seconds: put.seconds } },
    narration: { ...step.narration, segments: put.segments },
  });
  const { error } = await sb
    .from('film_boards')
    .update({
      run_id: to.id,
      photo_ids: put.shots.map((s) => s.photo_id),
      updated_at: new Date().toISOString(),
    })
    .eq('id', b.id)
    .eq('state', 'review');
  if (error) throw new Error(error.message);
  return true;
}

/**
 * New lines for a community board, over its photographs in the order they
 * stand (phase1392): the Mac writes them and opens the next version, which is
 * read before anything is rendered.
 */
export async function tellAgain(sb: TourDb, id: string, me: string, userId: string) {
  const b = await boardOf(sb, id);
  if (b.state !== 'review') throw new BoardError(409, 'this board is not waiting for review');
  if (b.kind !== 'community')
    throw new BoardError(400, "only a community board's lines can be written again");
  if (heldByOther(b, me, Date.now())) throw new BoardError(409, 'someone else is reviewing it');
  const { error } = await sb
    .from('film_boards')
    .update({
      state: 'fixing',
      held_by: null,
      held_at: null,
      error: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('state', 'review');
  if (error) throw new Error(error.message);
  await askMac(sb, id, 'retell', userId);
}

/** A mark as a photo row keeps it: the reason and the reviewer's note. */
const rejectionOf = (r: { reason: string; note: string | null }) =>
  `board: ${r.reason}${r.note ? ` — ${r.note}` : ''}`.slice(0, 500);

/**
 * Send back the marked shots: each is rejected for THIS place (its own verdict
 * table — never `poi_photos.status`, never a delete) and the Mac re-plans
 * keeping every other shot.
 */
/**
 * A photo a reviewer sends back FOR WHAT IT IS is out of every film, not this
 * board's alone (owner 2026-12-19: 「手工拒绝的照片是全局拒绝 要记录到库里」, then
 * the two kinds of `PHOTO_REASONS` / `PLACE_REASONS` in `board-view.ts`: a
 * photo sent back as not right HERE stays usable elsewhere).
 *
 * Until then a send-back wrote the board's mark and the place's own row
 * (`community_poi_photos` / `city_poi_photos`) and left `poi_photos.status`
 * as it was — so a photo he had refused on one board came back on the next
 * community's that shares the park, and 109 boards held a shot some reviewer
 * had marked. Approvals stay each place's own (his 2026-11-15 rule); a
 * rejection by a person is the photo's.
 *
 * Written as his own click in the admin writes it — `rejected`, the reason,
 * `reviewed_by`, `reviewed_at` — which is also what keeps `rejudge-photos`
 * and the tagger from bringing it back: nothing overturns a person.
 */
async function rejectEverywhere(
  sb: TourDb,
  rows: ReadonlyArray<{ photo_id: string; reason: string; note: string | null }>,
  me: string,
  now: string,
) {
  for (const r of rows) {
    const { error } = await sb
      .from('poi_photos')
      .update({
        status: 'rejected',
        rejection_reason: rejectionOf(r),
        reviewed_by: me,
        reviewed_at: now,
      })
      .eq('id', r.photo_id);
    if (error) throw new Error(error.message);
  }
}

export async function sendBack(
  sb: TourDb,
  id: string,
  me: string,
  userId: string,
  marks: Array<{ position: number; reason: string; note?: string | null }>,
) {
  const b = await boardOf(sb, id);
  if (b.state !== 'review') throw new BoardError(409, 'this board is not waiting for review');
  if (heldByOther(b, me, Date.now())) throw new BoardError(409, 'someone else is reviewing it');
  const rows = marks.map((m) => {
    const photo = b.photo_ids[m.position - 1];
    if (!photo) throw new BoardError(400, `there is no shot ${m.position}`);
    return {
      board_id: id,
      photo_id: photo,
      position: m.position,
      reason: m.reason,
      note: m.note ?? null,
      marked_by: me,
    };
  });
  const ins = await sb.from('film_board_marks').insert(rows);
  if (ins.error) throw new Error(ins.error.message);
  const now = new Date().toISOString();
  // A city's rulings are its own, and an area's: each on its own table.
  const of = b.kind === 'community' ? null : cityTablesOf(scopeOf(b.kind as BoardKind));
  const v = of
    ? await sb.from(of.rulings).upsert(
        rows.map((r) => ({
          [of.id]: placeIdOf(b),
          poi_photo_id: r.photo_id,
          status: 'rejected',
          rejection_reason: rejectionOf(r),
          reviewed_by: me,
          reviewed_at: now,
        })),
      )
    : await sb.from('community_poi_photos').upsert(
        rows.map((r) => ({
          community_id: b.community_id as string,
          poi_photo_id: r.photo_id,
          status: 'rejected',
          reviewed_at: now,
        })),
      );
  if (v.error) throw new Error(v.error.message);
  const bad = rows.filter((r) => isPhotoProblem(r.reason));
  await rejectEverywhere(sb, bad, me, now);
  const { error } = await sb
    .from('film_boards')
    .update({ state: 'fixing', held_by: null, held_at: null, error: null, updated_at: now })
    .eq('id', id);
  if (error) throw new Error(error.message);
  await askMac(sb, id, 'replan', userId);
  // This board has gone back whatever becomes of the others: the Mac's sweep
  // finds what is missed here.
  await swapRefused(
    sb,
    bad.map((r) => r.photo_id),
    userId,
  ).catch((e) => console.error('[review] refused photos not swapped on other boards', e));
}

/**
 * Facts a reviewer marked, off the community's page for good (phase1288). It
 * moves no board: on one being reviewed it is sent just before the answer.
 */
export async function dropBoardFacts(sb: TourDb, id: string, me: string, lines: string[]) {
  const b = await boardOf(sb, id);
  if (b.state === 'review' && heldByOther(b, me, Date.now()))
    throw new BoardError(409, 'someone else is reviewing it');
  if (!(await dropFacts(sb, b, me, lines)))
    throw new BoardError(409, 'these facts changed since the page was opened: reload it');
}

/**
 * A board waiting for photos, brought back to be reviewed (phase1062; owner
 * 2026-12-17: 「need photos 不能点击review」). Waiting is a reviewer's call, and
 * it is theirs to take back: the board returns to To review as it stands, and
 * can be passed, marked or parked again.
 */
export async function reopenBoard(sb: TourDb, id: string) {
  const { data, error } = await sb
    .from('film_boards')
    .update({ state: 'review', held_by: null, held_at: null, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('state', 'waiting')
    .select('id');
  if (error) throw new Error(error.message);
  if ((data ?? []).length === 0) throw new BoardError(409, 'this board is not waiting for photos');
}

/** Whether the Mac was ever asked to look for more of a community's photos. */
async function lookedForMore(sb: TourDb, communityId: string): Promise<boolean> {
  const { data: boards } = await sb
    .from('film_boards')
    .select('id')
    .eq('community_id', communityId)
    .limit(200);
  const ids = ((boards ?? []) as Array<{ id: string }>).map((b) => b.id);
  if (ids.length === 0) return false;
  const { count } = await sb
    .from('host_commands')
    .select('id', { count: 'exact', head: true })
    .eq('action', 'board')
    .eq('target', 'resource')
    .in('args->>boardId', ids);
  return (count ?? 0) > 0;
}

/**
 * Too few photos of the community (phase1049; owner 2026-12-16 on Adagio, sent
 * back twice as 「太少了」 and planned down from 3 shots to 1): a send-back can
 * only take shots away. The first time, the Mac looks again — research anew,
 * then plan — and a plan with more shots inside the community comes back as a
 * new board. When it finds none, or it has looked once already, the board
 * waits for photos from someone there (an agent's Spotlight, a shoot).
 */
export async function tooFew(sb: TourDb, id: string, me: string, userId: string) {
  const b = await boardOf(sb, id);
  if (b.state !== 'review') throw new BoardError(409, 'this board is not waiting for review');
  if (b.kind !== 'community')
    throw new BoardError(400, 'only a community board can ask for photos');
  if (heldByOther(b, me, Date.now())) throw new BoardError(409, 'someone else is reviewing it');
  const again = await lookedForMore(sb, b.community_id as string);
  const now = new Date().toISOString();
  const { error } = await sb
    .from('film_boards')
    .update({
      state: again ? 'waiting' : 'fixing',
      held_by: null,
      held_at: null,
      error: null,
      ...(again ? { note: 'Too few photos inside the community, after one more look' } : {}),
      updated_at: now,
    })
    .eq('id', id)
    .eq('state', 'review');
  if (error) throw new Error(error.message);
  if (!again) await askMac(sb, id, 'resource', userId);
}

/**
 * A film on show back in To review: a new board of the same run. The run takes
 * the track the film plays first — music given to a film after its cut
 * (`swap-film-music.ts`) is on the newer cut alone, and the run cut again would
 * bring the old track back.
 */
async function backToReview(sb: TourDb, b: BoardRow, note: string) {
  const kind = b.kind as BoardKind;
  const scope = scopeOf(kind);
  let q = sb
    .from(assembliesTableOf(scope))
    .select('bgm, created_at')
    .eq('run_id', b.run_id)
    .eq('status', 'ready')
    .order('created_at', { ascending: false })
    .limit(1);
  if (kind === 'community') q = q.is('agent_film_id', null);
  const [{ data: cuts, error }, run] = await Promise.all([q, getRun(sb, b.run_id, scope)]);
  if (error) throw new Error(error.message);
  const cut = cuts?.[0];
  const pathOf = (bgm: unknown) => (bgm as { path?: string } | null | undefined)?.path;
  const step = run?.step_results.photos as { bgm?: unknown } | undefined;
  if (run && step && cut && !isOffAir(cut.created_at) && pathOf(cut.bgm)) {
    if (pathOf(cut.bgm) !== pathOf(step.bgm))
      await saveStep(sb, run, 'photos', { ...step, bgm: cut.bgm });
  }
  return openBoard(sb, kind, placeIdOf(b), b.run_id, note);
}

async function shownBoard(sb: TourDb, id: string) {
  const b = await boardOf(sb, id);
  if (b.state !== 'show') throw new BoardError(409, 'this film is not on show');
  return b;
}

/**
 * The film on show is not right: the same shots go back on a new board with
 * the note on top, so a reviewer can mark the photos the note is about. The
 * film stays on show until the new board's cut replaces it.
 */
export async function cutBack(sb: TourDb, id: string, me: string, note: string) {
  const b = await shownBoard(sb, id);
  const names = await agentNames(sb, [me]);
  await backToReview(sb, b, `${names.get(me) ?? 'A reviewer'} on the cut: ${note}`);
}

/**
 * The photographs of a film on show changed where it is looked at (phase1404;
 * owner 2026-12-28: 「已上线的也应该支持类似to review里 对照片或者顺序的改动 然后重新
 * 打回to review」): its new board, answered at once as one in To review is. Put in
 * another order, it waits there in it; with photos marked, or new lines asked
 * for, the Mac does that first and its board comes back after. The film stays
 * on show until the new board's cut replaces it.
 */
export async function changeShown(
  sb: TourDb,
  id: string,
  me: string,
  userId: string,
  change: { order?: Order; marks?: Parameters<typeof sendBack>[4]; retell?: boolean },
) {
  const { order, marks, retell } = change;
  if (!order && !marks) throw new BoardError(400, 'nothing was changed');
  const b = await shownBoard(sb, id);
  if (retell && b.kind !== 'community')
    throw new BoardError(400, "only a community board's lines can be written again");
  if (!(await planIsTheBoards(sb, b)))
    throw new BoardError(409, 'this film was planned again since it was cut: send it back instead');
  const names = await agentNames(sb, [me]);
  const next = await backToReview(
    sb,
    b,
    `${names.get(me) ?? 'A reviewer'} changed ${order ? 'the order of its photos' : 'its photos'} on the film on show.`,
  );
  if (order) await reorderBoard(sb, next.id, me, order);
  if (marks) await sendBack(sb, next.id, me, userId, marks);
  else if (retell) await tellAgain(sb, next.id, me, userId);
}

/** Ask the Mac again for what failed. */
export async function retryBoard(sb: TourDb, id: string, userId: string) {
  const b = await boardOf(sb, id);
  // A board in `fixing` was sent back, asked for more photos or for new lines:
  // retry what it asked last.
  const { data: last } = await sb
    .from('host_commands')
    .select('target')
    .eq('action', 'board')
    .eq('args->>boardId', id)
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle();
  const asked = (last as { target?: string } | null)?.target;
  const command: BoardCommand | null =
    b.state === 'fixing'
      ? asked === 'resource' || asked === 'retell'
        ? asked
        : 'replan'
      : b.state === 'rendering'
        ? 'render'
        : b.state === 'live'
          ? 'live'
          : null;
  if (!command || !b.error) throw new BoardError(409, 'nothing to try again');
  await sb
    .from('film_boards')
    .update({ error: null, updated_at: new Date().toISOString() })
    .eq('id', id);
  await askMac(sb, id, command, userId);
}

// ─── activity ──────────────────────────────────────────────────────────────

export interface Activity {
  people: Array<{ name: string; passed: number; sentBack: number; shown: number }>;
  reasons: Array<{ reason: string; count: number }>;
  /** What was done, as the page words it: passed, put on show, or `shots` sent back. */
  latest: Array<{
    who: string;
    did: 'passed' | 'shown' | 'sentBack';
    shots: number;
    place: string;
    at: string;
    reasons?: string[];
  }>;
}

export async function readActivity(sb: TourDb, days = 7): Promise<Activity> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const [{ data: boards }, { data: marks }] = await Promise.all([
    sb
      .from('film_boards')
      .select(BOARD_COLUMNS)
      .or(`passed_at.gte.${since},shown_at.gte.${since}`)
      .limit(500),
    sb
      .from('film_board_marks')
      .select('board_id, reason, marked_by, created_at')
      .gte('created_at', since)
      .limit(2000),
  ]);
  const markRows = (marks ?? []) as Array<{
    board_id: string;
    reason: string;
    marked_by: string | null;
    created_at: string;
  }>;
  const { data: markBoards } = markRows.length
    ? await sb
        .from('film_boards')
        .select(BOARD_COLUMNS)
        .in('id', [...new Set(markRows.map((m) => m.board_id))])
    : { data: [] };
  const all = [...((boards ?? []) as BoardRow[]), ...((markBoards ?? []) as BoardRow[])];
  const [places, names] = await Promise.all([
    placesOf(sb, all),
    agentNames(sb, [
      ...all.flatMap((b) => [b.passed_by, b.shown_by]),
      ...markRows.map((m) => m.marked_by),
    ]),
  ]);
  const nameOf = (id: string | null) => (id ? (names.get(id) ?? 'someone') : 'someone');
  const placeOf = (b: BoardRow) => places.get(placeIdOf(b))?.name ?? '—';
  const people = new Map<string, { passed: number; sentBack: number; shown: number }>();
  const tally = (id: string | null, key: 'passed' | 'sentBack' | 'shown') => {
    const p = people.get(nameOf(id)) ?? { passed: 0, sentBack: 0, shown: 0 };
    p[key] += 1;
    people.set(nameOf(id), p);
  };
  const latest: Activity['latest'] = [];
  for (const b of (boards ?? []) as BoardRow[]) {
    if (b.passed_at && b.passed_at >= since) {
      tally(b.passed_by, 'passed');
      latest.push({
        who: nameOf(b.passed_by),
        did: 'passed',
        shots: 0,
        place: placeOf(b),
        at: b.passed_at,
      });
    }
    if (b.shown_at && b.shown_at >= since) {
      tally(b.shown_by, 'shown');
      latest.push({
        who: nameOf(b.shown_by),
        did: 'shown',
        shots: 0,
        place: placeOf(b),
        at: b.shown_at,
      });
    }
  }
  const byBoard = new Map<string, typeof markRows>();
  for (const m of markRows) byBoard.set(m.board_id, [...(byBoard.get(m.board_id) ?? []), m]);
  const boardById = new Map(((markBoards ?? []) as BoardRow[]).map((b) => [b.id, b]));
  for (const [boardId, ms] of byBoard) {
    const b = boardById.get(boardId);
    const first = ms[0];
    if (!b || !first) continue;
    tally(first.marked_by, 'sentBack');
    latest.push({
      who: nameOf(first.marked_by),
      did: 'sentBack',
      shots: ms.length,
      place: placeOf(b),
      at: first.created_at,
      reasons: [...new Set(ms.map((m) => m.reason))],
    });
  }
  const reasons = new Map<string, number>();
  for (const m of markRows) reasons.set(m.reason, (reasons.get(m.reason) ?? 0) + 1);
  return {
    people: [...people].map(([name, p]) => ({ name, ...p })),
    reasons: [...reasons]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count),
    latest: latest.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30),
  };
}

/**
 * The newest off-air cut of a board's place, once a render has made one — of
 * the board's own run when given (phase1069.17: Harvest Park's render failed
 * at upload, and a 12-08 off-air cut of another run, never reviewed, went on
 * show in its place) — and made since `since` when given (phase1112:
 * Hoschton's render failed, and its own run's 12-12 cut, replaced that day and
 * gone from Stream, went on show).
 */
export async function newestOffAirCut(
  sb: TourDb,
  kind: BoardKind,
  placeId: string,
  runId?: string,
  since?: string,
) {
  const scope = scopeOf(kind);
  let q = sb
    .from(assembliesTableOf(scope))
    .select('id, created_at, updated_at')
    .eq(idColumnOf(scope), placeId)
    .eq('status', 'ready')
    .order('updated_at', { ascending: false })
    .limit(10);
  if (runId) q = q.eq('run_id', runId);
  if (since) q = q.gte('updated_at', since);
  if (kind === 'community') q = q.is('agent_film_id', null);
  const { data } = await q;
  return (
    ((data ?? []) as Array<{ id: string; created_at: string }>).find((a) =>
      isOffAir(a.created_at),
    ) ?? null
  );
}
