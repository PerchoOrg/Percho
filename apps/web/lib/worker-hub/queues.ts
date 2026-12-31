/**
 * The work the Mac mini does, as lines waiting to be served.
 *
 * There is no jobs table: the work is rows of a dozen tables, each with its
 * own status words. Until phase1268 the page showed every one of them, down
 * to a table's name; the owner: 「简洁一点 我看不懂这么多哪些有用 给点注释」. So a
 * line here is a piece of work somebody would recognise — films, moving
 * shots, photo touch-ups — with the tables it is made of underneath, in the
 * order the render worker walks them (`main()` in
 * `scripts/render-worker/worker.py`): a line high up is served before
 * everything under it.
 *
 * Keeping this a list is what makes "did we forget a queue" answerable:
 * adding a queue to a worker means adding a source to a line here.
 */

import { median } from '@/lib/usage/summary';
import { restQuery } from './rest';

/** Who serves a line; `render` and `seedance` are judged by their logs too. */
export type QueueWorker = 'render' | 'seedance' | 'mac-report' | 'share-cuts' | 'spotlights';

interface QueueSource {
  table: string;
  /** Status column. Two queues live in photo tables and use their own column. */
  column: string;
  /** Extra PostgREST filters ANDed into every count (scope, engine, …). */
  filters?: Record<string, string>;
  waiting: string[];
  active: string[];
  done: string[];
  failed: string[];
  /** ANDed into the count of failures alone. */
  failedOnly?: Record<string, string>;
  /** Column recording when a row took the status it has. Null when the table has none. */
  enqueued: string | null;
  /** Column that moves when a row finishes. Null when the table has none. */
  completed: string | null;
  /** The same for a row that failed, where `completed` is left empty then. */
  failedAt?: string;
}

interface QueueSpec {
  id: string;
  label: string;
  /** What this work is, for somebody who has never read the code. */
  hint: string;
  worker: QueueWorker;
  /** Waiting longer than this with nothing being done is a stall; null where a wait means nothing. */
  patienceSec: number | null;
  sources: QueueSource[];
}

const HALF_HOUR = 30 * 60;
const RENDER = {
  column: 'status',
  waiting: ['pending'],
  active: ['processing'],
  done: ['ready'],
  failed: ['failed'],
  // `updated_at`, which every change of status moves, for the start of a wait
  // and of the work too: a cut kept off air has a stand-in for `created_at`
  // and a shot made again keeps its first, and both read as stuck for months.
  enqueued: 'updated_at',
  completed: 'updated_at',
};
/** A film taken off show by hand is written down as a failed cut; it is not one. */
const NOT_WITHDRAWN = {
  and: '(error.not.ilike.withdrawn*,error.not.ilike.pulled*,error.not.ilike.off show*)',
};
const SEEDANCE = { ...RENDER, active: ['submitting', 'processing'] };

/**
 * `enhanced_status` / `outpaint_status` live on the photo rows themselves, so
 * their only timestamp is when the PHOTO was created — not when it was queued.
 * Both time columns are null there on purpose: an age or a throughput built on
 * `poi_photos.created_at` would be a number that looks right and means nothing.
 */
const PHOTO = {
  waiting: ['queued'],
  active: ['processing'],
  done: ['ready', 'approved', 'skipped'],
  failed: ['failed'],
  enqueued: null,
  completed: null,
};

