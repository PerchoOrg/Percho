/**
 * The Dashboard's reading of `site_check_buckets` (phase1051): how much of a
 * stretch the site was up, how fast it answered, and when it was not. Pure.
 */

export interface CheckBucket {
  bucket: string;
  /** Checks that should have run in it; a missed one is the database down. */
  expected: number;
  up: number;
  feed_p50: number | null;
  feed_p95: number | null;
  db_p50: number | null;
  db_p95: number | null;
  total_p50: number | null;
  total_p95: number | null;
}

/** Share of the checked minutes that answered well; null when none were due. */
export function uptime(buckets: readonly CheckBucket[]): number | null {
  const expected = buckets.reduce((n, b) => n + b.expected, 0);
  if (expected === 0) return null;
  return buckets.reduce((n, b) => n + Math.min(b.up, b.expected), 0) / expected;
}

/** Minutes down in the stretch. */
export function minutesDown(buckets: readonly CheckBucket[]): number {
  return buckets.reduce((n, b) => n + Math.max(0, b.expected - b.up), 0);
}

/** The middle of a figure's buckets — what a check usually took. */
export function typical(values: readonly (number | null)[]): number | null {
  const seen = values.filter((v): v is number => v !== null).sort((a, b) => a - b);
  if (seen.length === 0) return null;
  return seen[Math.floor((seen.length - 1) / 2)] ?? null;
}

/** The largest a figure got in the stretch. */
export function worst(values: readonly (number | null)[]): number | null {
  const seen = values.filter((v): v is number => v !== null);
  return seen.length === 0 ? null : Math.max(...seen);
}

/** `850 ms`, `2.4 s`. */
export function formatMs(ms: number | null): string {
  if (ms === null) return '—';
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

/** `99.93%`; two decimals, because an hour a week is 0.6%. */
export function formatUptime(share: number | null): string {
  if (share === null) return '—';
  return `${(Math.floor(share * 10000) / 100).toFixed(2)}%`;
}

/** Stretches with a failed or missed check, newest first, neighbours joined. */
export function outages(
  buckets: readonly CheckBucket[],
  bucketMinutes: number,
): { from: string; minutes: number; down: number }[] {
  const out: { from: string; minutes: number; down: number }[] = [];
  let open: { from: string; minutes: number; down: number } | null = null;
  for (const b of buckets) {
    const down = Math.max(0, b.expected - b.up);
    if (down === 0) {
      open = null;
      continue;
    }
    if (open) {
      open.minutes += bucketMinutes;
      open.down += down;
    } else {
      open = { from: b.bucket, minutes: bucketMinutes, down };
      out.push(open);
    }
  }
  return out.reverse();
}
