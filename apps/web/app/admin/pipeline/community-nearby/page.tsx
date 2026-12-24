/**
 * /admin/pipeline/community-nearby — the Community Tour index. Rows link to
 * /admin/pipeline/community-nearby/[id].
 *
 * split out of the unified /nearby index.
 * moved rendering into <CommunityNearbyTable>
 * (shared AdminTable: search / sort / pagination).
 *
 * 2026-08-22: search moved server-side. The index took the first 500
 * communities by name and let the table filter those in the browser. That was
 * fine at a few hundred rows and silently wrong at 8684 — the window ended at
 * "Beaver Ruin Rd", so everything from Bellmoore Park on was unreachable, and
 * a search box that only sees fetched rows cannot find what was never fetched
 * (owner 2026-08-22: created a community, could not see it in the table).
 *
 * 2026-08-22 (later): that fix shipped broken — the `.or()` string was
 * pre-wrapped in parens, so every search 400'd and the swallowed error read as
 * an empty table. Filter building now lives in `communitySearchFilter` (tested)
 * and PostgREST errors throw instead of rendering as "no results". The default
 * window is newest-touched-first too: a community you just created or edited
 * sits at the top, which is where the owner looks for it.
 *
 * 2026-08-22 (later still): the columns now describe the Community Tour.
 * "Videos" counted `generated_videos` rows with scope='community_intent_bucket'
 * — the bucket-video pipeline, 8 rows in the whole database — so every row read
 * 0/0 including the six communities with a finished film (owner: "why all rows
 * show 0/0 video"). The tour's own tables drive the index now, and
 * newest-touched-first spans BOTH the pipeline and the community record.
 */

import { communitySearchFilter } from '@/lib/communities/admin-search';
import {
  type FilmPick,
  loadFilmSummaries,
  loadOpenMacSteps,
  pickFilms,
} from '@/lib/communities/tour-films';
import {
  type TourActivity,
  type TourAssemblyRow,
  type TourPoiRow,
  type TourRunRow,
  type TourState,
  foldTourActivity,
  newerTimestamp,
  sortByLastActivity,
  tourState,
} from '@/lib/communities/tour-index';
import { filmThumb } from '@/lib/communities/tour-watches';
import { readAllPages } from '@/lib/supabase/paginate';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { formatAge } from '@/lib/worker-hub/format';
import { AddPlace } from '../../_components/AddPlace';
import CommunityNearbyTable, { type CommunityNearbyRow } from './CommunityNearbyTable';

export const dynamic = 'force-dynamic';

type SupabaseClient = ReturnType<typeof createUncachedServiceClient>;

type DbRow = {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  updated_at: string | null;
};

/**
 * How many ids one `.in()` carries. A request's address holds only so much, and
 * research ahead of the films (phase1189) gave thousands of communities a run:
 * 637 ids in one list was refused when tried on 2026-12-24.
 */
const IDS_A_REQUEST = 100;

/** `ids` in lists short enough to send, their answers together. */
async function inLists<T>(
  ids: string[],
  ask: (some: string[]) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  what: string,
): Promise<T[]> {
  const lists = Array.from({ length: Math.ceil(ids.length / IDS_A_REQUEST) }, (_, i) =>
    ids.slice(i * IDS_A_REQUEST, (i + 1) * IDS_A_REQUEST),
  );
  const answers = await Promise.all(lists.map((some) => ask(some)));
  return answers.flatMap(({ data, error }) => {
    if (error) throw new Error(`${what} query failed: ${error.message}`);
    return data ?? [];
  });
}

/**
 * Every community the tour pipeline has touched, folded into per-community
 * counters.
 *
 * Read whole rather than filtered to the page's window: a community with a
 * finished film is exactly the row that must show up, and it will not always
 * be among the 500 most recently updated. Both tables are small — one row per
 * run and per assembly — and `community_pois` is then filtered to the handful
 * of communities that have runs, which is what keeps that `.in()` list short.
 */
