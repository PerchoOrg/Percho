/**
 * The Jobs tab (phase610): every kind of job the film pipeline runs, counted.
 *
 * Owner 2026-12-02: "video jobs - need to categorize the jobs and show the
 * success rate instead of the individual ones". The page this replaces listed
 * single rows out of six tables. Here a row is a KIND of job — a Ken Burns
 * clip, a community film — with how many were made, how many failed and why.
 *
 * Pure: rows in, categories out. The page does the reading.
 *
 * A film the owner took down is not a failure. It is stored as `failed` with
 * an `error` that begins "withdrawn" or "pulled" (phase366.21, phase530), and
 * nineteen of the twenty "failed" community films on 2026-12-02 were that. It
 * is counted apart and left out of the rate.
 */

export interface JobRow {
  status: string;
  error: string | null;
  /** When the job was asked for. */
  startedAt: string;
  /** When it last moved — for a finished job, when it finished. */
  endedAt: string | null;
  costUsd?: number | null;
}

export type JobState = 'done' | 'failed' | 'withdrawn' | 'waiting' | 'running' | 'other';

const WAITING = new Set(['pending', 'queued', 'requested', 'submitting']);
const RUNNING = new Set(['processing', 'running', 'rendering', 'generating']);
const DONE = new Set(['ready', 'done', 'approved', 'live']);

export function jobState(row: Pick<JobRow, 'status' | 'error'>): JobState {
  if (DONE.has(row.status)) return 'done';
  if (row.status === 'failed') {
    return /^\s*(withdrawn|pulled)\b/i.test(row.error ?? '') ? 'withdrawn' : 'failed';
  }
  if (WAITING.has(row.status)) return 'waiting';
  if (RUNNING.has(row.status)) return 'running';
  // `rejected`, `superseded`: a person's or a later job's verdict, not an outcome.
  return 'other';
}

export interface Span {
  done: number;
  failed: number;
  /** done / (done + failed); null when neither happened. */
  rate: number | null;
}

export interface FailureReason {
  reason: string;
  count: number;
  /** Most recent time it happened. */
  lastAt: string;
}

export interface JobCategory {
  key: string;
  group: string;
  label: string;
  hint: string;
  total: number;
  day: Span;
  week: Span;
  all: Span;
  waiting: number;
  running: number;
  /** Oldest job still waiting or running. */
  oldestOpenAt: string | null;
  withdrawn: number;
  /** Middle time from asked to finished, over the week's finished jobs. */
  medianSec: number | null;
  /** What the provider billed over the week; null for a free kind of job. */
  weekUsd: number | null;
  /** Why jobs failed, most frequent first, over everything read. */
  reasons: FailureReason[];
}

/**
 * An error with its ids, paths and numbers taken out, so "the same failure"
 * groups: `CalledProcessError: Command '['ffmpeg', '-y', '-i', '/var/…` is one
 * reason however many temp directories it names.
 */
export function failureReason(error: string | null): string {
  const text = (error ?? '').trim();
  if (!text) return 'no reason recorded';
  return text
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '…')
    .replace(/(\/[\w.@-]+){2,}/g, '…')
    .replace(/\b\d{3,}\b/g, '…')
    .replace(/\s+/g, ' ')
    .slice(0, 110);
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const hi = sorted[mid] ?? 0;
  return sorted.length % 2 ? hi : ((sorted[mid - 1] ?? 0) + hi) / 2;
}

const span = (done: number, failed: number): Span => ({
  done,
  failed,
  rate: done + failed > 0 ? done / (done + failed) : null,
});

export function summarize(
  spec: { key: string; group: string; label: string; hint: string; paid?: boolean },
  rows: readonly JobRow[],
  now: number,
): JobCategory {
  const dayAgo = now - 86_400_000;
  const weekAgo = now - 7 * 86_400_000;
  const count = { day: [0, 0], week: [0, 0], all: [0, 0] } as Record<string, [number, number]>;
  let waiting = 0;
  let running = 0;
  let withdrawn = 0;
  let oldestOpen: string | null = null;
  let usd = 0;
  const took: number[] = [];
  const reasons = new Map<string, FailureReason>();

  for (const r of rows) {
    const state = jobState(r);
    const ended = new Date(r.endedAt ?? r.startedAt).getTime();
    if (state === 'waiting' || state === 'running') {
      if (state === 'waiting') waiting += 1;
      else running += 1;
      if (!oldestOpen || r.startedAt < oldestOpen) oldestOpen = r.startedAt;
      continue;
    }
    if (state === 'withdrawn') {
      withdrawn += 1;
      continue;
    }
    if (state !== 'done' && state !== 'failed') continue;
    const i = state === 'done' ? 0 : 1;
    (count.all as [number, number])[i] += 1;
    if (ended >= weekAgo) (count.week as [number, number])[i] += 1;
    if (ended >= dayAgo) (count.day as [number, number])[i] += 1;
    if (state === 'done' && ended >= weekAgo) {
      usd += r.costUsd ?? 0;
      const sec = (ended - new Date(r.startedAt).getTime()) / 1000;
      if (sec > 0) took.push(sec);
    }
    if (state === 'failed') {
      const reason = failureReason(r.error);
      const at = r.endedAt ?? r.startedAt;
      const cur = reasons.get(reason);
      reasons.set(reason, {
        reason,
        count: (cur?.count ?? 0) + 1,
        lastAt: cur && cur.lastAt > at ? cur.lastAt : at,
      });
    }
  }

  return {
    ...spec,
    total: rows.length,
    day: span(...(count.day as [number, number])),
    week: span(...(count.week as [number, number])),
    all: span(...(count.all as [number, number])),
    waiting,
    running,
    oldestOpenAt: oldestOpen,
    withdrawn,
    medianSec: median(took),
    weekUsd: spec.paid ? usd : null,
    reasons: [...reasons.values()].sort(
      (a, b) => b.count - a.count || (a.lastAt < b.lastAt ? 1 : -1),
    ),
  };
}
