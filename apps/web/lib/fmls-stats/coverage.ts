/**
 * How much of what FMLS sells in a year Percho's films cover (phase1304).
 *
 * Owner 2026-12-25, of film targets chosen list by list: 「要按照fmls的覆盖率」.
 * Every target carries its share of a year's sold volume (`countTargets`), so
 * coverage is a sum: the shares of the targets with a film on show, with a
 * board waiting, researched, or not begun — and the ladder says how many more
 * films, taken in order of what they sell, reach each next five points.
 *
 * Pure; `coverage-read.ts` reads the rows.
 */

/**
 * Where a target stands. `begun` is a film started that is neither on show
 * nor on a board: in the pipeline this minute, or stopped (no footage of its
 * own, withdrawn) and waiting for a person.
 */
export type TargetState = 'show' | 'board' | 'begun' | 'researched' | 'none';

export interface CoverageTarget {
  /** Of a year's FMLS sold volume. */
  share: number;
  /** Among every target of its kind, by volume; null once the list no longer holds it. */
  overallRank: number | null;
  state: TargetState;
}

export interface Bucket {
  n: number;
  share: number;
}

export interface KindCoverage {
  /** The targets on the list, and what they sell of the whole. */
  listed: Bucket;
  show: Bucket;
  board: Bucket;
  begun: Bucket;
  researched: Bucket;
  notStarted: Bucket;
  /**
   * `more` films, the targets not yet on show taken by rank, bring the share
   * on show `to` each next five points; the last step is the whole list.
   */
  ladder: Array<{ to: number; more: number }>;
}

const STEP = 0.05;
/** Shares are sums of many small fractions: a step a hair short of its mark is reached. */
const NEAR = 1e-9;

const BUCKET_OF: Record<TargetState, 'show' | 'board' | 'begun' | 'researched' | 'notStarted'> = {
  show: 'show',
  board: 'board',
  begun: 'begun',
  researched: 'researched',
  none: 'notStarted',
};

/**
 * One kind's coverage. A target the list no longer holds counts for the film
 * or the board it has, and for nothing once it has neither: it is not waited
 * for. PURE.
 */
export function coverageOf(targets: readonly CoverageTarget[]): KindCoverage {
  const empty = (): Bucket => ({ n: 0, share: 0 });
  const out: KindCoverage = {
    listed: empty(),
    show: empty(),
    board: empty(),
    begun: empty(),
    researched: empty(),
    notStarted: empty(),
    ladder: [],
  };
  const add = (b: Bucket, t: CoverageTarget) => {
    b.n += 1;
    b.share += t.share;
  };
  for (const t of targets) {
    const listed = t.overallRank !== null;
    if (listed) add(out.listed, t);
    if (listed || t.state === 'show' || t.state === 'board' || t.state === 'begun') {
      add(out[BUCKET_OF[t.state]], t);
    }
  }

  const waiting = targets
    .filter((t) => t.overallRank !== null && t.state !== 'show')
    .sort((a, b) => (a.overallRank ?? 0) - (b.overallRank ?? 0));
  let share = out.show.share;
  let mark = (Math.floor((share + NEAR) / STEP) + 1) * STEP;
  waiting.forEach((t, i) => {
    share += t.share;
    while (share + NEAR >= mark) {
      out.ladder.push({ to: Math.round(mark * 100) / 100, more: i + 1 });
      mark += STEP;
    }
  });
  // And the whole list, unless its end is one of the marks.
  const last = out.ladder.at(-1);
  if (waiting.length > 0 && (!last || Math.abs(last.to - share) > 1e-6)) {
    out.ladder.push({ to: share, more: waiting.length });
  }
  return out;
}

/** "17.3%". PURE. */
export const percent = (share: number) => `${(share * 100).toFixed(1)}%`;

/** A kind's coverage as a terminal prints it (`film:queue --coverage`, `film:targets`). PURE. */
export function coverageLines(kind: 'community' | 'city', c: KindCoverage): string[] {
  const many = kind === 'city' ? 'cities' : 'communities';
  const row = (label: string, b: Bucket) =>
    `  ${label.padEnd(12)} ${String(b.n).padStart(5)}  ${percent(b.share).padStart(6)}`;
  return [
    `${many}: ${c.listed.n} on the list hold ${percent(c.listed.share)} of what FMLS sells in a year`,
    row('on show', c.show),
    row('on a board', c.board),
    row('begun', c.begun),
    ...(kind === 'community' ? [row('researched', c.researched)] : []),
    row('not started', c.notStarted),
    c.ladder.length > 0
      ? `  on show reaches ${c.ladder.map((s) => `${percent(s.to)} with ${s.more} more`).join(', ')}`
      : '  nothing more on the list to put on show',
  ];
}