async function loadTourActivity(supabase: SupabaseClient): Promise<{
  activity: Map<string, TourActivity>;
  picks: Map<string, FilmPick>;
}> {
  // Every row, a page at a time: one answer holds a thousand, and both tables
  // are past it (931 runs and 1,103 cuts on 2026-12-24) — the oldest films were
  // falling off the list.
  const [runs, assemblies, boardsRes] = await Promise.all([
    readAllPages<TourRunRow>(
      (from, to) =>
        supabase
          .from('community_tour_runs')
          .select(
            'id, community_id, status, updated_at, researched:step_results->agent_research->agents->gemini_a->ok',
          )
          .order('updated_at', { ascending: false })
          .order('id')
          .range(from, to) as unknown as PromiseLike<{
          data: TourRunRow[] | null;
          error: { message: string } | null;
        }>,
    ),
    readAllPages<TourAssemblyRow & { id: string; created_at: string }>(
      (from, to) =>
        supabase
          .from('tour_assemblies')
          .select('id, community_id, status, created_at, updated_at, error, cf_stream_uid')
          .order('updated_at', { ascending: false })
          .order('id')
          .range(from, to) as unknown as PromiseLike<{
          data: (TourAssemblyRow & { id: string; created_at: string })[] | null;
          error: { message: string } | null;
        }>,
    ),
    supabase
      .from('film_boards')
      .select('community_id, state')
      .not('community_id', 'is', null)
      .not('state', 'in', '(closed,show)') as unknown as PromiseLike<{
      data: { community_id: string | null; state: string }[] | null;
      error: { message: string } | null;
    }>,
  ]);
  if (boardsRes.error) throw new Error(`film boards query failed: ${boardsRes.error.message}`);

  // A run that only researched has no place of its own yet: not asked for.
  const researchedOnly = (r: TourRunRow) => r.status === 'researching' && r.researched === true;
  const activeIds = [
    ...new Set(
      [...runs.filter((r) => !researchedOnly(r)), ...assemblies].map((r) => r.community_id),
    ),
  ];
  const pois = await inLists<TourPoiRow>(
    activeIds,
    (some) =>
      supabase
        .from('community_pois')
        .select('community_id, status')
        .in('community_id', some) as unknown as PromiseLike<{
        data: TourPoiRow[] | null;
        error: { message: string } | null;
      }>,
    'community POI',
  );

  const activity = foldTourActivity({ runs, assemblies, pois, boards: boardsRes.data ?? [] });
  // Why a place with no film has none is in its run's results, which are large:
  // read for those places alone.
  const filmless = [...activity.values()].filter(
    (a) =>
      a.runId &&
      a.lastCut?.outcome !== 'live' &&
      // Researched ahead and nothing after: it has no plan to have been refused.
      !(a.stage === 'researching' && a.researched),
  );
  if (filmless.length > 0) {
    const data = await inLists<{ id: string; refused: string | null }>(
      filmless.map((a) => a.runId as string),
      (some) =>
        supabase
          .from('community_tour_runs')
          .select('id, refused:step_results->plan->>error')
          .in('id', some) as unknown as PromiseLike<{
          data: { id: string; refused: string | null }[] | null;
          error: { message: string } | null;
        }>,
      'tour refusals',
    );
    const refused = new Map(data.map((r) => [r.id, r.refused]));
    for (const a of filmless) a.refused = refused.get(a.runId as string) ?? null;
  }

  return {
    activity,
    picks: pickFilms(assemblies.map((a) => ({ ...a, placeId: a.community_id }))),
  };
}

/**
 * The communities that match `q`, across the whole table (22,734 of them).
 * With no search the page lists only the places the pipeline has touched
 * (phase610) — see `loadCommunities`.
 */
async function loadCommunityWindow(
  supabase: SupabaseClient,
  q: string,
): Promise<{ rows: DbRow[]; total: number }> {
  const { data, count, error } = (await supabase
    .from('communities')
    // `estimated`, not `exact`: an exact count of the table took 2.8 s by
    // itself (2026-12-03). Under 1000 matches PostgREST still counts exactly.
    .select('id, name, city, state, updated_at', { count: 'estimated' })
    .or(communitySearchFilter(q))
    .order('updated_at', { ascending: false })
    .limit(500)) as {
    data: DbRow[] | null;
    count: number | null;
    error: { message: string } | null;
  };
  // A failed query used to fall through to `rows = []`, which the table renders
  // as "No communities found" — indistinguishable from a real miss.
  if (error) throw new Error(`community index query failed: ${error.message}`);
  const rows = data ?? [];
  return { rows, total: count ?? rows.length };
}

