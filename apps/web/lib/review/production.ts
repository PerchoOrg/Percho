/**
 * What /review's production table draws (phase1309): every place there is to
 * film at the three levels with where it stands, what the films cover of what
 * FMLS sells, and which version of each prompt and rule set the places stand
 * on.
 *
 * Owner 2026-12-25, of the "To make" queue as phase1297 left it — ten
 * communities a page, each with its whole research printed, 131 pages: 「这个
 * 页面有点杂乱 ui上需要提升」; and of the table of the whole pipeline: 「如果好的话
 * 可以加到admin里做实时的监控」. So the queue is a table of places, a line each,
 * under the pipeline's own table with live figures; a place's research is one
 * tap away, not printed for all.
 *
 * One read for the page, kept ten minutes by the caller: the targets and their
 * states (`fmls-stats/coverage-read.ts`), the metro areas, and every stamp
 * (`content_stamps`, a few thousand rows a level) reduced to the newest of a
 * place and track. Plain objects, so the answer can be kept.
 */
import { PARTS, LEVELS as PART_LEVELS } from '@/lib/content/parts';
import { TRACKS, type Track, type TrackKey, currentVersion } from '@/lib/content/versions';
import type { KindCoverage, TargetState } from '@/lib/fmls-stats/coverage';
import { readCoverage } from '@/lib/fmls-stats/coverage-read';
import { OFF_AIR_AT } from '@/lib/poi/tour-steps/assemble';
import { idColumnOf, runsTableOf, tourScopeOf } from '@/lib/poi/tour-steps/scope';
import type { TourDb } from '@/lib/poi/tour-steps/shared';
import { readAllPages } from '@/lib/supabase/paginate';
import type { Level } from './queue-view';

/**
 * Where a place stands, as the page says it. A film begun with no board yet
 * reads as researched: owner 2026-12-26, of a state for it, 「还需要制作中的状态
 * 吗？」 — a film is there for the hour it takes, and one that stopped for want of
 * photos is in the "Need photos" queue (`stopped`).
 */
export type MakeState = Exclude<TargetState, 'begun'>;
export const MAKE_STATES = ['none', 'researched', 'board', 'show'] as const;

export interface MakePlace {
  level: Level;
  /** Its row's id; null for a target Percho has no row for yet. */
  id: string | null;
  name: string;
  /** The city a community is in; a city's own name; an area's states. */
  city: string | null;
  /** Its place on its list: by what it sells, or for an area by how many live there. */
  rank: number | null;
  /** Of a year's FMLS sold volume; null for an area. */
  share: number | null;
  state: MakeState;
}

export type LevelCount = Record<MakeState, number> & { listed: number };

/** A community whose film stopped before a board: no photo of the community itself was left to show. */
export interface StoppedPlace {
  id: string;
  name: string;
  city: string;
  since: string;
}

export interface VersionCount {
  v: number;
  /** Places whose newest making of the track is this version. */
  all: number;
  /** Of them, places with a film on show — by the run behind that film, where the track is a film's. */
  show: number;
}

export interface Production {
  countedAt: string | null;
  coverage: { community: KindCoverage; city: KindCoverage };
  area: LevelCount;
  places: MakePlace[];
  /** How many communities on the list are researched and have no board. */
  toMake: number;
  stopped: StoppedPlace[];
  census: Record<string, VersionCount[]>;
  /** `<level>:<place id>` → track → the version its newest making stands on. */
  stamps: Record<string, Record<string, number>>;
  /** The same for places with a film on show: the version that film and its page stand on. */
  shown: Record<string, Record<string, number>>;
}

/** A board a person or the Mac is still working on. */
const OPEN_BOARD = new Set(['review', 'fixing', 'rendering', 'watch', 'live']);

/**
 * The tracks that are a film's — every part but the page's: on show, a place
 * stands on the run its film was cut from, not on a newer making that waits
 * for a board.
 */
const OF_A_FILM = new Set<string>(
  PARTS.filter((p) => p.layer && p.layer !== 'page').flatMap((p) =>
    PART_LEVELS.flatMap((level) => {
      const at = p.at[level];
      return [...(at?.tracks ?? []), ...Object.values(at?.stamps ?? {}).flat()];
    }),
  ),
);

/**
 * The ways a community film's lines are written, one of which wrote a film's:
 * told new, told again over its photographs, or a line a section. A film on
 * show stands on the one its own run was last written by, and on no other: a
 * film told again counted, until phase1390, as told by an old script too.
 */
const WRITES_LINES: ReadonlySet<string> = new Set([
  'lines.told',
  'lines.retell',
  'lines.narration',
]);

interface Stamp {
  level: Level;
  place_id: string;
  track: string;
  version: number;
  run_id: string | null;
  made_at: string;
}

/**
 * The newest making of each place and track, and how many places stand on
 * each version. `shown` is the run behind each place's film on show. PURE.
 */