const QUEUES: QueueSpec[] = [
  {
    id: 'assemblies',
    label: 'Cutting films',
    hint: 'Joins a film’s shots with the voice and the music, and uploads it.',
    worker: 'render',
    patienceSec: HALF_HOUR,
    sources: [
      { ...RENDER, table: 'tour_assemblies', failedOnly: NOT_WITHDRAWN },
      { ...RENDER, table: 'city_tour_assemblies', failedOnly: NOT_WITHDRAWN },
      { ...RENDER, table: 'metro_area_tour_assemblies', failedOnly: NOT_WITHDRAWN },
    ],
  },
  {
    id: 'clips',
    label: 'Moving shots',
    hint: 'Turns a photo into a few seconds of movement. Made on this Mac, free.',
    worker: 'render',
    patienceSec: HALF_HOUR,
    sources: [
      {
        ...RENDER,
        table: 'photo_clips',
        filters: { engine: 'in.(depthflow,kenburns,footage)' },
      },
    ],
  },
  {
    id: 'photos',
    label: 'Photo touch-ups',
    hint: 'Sharpens photos for films to come. Done only when nothing else waits, so a long line here is fine.',
    worker: 'render',
    patienceSec: null,
    sources: [
      { ...PHOTO, table: 'poi_photos', column: 'outpaint_status' },
      { ...PHOTO, table: 'poi_photos', column: 'enhanced_status' },
      { ...PHOTO, table: 'listing_photos', column: 'enhanced_status' },
    ],
  },
  {
    id: 'share-cuts',
    label: 'Videos to share',
    hint: 'The file an agent could send a client. Off since December 31, 2026: agents send links only.',
    worker: 'share-cuts',
    // One at a time, minutes each, and a batch of films brings a batch of these.
    patienceSec: 3 * 3600,
    sources: [
      {
        ...RENDER,
        table: 'share_cuts',
        // No word for "being made": the one in hand is still `requested`.
        waiting: ['requested'],
        active: [],
        enqueued: 'requested_at',
        completed: 'ready_at',
        failedAt: 'requested_at',
      },
    ],
  },
  {
    id: 'spotlights',
    label: 'Agents’ Spotlights',
    hint: 'Films agents handed in themselves.',
    worker: 'spotlights',
    patienceSec: 3 * 3600,
    sources: [
      {
        ...RENDER,
        table: 'agent_films',
        waiting: ['submitted'],
        active: [],
        done: ['live'],
        failed: [],
        enqueued: 'submitted_at',
        completed: 'live_at',
      },
    ],
  },
  {
    id: 'paid-clips',
    label: 'Paid clips',
    hint: 'Photos sent to the paid video model (Seedance). Costs money; empty unless somebody asked for one.',
    worker: 'seedance',
    patienceSec: HALF_HOUR,
    sources: [
      { ...SEEDANCE, table: 'photo_clips', filters: { engine: 'eq.seedance' } },
      { ...SEEDANCE, table: 'listing_photo_clips', filters: { engine: 'eq.seedance' } },
      { ...SEEDANCE, table: 'ai_tour_videos' },
    ],
  },
];

export interface QueueSnapshot {
  id: string;
  label: string;
  worker: QueueWorker;
  hint: string;
  waiting: number;
  active: number;
  failed24h: number;
  /** Null where the table does not say when a row was finished. */
  done24h: number | null;
  /** Since when the oldest waiting row has waited — the real "is it stuck" signal. */
  oldestWaitingAt: string | null;
  /** Start time of the oldest in-flight row. A day-old one is a dead claim. */
  oldestActiveAt: string | null;
  patienceSec: number | null;
  /** About how long until the line is empty, where that can be said. */
  etaMin: number | null;
  /** Set when this queue's read failed; the rest of the hub still renders. */
  error: string | null;
}

const DAY_MS = 24 * 3600 * 1000;

const inList = (values: string[]): string => `in.(${values.join(',')})`;
const oldest = (at: (string | null)[]): string | null =>
  at.filter((x): x is string => x !== null).sort()[0] ?? null;

async function loadSource(s: QueueSource) {
  const base = s.filters ?? {};
  const since = `gte.${new Date(Date.now() - DAY_MS).toISOString()}`;
  // The oldest row of a status and how many there are, in one read.
  const none = { count: 0, rows: [] };
  const line = async (statuses: string[]) => {
    if (statuses.length === 0) return none;
    return restQuery<Record<string, string>>(s.table, {
      ...base,
      [s.column]: inList(statuses),
      select: s.enqueued ?? 'id',
      limit: '1',
      ...(s.enqueued ? { order: `${s.enqueued}.asc` } : {}),
    });
  };
  const failedAt = s.failedAt ?? s.completed;
  const [waiting, active, failed, done] = await Promise.all([
    line(s.waiting),
    line(s.active),
    s.failed.length === 0
      ? none
      : restQuery(s.table, {
          ...base,
          ...s.failedOnly,
          [s.column]: inList(s.failed),
          select: 'id',
          limit: '1',
          ...(failedAt ? { [failedAt]: since } : {}),
        }),
    s.completed
      ? restQuery(s.table, {
          ...base,
          [s.column]: inList(s.done),
          [s.completed]: since,
          select: 'id',
          limit: '1',
        })
      : null,
  ]);
  const at = (rows: Record<string, string>[]) =>
    s.enqueued ? (rows[0]?.[s.enqueued] ?? null) : null;
  return {
    waiting: waiting.count,
    active: active.count,
    failed: failed.count,
    done: done?.count ?? null,
    oldestWaitingAt: at(waiting.rows),
    oldestActiveAt: at(active.rows),
  };
}

