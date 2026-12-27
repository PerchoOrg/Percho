/**
 * Where every film target stands, and so what Percho's films cover of what
 * FMLS sells (phase1304). The reads; the arithmetic is `coverage.ts`.
 *
 * One call for a page: a dozen paged reads, none of them a row at a time. The
 * runs' research lies in `step_results`, too much to read over every run
 * (phase1297), so it is read by id for the runs of communities no run of which
 * went past research — as /review's "To make" does (`lib/review/research.ts`).
 *
 * A community target is joined to its Percho row by `film_targets.row_id`,
 * which the count writes as the queues settle it (`build-film-targets.ts`) and
 * a row made for a target is given at once (`makeMissingRows`). A city is
 * joined by its name.
 */
import { OFF_AIR_AT } from '@/lib/poi/tour-steps/assemble';
import type { TourDb } from '@/lib/poi/tour-steps/shared';
import { readAllPages, readByIds } from '@/lib/supabase/paginate';
import { type KindCoverage, type TargetState, coverageOf } from './coverage';

/** A board a person or the Mac is still working on. */
const OPEN_BOARD = ['review', 'fixing', 'rendering', 'watch', 'live'];

export interface PlaceStates {
  /** By community id. A community with nothing is in none of them. */
  community: Map<string, TargetState>;
  /** By the city's name, lower-cased; `row` says whether Percho has the city at all, `id` which. */
  city: Map<string, { state: TargetState; row: boolean; id?: string }>;
}

// The select strings below are not checked against the schema; every column in
// them was read on production when this was written (2026-12-25).
const all = async <T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>,
) =>
  readAllPages<T>(
    (from, to) =>
      page(from, to) as PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  );

/** Where each community and each city stands: on show, on a board, begun, researched. */
export async function readPlaceStates(sb: TourDb): Promise<PlaceStates> {
  const [runs, films, boards, cities, cityFilms, cityRuns] = await Promise.all([
    all<{ id: string; community_id: string; status: string }>((from, to) =>
      sb.from('community_tour_runs').select('id, community_id, status').order('id').range(from, to),
    ),
    // Percho's own films on show: an off-air cut is dated OFF_AIR_AT, an agent's Spotlight is not ours.
    all<{ community_id: string }>((from, to) =>
      sb
        .from('tour_assemblies')
        .select('community_id')
        .eq('status', 'ready')
        .is('agent_film_id', null)
        .neq('created_at', OFF_AIR_AT)
        .order('id')
        .range(from, to),
    ),
    all<{ kind: string; community_id: string | null; city_id: string | null }>((from, to) =>
      sb
        .from('film_boards')
        .select('kind, community_id, city_id')
        .in('state', OPEN_BOARD)
        .order('id')
        .range(from, to),
    ),
    all<{ id: string; name: string }>((from, to) =>
      sb.from('cities').select('id, name').order('id').range(from, to),
    ),
    all<{ city_id: string }>((from, to) =>
      sb
        .from('city_tour_assemblies')
        .select('city_id')
        .eq('status', 'ready')
        .neq('created_at', OFF_AIR_AT)
        .order('id')
        .range(from, to),
    ),
    // Few enough (184 on 2026-12-26) to ask about their research in the same read.
    all<{ city_id: string; status: string; ok: boolean | null }>((from, to) =>
      sb
        .from('city_tour_runs')
        .select('city_id, status, ok:step_results->agent_research->agents->gemini_a->ok')
        .order('id')
        .range(from, to),
    ),
  ]);

  // A run past `researching` is a film begun; of the others, which were answered.
  const begun = new Set(runs.filter((r) => r.status !== 'researching').map((r) => r.community_id));
  const open = runs.filter((r) => !begun.has(r.community_id)).map((r) => r.id);
  const marks = (await readByIds(open, (batch, from, to) =>
    sb
      .from('community_tour_runs')
      .select(
        'community_id, ok:step_results->agent_research->agents->gemini_a->ok, spotlight:step_results->spotlight->>agent_film_id',
      )
      .in('id', batch)
      .order('id')
      .range(from, to),
  )) as unknown as Array<{ community_id: string; ok: boolean | null; spotlight: string | null }>;

  const community = new Map<string, TargetState>();
  for (const m of marks) if (m.ok === true) community.set(m.community_id, 'researched');
  // An agent's Spotlight is a film begun there, though not Percho's.
  for (const m of marks) if (m.spotlight) community.set(m.community_id, 'begun');
  for (const id of begun) community.set(id, 'begun');
  for (const b of boards) if (b.community_id) community.set(b.community_id, 'board');
  for (const f of films) community.set(f.community_id, 'show');

  const cityState = new Map<string, TargetState>();
  for (const r of cityRuns) if (r.ok === true) cityState.set(r.city_id, 'researched');
  for (const r of cityRuns) if (r.status !== 'researching') cityState.set(r.city_id, 'begun');
  for (const b of boards) if (b.city_id) cityState.set(b.city_id, 'board');
  for (const f of cityFilms) cityState.set(f.city_id, 'show');
  const city = new Map<string, { state: TargetState; row: boolean; id?: string }>();
  for (const c of cities) {
    const state = cityState.get(c.id) ?? 'none';
    const was = city.get(c.name.toLowerCase());
    // Two rows of one name (a city and a trial copy of it): the one further along.
    if (!was || was.state === 'none')
      city.set(c.name.toLowerCase(), { state, row: true, id: c.id });
  }
  return { community, city };
}