export function census(
  stamps: readonly Stamp[],
  shown: ReadonlyMap<string, string>,
): Pick<Production, 'census' | 'stamps' | 'shown'> {
  const newest = new Map<string, Stamp>();
  const onShow = new Map<string, Stamp>();
  for (const s of stamps) {
    const k = `${s.level}:${s.place_id}|${s.track}`;
    const was = newest.get(k);
    if (!was || s.made_at > was.made_at) newest.set(k, s);
    if (s.run_id && shown.get(`${s.level}:${s.place_id}`) === s.run_id) {
      const had = onShow.get(k);
      if (!had || s.made_at > had.made_at) onShow.set(k, s);
    }
  }
  const byPlace: Record<string, Record<string, number>> = {};
  const byShown: Record<string, Record<string, number>> = {};
  const counts = new Map<string, Map<number, VersionCount>>();
  const bump = (track: string, v: number, which: 'all' | 'show') => {
    const of = counts.get(track) ?? new Map<number, VersionCount>();
    counts.set(track, of);
    const c = of.get(v) ?? { v, all: 0, show: 0 };
    of.set(v, c);
    c[which] += 1;
  };
  const wrote = new Map<string, Stamp>();
  for (const s of [...newest.values(), ...onShow.values()]) {
    if (!WRITES_LINES.has(s.track)) continue;
    const place = `${s.level}:${s.place_id}`;
    const own = (of: Stamp) => (of.run_id && of.run_id === shown.get(place) ? 1 : 0);
    const was = wrote.get(place);
    if (!was || own(s) > own(was) || (own(s) === own(was) && s.made_at > was.made_at))
      wrote.set(place, s);
  }
  for (const [k, s] of newest) {
    const place = `${s.level}:${s.place_id}`;
    const row = byPlace[place] ?? {};
    byPlace[place] = row;
    row[s.track] = s.version;
    bump(s.track, s.version, 'all');
    if (!shown.has(place)) continue;
    if (WRITES_LINES.has(s.track) && wrote.get(place)?.track !== s.track) continue;
    // A film's track on show is the film's run's, when that run has a stamp of it.
    const playing = OF_A_FILM.has(s.track) ? (onShow.get(k) ?? s) : s;
    bump(s.track, playing.version, 'show');
    const on = byShown[place] ?? {};
    byShown[place] = on;
    on[s.track] = playing.version;
  }
  return {
    stamps: byPlace,
    shown: byShown,
    census: Object.fromEntries(
      [...counts].map(([track, of]) => [track, [...of.values()].sort((a, b) => b.v - a.v)]),
    ),
  };
}

/**
 * Places on show made with a version older than today's. A version is a
 * change that makes the part come out otherwise (`versions.ts`, phase1315), so
 * each of them would come out otherwise now. A place on 0 was made before the
 * track's version 1 — by one of the drafts numbered until phase1390 — and is
 * counted, except on a track whose version 1 is only the ask as it was found
 * (`asFound`): nothing says what came before it was asked for otherwise. PURE.
 */
export function behind(counts: readonly VersionCount[] | undefined, track: TrackKey): number {
  const now = currentVersion(track);
  const from = (TRACKS[track] as Track).asFound ? 1 : 0;
  return (counts ?? []).filter((c) => c.v >= from && c.v < now).reduce((n, c) => n + c.show, 0);
}

const all = async <T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>,
) =>
  readAllPages<T>(
    (from, to) =>
      page(from, to) as PromiseLike<{
        data: T[] | null;
        error: { message: string } | null;
      }>,
  );

/**
 * The communities `plan` refused for want of a photo of their own, less those
 * that have had a board since. Asked of the runs at `review` alone — where a
 * refusal leaves a run — as the refusal lies in `step_results`.
 */
