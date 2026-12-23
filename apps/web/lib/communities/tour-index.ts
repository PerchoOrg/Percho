/**
 * Community Tour activity, folded per community for the
 * /admin/pipeline/community-nearby index.
 *
 * 2026-08-22: the index's "Videos" column counted `generated_videos` rows with
 * scope='community_intent_bucket' — the bucket-video pipeline, which has 8
 * rows in the whole database and nothing to do with the Community Tour. Every
 * row therefore read 0/0, including the communities with a finished film
 * (owner: "why all rows show 0/0 video"). The tour lives in
 * `community_tour_runs` / `tour_assemblies` / `community_pois`; this folds
 * those three into the numbers the index shows.
 *
 * Pure — no Supabase import — so the page can be tested without a database.
 */

export type TourRunRow = {
  community_id: string;
  id?: string;
  /** `community_tour_runs.status`: researching → … → review → … → assembled. */
  status: string;
  updated_at: string | null;
  /** `step_results.agent_research.agents.gemini_a.ok`: its research answered. */
  researched?: boolean | null;
};

export type TourAssemblyRow = {
  community_id: string;
  status: string;
  updated_at: string | null;
  /** Says why a `failed` cut failed — or that the owner took the film down. */
  error?: string | null;
  cf_stream_uid?: string | null;
};

/**
 * Where a place stands, in the words the index shows (phase610):
 *   live       its newest cut is a finished film
 *   withdrawn  its newest cut was taken down by the owner — stored as `failed`
 *              with an error beginning "withdrawn" / "pulled"
 *   failed     its newest cut failed to render
 *   researched no film, and its run holds research and nothing after it: made
 *              ahead of the film (`research-loop.ts`, phase1189), waiting on nobody
 *   toReview   no film on show, and its storyboard waits on /review (phase1192)
 *   noFootage  no film: the plan found no picture of the community itself, or a
 *              reviewer set its board aside for photos (phase1192 — such a run
 *              read "stuck" for good, though nothing was broken)
 *   stuck      no film, and its run has not moved for a day
 *   working    no film yet, run in progress
 *   none       the pipeline has not touched it
 */
export type TourState =
  | 'live'
  | 'withdrawn'
  | 'failed'
  | 'researched'
  | 'toReview'
  | 'noFootage'
  | 'stuck'
  | 'working'
  | 'none';

/** A run that has sat in one step this long is not being worked on. */
export const STUCK_AFTER_MS = 24 * 3_600_000;

export type TourPoiRow = {
  community_id: string;
  status: string;
};

export type TourActivity = {
  runCount: number;
  /** Status of the most recently touched run — the pipeline's own stage name. */
  stage: string | null;
  /** That run's research answered. */
  researched: boolean;
  /** That run's id, for the page to ask why it has no film. */
  runId: string | null;
  /** What its plan said when it refused (`step_results.plan`); set by the page. */
  refused: string | null;
  /** The state of its open storyboard: review, fixing, rendering or waiting. */
  board: string | null;
  poiCount: number;
  poiApproved: number;
  videosReady: number;
  videosFailed: number;
  /** Newest run-or-assembly timestamp; null when neither carries one. */
  lastActivityAt: string | null;
  /** The newest cut: its outcome, when, and the film's Stream id when it has one. */
  lastCut: {
    outcome: 'live' | 'withdrawn' | 'failed';
    at: string | null;
    uid: string | null;
  } | null;
};

function empty(): TourActivity {
  return {
    runCount: 0,
    stage: null,
    researched: false,
    runId: null,
    refused: null,
    board: null,
    poiCount: 0,
    poiApproved: 0,
    videosReady: 0,
    videosFailed: 0,
    lastActivityAt: null,
    lastCut: null,
  };
}

/**
 * Timestamps land here from two tables that format them differently —
 * `…:52.398+00:00` from one, `…:03.248644+00:00` from the other — so a string
 * compare would rank by fractional-digit count. Parse instead.
 */
function millis(iso: string | null): number {
  if (!iso) return Number.NEGATIVE_INFINITY;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : Number.NEGATIVE_INFINITY;
}