/** Films the Mac makes at once: `AT_ONCE` in `lib/review/mac.ts`. */
const FILMS_AT_ONCE = 8;

/**
 * The films themselves: boards passed on /review, waiting for the Mac to make
 * them and put them on show. The line the owner cares about, and until
 * phase1268 the one the page did not have. Its rows are what /review leaves
 * for the Mac (`host_commands`), which has no status column.
 */
async function loadFilms(): Promise<Omit<QueueSnapshot, 'error'>> {
  const board = { action: 'eq.board' };
  const since = new Date(Date.now() - DAY_MS).toISOString();
  const [waiting, active, done, stopped] = await Promise.all([
    restQuery<{ requested_at: string }>('host_commands', {
      ...board,
      done_at: 'is.null',
      started_at: 'is.null',
      select: 'requested_at',
      order: 'id.asc',
      limit: '1',
    }),
    restQuery<{ started_at: string }>('host_commands', {
      ...board,
      done_at: 'is.null',
      started_at: 'not.is.null',
      select: 'started_at',
      order: 'started_at.asc',
      limit: '1',
    }),
    restQuery<{ started_at: string; done_at: string }>('host_commands', {
      ...board,
      ok: 'is.true',
      target: 'in.(render,live)',
      done_at: `gte.${since}`,
      select: 'started_at,done_at',
      order: 'id.desc',
      limit: '50',
    }),
    // What stopped and still waits on somebody: Try again is on /review.
    restQuery('film_boards', {
      error: 'not.is.null',
      state: 'neq.closed',
      select: 'id',
      limit: '1',
    }),
  ]);
  const each = median(
    done.rows.map((r) => (Date.parse(r.done_at) - Date.parse(r.started_at)) / 60_000),
  );
  return {
    id: 'films',
    label: 'Films to make',
    hint: 'Boards passed on Review. The Mac makes eight at a time and puts each on show when it is done. A board you sent back goes first.',
    worker: 'mac-report',
    waiting: waiting.count,
    active: active.count,
    failed24h: stopped.count,
    done24h: done.count,
    oldestWaitingAt: waiting.rows[0]?.requested_at ?? null,
    oldestActiveAt: active.rows[0]?.started_at ?? null,
    patienceSec: HALF_HOUR,
    etaMin:
      each !== null && waiting.count > 0
        ? Math.ceil((waiting.count + active.count) / FILMS_AT_ONCE) * each
        : null,
  };
}

const EMPTY = {
  waiting: 0,
  active: 0,
  failed24h: 0,
  done24h: null,
  oldestWaitingAt: null,
  oldestActiveAt: null,
  etaMin: null,
};

async function loadQueue(spec: QueueSpec): Promise<Omit<QueueSnapshot, 'error'>> {
  const got = await Promise.all(spec.sources.map(loadSource));
  const sum = (f: (s: (typeof got)[number]) => number) => got.reduce((n, s) => n + f(s), 0);
  const { sources, ...named } = spec;
  return {
    ...named,
    waiting: sum((s) => s.waiting),
    active: sum((s) => s.active),
    failed24h: sum((s) => s.failed),
    done24h: got.some((s) => s.done !== null) ? sum((s) => s.done ?? 0) : null,
    oldestWaitingAt: oldest(got.map((s) => s.oldestWaitingAt)),
    oldestActiveAt: oldest(got.map((s) => s.oldestActiveAt)),
    etaMin: null,
  };
}

/** Every line, in the order they are served. One that cannot be read degrades to an error row. */
export async function loadQueues(): Promise<QueueSnapshot[]> {
  const guarded = (
    read: Promise<Omit<QueueSnapshot, 'error'>>,
    named: Pick<QueueSnapshot, 'id' | 'label' | 'hint' | 'worker' | 'patienceSec'>,
  ): Promise<QueueSnapshot> =>
    read.then(
      (q) => ({ ...q, error: null }),
      (e: unknown) => ({
        ...EMPTY,
        ...named,
        error: e instanceof Error ? e.message : 'read failed',
      }),
    );
  return Promise.all([
    guarded(loadFilms(), {
      id: 'films',
      label: 'Films to make',
      hint: '',
      worker: 'mac-report',
      patienceSec: HALF_HOUR,
    }),
    ...QUEUES.map(({ sources, ...named }) => guarded(loadQueue({ sources, ...named }), named)),
  ]);
}