async function readStopped(sb: TourDb): Promise<StoppedPlace[]> {
  const refused = await all<{
    community_id: string;
    updated_at: string;
    communities: { name: string; city: string | null } | null;
  }>((from, to) =>
    sb
      .from('community_tour_runs')
      .select('community_id, updated_at, communities(name, city)')
      .eq('status', 'review')
      .eq('step_results->plan->>error', 'no_community_footage')
      .order('id')
      .range(from, to),
  );
  const { data: boards, error } = await sb
    .from('film_boards')
    .select('community_id')
    .neq('state', 'closed')
    .in('community_id', [...new Set(refused.map((r) => r.community_id))]);
  if (error) throw new Error(error.message);
  const boarded = new Set(boards.map((b) => b.community_id));
  const out = new Map<string, StoppedPlace>();
  for (const r of refused)
    if (!boarded.has(r.community_id))
      out.set(r.community_id, {
        id: r.community_id,
        name: r.communities?.name ?? '',
        city: r.communities?.city ?? '',
        since: r.updated_at,
      });
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function readProduction(sb: TourDb): Promise<Production> {
  // The area tables and the stamps are newer than the typed client's unions know how to join.
  // biome-ignore lint/suspicious/noExplicitAny: reads four tables by name, as the scripts do
  const db = sb as any;
  const [coverage, areas, areaBoards, areaRuns, stamps, films, cityFilms] = await Promise.all([
    readCoverage(sb),
    all<{
      id: string;
      name: string;
      states: string[] | null;
      population_rank: number | null;
    }>((from, to) =>
      db
        .from('metro_areas')
        .select('id, name, states, population_rank')
        .order('id')
        .range(from, to),
    ),
    all<{ metro_area_id: string | null; state: string }>((from, to) =>
      db
        .from('film_boards')
        .select('metro_area_id, state')
        .eq('kind', 'area')
        .neq('state', 'closed')
        .order('id')
        .range(from, to),
    ),
    all<{ metro_area_id: string; status: string; ok: boolean | null }>((from, to) =>
      db
        .from('metro_area_tour_runs')
        .select('metro_area_id, status, ok:step_results->agent_research->agents->gemini_a->ok')
        .order('id')
        .range(from, to),
    ),
    all<Stamp>((from, to) =>
      db
        .from('content_stamps')
        .select('level, place_id, track, version, run_id, made_at')
        .order('id')
        .range(from, to),
    ),
    all<{ community_id: string; run_id: string; created_at: string }>((from, to) =>
      db
        .from('tour_assemblies')
        .select('community_id, run_id, created_at')
        .eq('status', 'ready')
        .is('agent_film_id', null)
        .neq('created_at', OFF_AIR_AT)
        .order('id')
        .range(from, to),
    ),
    all<{ city_id: string; run_id: string; created_at: string }>((from, to) =>
      db
        .from('city_tour_assemblies')
        .select('city_id, run_id, created_at')
        .eq('status', 'ready')
        .neq('created_at', OFF_AIR_AT)
        .order('id')
        .range(from, to),
    ),
  ]);
  const stopped = await readStopped(sb);

  // The film on show is a place's newest ready cut on air; its run is what it was cut from.
  const shown = new Map<string, string>();
  const newestCut = new Map<string, string>();
  const take = (place: string, run: string, at: string) => {
    if ((newestCut.get(place) ?? '') >= at) return;
    newestCut.set(place, at);
    shown.set(place, run);
  };
  for (const f of films) take(`community:${f.community_id}`, f.run_id, f.created_at);
  for (const f of cityFilms) take(`city:${f.city_id}`, f.run_id, f.created_at);

  const areaState = new Map<string, MakeState>();
  for (const r of areaRuns)
    if (r.ok === true || r.status !== 'researching') areaState.set(r.metro_area_id, 'researched');
  for (const b of areaBoards)
    if (b.metro_area_id) areaState.set(b.metro_area_id, OPEN_BOARD.has(b.state) ? 'board' : 'show');
  const area: LevelCount = {
    listed: areas.length,
    none: 0,
    researched: 0,
    board: 0,
    show: 0,
  };
  const areaPlaces = areas
    .map((a): MakePlace => {
      const state = areaState.get(a.id) ?? 'none';
      area[state] += 1;
      return {
        level: 'area',
        id: a.id,
        name: a.name,
        city: (a.states ?? []).join(' · ') || null,
        rank: a.population_rank,
        share: null,
        state,
      };
    })
    .sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9));

  return {
    countedAt: coverage.countedAt,
    coverage: { community: coverage.community, city: coverage.city },
    area,
    places: [
      ...coverage.rows
        // A target under the floor keeps its row for a film it may have, and is no longer waited for.
        .filter((r) => r.overallRank !== null || !['none', 'researched'].includes(r.state))
        .map(
          (r): MakePlace => ({
            level: r.kind,
            id: r.id,
            name: r.name,
            city: r.city || null,
            rank: r.overallRank,
            share: r.share,
            state: r.state === 'begun' ? 'researched' : r.state,
          }),
        ),
      ...areaPlaces,
    ],
    toMake: coverage.community.researched.n + coverage.community.begun.n,
    stopped: stopped.filter((s) => !shown.has(`community:${s.id}`)),
    ...census(stamps, shown),
  };
}

/** The newest answered research run of a place: what its line in the table opens. */
export async function newestResearchRun(
  sb: TourDb,
  level: Level,
  placeId: string,
): Promise<string | null> {
  const scope = tourScopeOf(level);
  const { data } = await sb
    .from(runsTableOf(scope))
    .select('id, ok:step_results->agent_research->agents->gemini_a->ok')
    .eq(idColumnOf(scope), placeId)
    .order('created_at', { ascending: false })
    .limit(10);
  const rows = (data ?? []) as unknown as Array<{
    id: string;
    ok: boolean | null;
  }>;
  return rows.find((r) => r.ok === true)?.id ?? null;
}