async function loadCommunities(q?: string): Promise<{
  rows: CommunityNearbyRow[];
  matches: number;
  states: Record<TourState | 'offAir', number>;
}> {
  const supabase = createUncachedServiceClient();
  const [{ activity, picks }, macSteps] = await Promise.all([
    loadTourActivity(supabase),
    loadOpenMacSteps(supabase),
  ]);

  // Browsing: the places the pipeline has touched, and nothing else. The list
  // used to open on the 500 most recently edited of 22,734 communities, nearly
  // all of them rows with nothing in them (owner's review, 2026-12-02). The
  // rest are a search away.
  let rows: DbRow[];
  let matches: number;
  if (q) {
    const found = await loadCommunityWindow(supabase, q);
    rows = found.rows;
    matches = found.total;
  } else {
    const ids = [...activity.keys()];
    rows = [];
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = (await supabase
        .from('communities')
        .select('id, name, city, state, updated_at')
        .in('id', ids.slice(i, i + 200))) as {
        data: DbRow[] | null;
        error: { message: string } | null;
      };
      if (error) throw new Error(`community index query failed: ${error.message}`);
      rows.push(...(data ?? []));
    }
    matches = rows.length;
  }

  const picked = rows.flatMap((r) => picks.get(r.id)?.id ?? []);
  const summaries = await loadFilmSummaries(supabase, 'tour_assemblies', picked);
  const cutOf = (id: string) => {
    const pick = picks.get(id);
    const summary = pick ? summaries.get(pick.id) : undefined;
    return pick && summary ? { ...summary, offAir: pick.offAir } : null;
  };

  const now = Date.now();
  const states: Record<TourState | 'offAir', number> = {
    offAir: 0,
    live: 0,
    withdrawn: 0,
    failed: 0,
    researched: 0,
    toReview: 0,
    noFootage: 0,
    stuck: 0,
    working: 0,
    none: 0,
  };
  for (const [id, a] of activity) {
    const s = tourState(a, now);
    states[s === 'live' && picks.get(id)?.offAir ? 'offAir' : s] += 1;
  }

  const mapped: CommunityNearbyRow[] = rows.map((r) => {
    const a = activity.get(r.id);
    // With no tour rows yet, an edit to the community record is the activity.
    const lastActivityAt = newerTimestamp(a?.lastActivityAt ?? null, r.updated_at);
    return {
      id: r.id,
      name: r.name,
      city: r.city,
      state: r.state,
      stage: a?.stage ?? null,
      runCount: a?.runCount ?? 0,
      cut: cutOf(r.id),
      review: picks.get(r.id)?.review ?? false,
      macStep: macSteps.get(r.id) ?? null,
      lastActivityAt,
      // Rendered server-side: `formatAge` reads the clock, and a client render
      // of the same row would disagree with the HTML it is hydrating.
      lastActivityLabel: formatAge(lastActivityAt, now),
      film: tourState(a, now),
      thumb: filmThumb(picks.get(r.id)?.uid),
    };
  });

  return { rows: sortByLastActivity(mapped), matches, states };
}

export default async function CommunityNearbyIndex({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = q?.trim() || undefined;
  const { rows, matches, states } = await loadCommunities(query);
  const tiles: [string, number, string][] = [
    ['Live', states.live, 'a film buyers can watch'],
    ['To review', states.toReview, 'a storyboard waiting on /review'],
    ['Off air', states.offAir, 'cut, waiting for review'],
    ['In progress', states.working, 'a run is moving'],
    ['No footage', states.noFootage, 'no photo of the community itself, so no film'],
    ['Failed', states.failed, 'the last cut did not render'],
    ['Withdrawn', states.withdrawn, 'taken down, waiting for footage'],
    // Only what stopped with no reason of its own, so rarely there.
    ...(states.stuck > 0
      ? [['Stuck', states.stuck, 'a run has not moved for a day'] as [string, number, string]]
      : []),
  ];
  return (
    <div className="space-y-3">
      <AddPlace />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        {tiles.map(([label, value, sub]) => (
          <div key={label} className="rounded-2xl border border-line bg-surface p-4">
            <div className="text-ink2 text-xs">{label}</div>
            <div className="mt-1 font-semibold text-3xl tabular-nums leading-tight tracking-tight">
              {value}
            </div>
            <div className="mt-0.5 text-muted text-xs">{sub}</div>
          </div>
        ))}
      </div>
      <p className="text-xs text-ink2">
        {query
          ? `${matches.toLocaleString()} match${matches === 1 ? '' : 'es'} for “${query}” across every community.`
          : `The ${rows.length} communities the film pipeline has touched, most recent first. Search reaches the other 22,000.`}
      </p>
      <CommunityNearbyTable rows={rows} />
    </div>
  );
}
