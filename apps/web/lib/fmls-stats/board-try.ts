/**
 * What the board loop keeps of a community it took to a board, and when a
 * failure is not the community's own (phase1304).
 *
 * The loop tries a community once (`board-loop.ts`: a board costs about 75
 * cents on Google Maps, and a job nobody watches must not pay twice). On
 * 2026-12-25 Gemini's prepaid credit ran out at 11:27 UTC and the next 33
 * communities were each kept as tried, by a line that said only "FAILED at
 * start: exit 1"; a full disk the same afternoon did the same. Neither was the
 * community's failure. So: the batch says where a film stopped and why
 * (`failureOf`), an outage is told from the community's own failure
 * (`outageOf`), and a community stopped by one is held, not spent
 * (`keepOutcome`) — the loop then tries ONE community at a time, at longer and
 * longer waits, until a batch comes back clean (`hoursAfterOutage`).
 *
 * Pure; `scripts/admin/board-loop.ts` and `run-community-batch.ts` do the I/O.
 */

export interface Failure {
  /** The step the film stopped in. */
  step: string;
  why: string;
}

/**
 * Where a film's log stops, and what it says there: the last step's line and
 * whatever follows it — a step that dies prints its error under its own name,
 * often over several lines, and `tour` ends on `stopped: {…}`. Null when no
 * step was begun. PURE.
 */
export function failureOf(log: string): Failure | null {
  const lines = log.split('\n');
  let at = -1;
  let step = '';
  let first = '';
  lines.forEach((raw, i) => {
    // `.` stops at the \r a step's progress is drawn over with: the line is taken whole.
    const m = raw.match(/^(\w+) … ([\s\S]*)$/);
    if (!m?.[1] || m[2] === undefined) return;
    at = i;
    step = m[1];
    // Progress is drawn over with \r on the same line; what was drawn last is the verdict.
    first = m[2].split('\r').pop() ?? '';
  });
  if (at < 0) return null;
  const rest = lines
    .slice(at + 1)
    .filter((l) => !l.startsWith('stopped:'))
    .map((l) => l.split('\r').pop() ?? '');
  const why = [first, ...rest]
    .join(' ')
    // A step that was only drawing its progress when it died said nothing.
    .replace(/\s*(rendering|enhancing|approved|cutting) [^…]*…/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { step, why };
}

export type Outage = 'Gemini credit' | 'disk full' | 'Codex allowance' | 'network';

const OUTAGES: Array<[Outage, RegExp]> = [
  [
    'Gemini credit',
    /prepayment credits|credits are depleted|(gemini[^.]{0,40}|files\.start|HTTP|"code":) ?402\b/i,
  ],
  ['disk full', /ENOSPC|no space left on device/i],
  ['Codex allowance', /usage limit|the plan allows no more/i],
  [
    'network',
    /fetch failed|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|getaddrinfo|socket hang up|network is unreachable/i,
  ],
];

/**
 * The outage a failure names, or null when the failure is the community's own
 * (no footage of its own, a plan refused) or says nothing to tell by. PURE.
 */
export function outageOf(said: string): Outage | null {
  return OUTAGES.find(([, pattern]) => pattern.test(said))?.[0] ?? null;
}

/** A community stopped by outages this often is kept as tried after all. */
export const OUTAGE_TRIES = 3;

export interface Kept {
  at: string;
  said: string;
}

/** `~/.config/percho/board-loop.json`. `held` came with phase1304: a file without it has none. */
export interface BoardLoopState {
  /** Never taken again by the job: its board is on /review, or it failed and waits for a person. */
  tried: Record<string, Kept>;
  /** Stopped by an outage, to be taken again: what was said, and how many times. */
  held?: Record<string, Kept & { times: number }>;
}

/**
 * The state after the batch said `said` of `slug` (`ok`, or its failure). A
 * failure that is an outage holds the community for another try, up to
 * OUTAGE_TRIES; anything else is its one try. PURE.
 */
export function keepOutcome(
  state: BoardLoopState,
  slug: string,
  said: string,
  at: string,
): BoardLoopState {
  const held = { ...(state.held ?? {}) };
  const tried = { ...state.tried };
  const times = (held[slug]?.times ?? 0) + 1;
  const outage = said === 'ok' ? null : outageOf(said);
  if (outage && times < OUTAGE_TRIES) {
    held[slug] = { at, said, times };
    return { tried, held };
  }
  delete held[slug];
  tried[slug] = {
    at,
    said: outage ? `${said} (${outage}, ${times} times: left for a person)` : said,
  };
  return { tried, held };
}

/**
 * How long the loop waits, in hours, after its nth batch in a row that an
 * outage stopped: 1, 2, 4, 8, then 12. Each of those batches is one community,
 * so a day's outage costs a handful of tries, not ten an hour. PURE.
 */
export function hoursAfterOutage(inARow: number): number {
  return Math.min(12, 2 ** Math.max(0, inARow - 1));
}