function newer(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return millis(a) >= millis(b) ? a : b;
}

export function foldTourActivity(input: {
  runs: TourRunRow[];
  assemblies: TourAssemblyRow[];
  pois: TourPoiRow[];
  /** Storyboards neither closed nor on show. */
  boards?: { community_id: string | null; state: string }[];
}): Map<string, TourActivity> {
  const out = new Map<string, TourActivity>();
  const at = (id: string): TourActivity => {
    const cur = out.get(id) ?? empty();
    out.set(id, cur);
    return cur;
  };

  // The stage is the newest run's status, not the newest row the query
  // happened to return: a community is re-run, and an older run's row can sort
  // ahead once `updated_at` is touched out of order.
  const stageAt = new Map<string, number>();
  for (const r of input.runs) {
    const a = at(r.community_id);
    a.runCount += 1;
    a.lastActivityAt = newer(a.lastActivityAt, r.updated_at);
    const ts = millis(r.updated_at);
    if (a.stage === null || ts >= (stageAt.get(r.community_id) ?? Number.NEGATIVE_INFINITY)) {
      a.stage = r.status;
      a.researched = r.researched === true;
      a.runId = r.id ?? null;
      stageAt.set(r.community_id, ts);
    }
  }

  for (const asm of input.assemblies) {
    const a = at(asm.community_id);
    a.lastActivityAt = newer(a.lastActivityAt, asm.updated_at);
    const withdrawn = asm.status === 'failed' && /^\s*(withdrawn|pulled)\b/i.test(asm.error ?? '');
    if (asm.status === 'ready') a.videosReady += 1;
    // A film the owner took down is not a failed render.
    else if (asm.status === 'failed' && !withdrawn) a.videosFailed += 1;
    if (asm.status !== 'ready' && asm.status !== 'failed') continue;
    if (!a.lastCut || millis(asm.updated_at) >= millis(a.lastCut.at)) {
      a.lastCut = {
        outcome: asm.status === 'ready' ? 'live' : withdrawn ? 'withdrawn' : 'failed',
        at: asm.updated_at,
        uid: asm.cf_stream_uid ?? null,
      };
    }
  }

  for (const b of input.boards ?? []) if (b.community_id) at(b.community_id).board = b.state;

  for (const p of input.pois) {
    const a = at(p.community_id);
    a.poiCount += 1;
    if (p.status === 'approved') a.poiApproved += 1;
  }

  return out;
}

/**
 * Newest-touched first, where "touched" is the tour pipeline OR a plain edit
 * to the community record. Both are reasons the owner goes looking for a row,
 * and neither is expressible as a single `order by` across two tables.
 */
export function sortByLastActivity<T extends { lastActivityAt: string | null }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => millis(b.lastActivityAt) - millis(a.lastActivityAt));
}

/**
 * The later of two timestamps, either of which may be null. Exported because
 * the index merges pipeline activity with `communities.updated_at`, which
 * arrives from a third table in a fourth format.
 */
export function newerTimestamp(a: string | null, b: string | null): string | null {
  return newer(a, b);
}

/** Runs end at `assembled` or `failed`; `review` waits on a person. */
const RESTING = new Set(['assembled', 'failed']);

export function tourState(a: TourActivity | undefined, now: number): TourState {
  if (!a || (a.runCount === 0 && !a.lastCut)) return 'none';
  if (a.lastCut?.outcome === 'live') return 'live';
  // A board is newer work than a film taken down, and moves at its reviewer's pace.
  if (a.board === 'review') return 'toReview';
  if (a.board === 'waiting') return 'noFootage';
  if (a.board) return 'working';
  if (a.lastCut?.outcome === 'withdrawn') return 'withdrawn';
  // `resolve` is the first step to move a run's status.
  if (a.stage === 'researching' && a.researched) return 'researched';
  if (a.refused === 'no_community_footage') return 'noFootage';
  if (a.stage && !RESTING.has(a.stage)) {
    return now - millis(a.lastActivityAt) > STUCK_AFTER_MS ? 'stuck' : 'working';
  }
  return a.lastCut?.outcome === 'failed' || a.stage === 'failed' ? 'failed' : 'none';
}