export interface CoverageRow {
  kind: 'community' | 'city';
  name: string;
  city: string;
  share: number;
  overallRank: number | null;
  state: TargetState;
  /** Whether Percho has a row for it. */
  row: boolean;
  /** That row's id: a community's, a city's. Null when there is none. */
  id: string | null;
}

export interface Coverage {
  /** When the list was last counted; null before the first count, when the rest is empty. */
  countedAt: string | null;
  community: KindCoverage;
  city: KindCoverage;
  /** Every target with where it stands, by kind and rank: what the figures are sums of. */
  rows: CoverageRow[];
}

/** A target's state from the places'. PURE. */
export function coverageRows(
  targets: ReadonlyArray<{
    kind: string;
    name: string;
    city: string;
    share: number | null;
    overall_rank: number | null;
    row_id: string | null;
  }>,
  states: PlaceStates,
): CoverageRow[] {
  return targets
    .map((t): CoverageRow => {
      const kind = t.kind === 'city' ? 'city' : 'community';
      const place = kind === 'city' ? states.city.get(t.name.toLowerCase()) : undefined;
      return {
        kind,
        name: t.name,
        city: t.city,
        share: Number(t.share ?? 0),
        overallRank: t.overall_rank,
        state:
          kind === 'city'
            ? (place?.state ?? 'none')
            : ((t.row_id ? states.community.get(t.row_id) : undefined) ?? 'none'),
        row: kind === 'city' ? Boolean(place) : Boolean(t.row_id),
        id: kind === 'city' ? (place?.id ?? null) : t.row_id,
      };
    })
    .sort(
      (a, b) =>
        a.kind.localeCompare(b.kind) ||
        (a.overallRank ?? Number.MAX_SAFE_INTEGER) - (b.overallRank ?? Number.MAX_SAFE_INTEGER),
    );
}

/** What the films cover, for communities and for cities. */
export async function readCoverage(sb: TourDb): Promise<Coverage> {
  const [targets, states] = await Promise.all([
    all<{
      kind: string;
      name: string;
      city: string;
      share: number | null;
      overall_rank: number | null;
      row_id: string | null;
      counted_at: string | null;
    }>((from, to) =>
      sb
        .from('film_targets')
        .select('kind, name, city, share, overall_rank, row_id, counted_at')
        .order('id')
        .range(from, to),
    ),
    readPlaceStates(sb),
  ]);
  const counted = targets.filter((t) => t.counted_at);
  const rows = coverageRows(counted, states);
  return {
    countedAt:
      counted
        .map((t) => t.counted_at ?? '')
        .sort()
        .at(-1) ?? null,
    community: coverageOf(rows.filter((r) => r.kind === 'community')),
    city: coverageOf(rows.filter((r) => r.kind === 'city')),
    rows,
  };
}
