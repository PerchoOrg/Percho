/**
 * The film steps that run on the Mac at the admin page's asking (phase614).
 *
 * `listings` and `explore` are `pnpm tour` steps with no route: one reads the
 * FMLS feed with a token only the Mac holds, the other runs ten minutes and
 * writes the checkout's data files. The page leaves a `host_commands` row and
 * the Mac's reporter runs the command (`scripts/admin/mac-report.ts`). This
 * file is the shape both sides agree on, and reading a row back as a state.
 */

/**
 * A community's: the FMLS galleries (the feed's token), the schools' own
 * sites and the page after the film (minutes of fetching, phase843), and the
 * Explore page.
 */
export const COMMUNITY_MAC_STEPS = [
  // The whole film, research to an off-air cut (phase871): what the admin's
  // "Start film" box queues for a community not yet in the pipeline.
  'film',
  // Asked of the Codex plan, which only the Mac has (phase1312): run in a
  // request they were Gemini's — a second, weaker standard for the same step.
  'research',
  'plan',
  'listings',
  'schools',
  // Picture fingerprints, which find copies of one picture (phase860).
  'fingerprint',
  'around',
  'explore',
] as const;
/**
 * A city's: the fetch steps past Google's photos (phase849) — its own sites,
 * Commons, its neighbourhoods' listing galleries (the feed's token), its
 * schools' sites — then its profile (census figures and checked research) and
 * its film's script (phase843). Minutes of fetching, searching and drafting
 * each, past what a request may run.
 */
export const CITY_MAC_STEPS = [
  // The whole film, every step after the next, to an off-air cut (phase861):
  // the admin's "Run automated steps" for a city.
  'film',
  // The research everything stands on: ten minutes on the strongest model
  // (phase875).
  'research',
  // The film's direction, by the strongest model, after `profile` (phase854).
  'story',
  // A city's merged chips (phase886): Google's photos then Commons', tags
  // then fingerprints — the second half of each is the Mac's.
  'photos',
  'tag',
  'ingest',
  // The direction's wanted pictures, and the fingerprints that find copies
  // (phase859; Pillow is the Mac's).
  'shots',
  'fingerprint',
  'commons',
  'listings',
  'schools',
  'profile',
  'script',
  // Schools, hazards, everyday places, the places after the film (phase863).
  'page',
] as const;
export const MAC_STEPS = [
  ...COMMUNITY_MAC_STEPS,
  ...CITY_MAC_STEPS.filter(
    (s) =>
      s !== 'film' &&
      s !== 'research' &&
      s !== 'listings' &&
      s !== 'schools' &&
      s !== 'fingerprint',
  ),
] as const;
export type MacStep = (typeof MAC_STEPS)[number];

export function isMacStep(s: string): s is MacStep {
  return (MAC_STEPS as readonly string[]).includes(s);
}

/**
 * Whether the Mac runs this step for this kind of film. A community's
 * `ingest` is a request's work; a city's is the Mac's.
 */
export function runsOnMac(kind: 'community' | 'city', s: string): boolean {
  return ((kind === 'city' ? CITY_MAC_STEPS : COMMUNITY_MAC_STEPS) as readonly string[]).includes(
    s,
  );
}

export interface MacStepRow {
  target: string;
  requested_at: string;
  started_at: string | null;
  done_at: string | null;
  ok: boolean | null;
  message: string | null;
}

export type MacStepState = 'waiting' | 'running' | 'done' | 'failed';

export interface MacStepStatus {
  state: MacStepState;
  /** When it last changed. */
  at: string;
  message: string | null;
}

/** The newest row per step, as the strip shows it. Rows arrive newest first. */
export function macStepStatuses(
  rows: readonly MacStepRow[],
): Partial<Record<MacStep, MacStepStatus>> {
  const out: Partial<Record<MacStep, MacStepStatus>> = {};
  for (const r of rows) {
    if (!isMacStep(r.target) || out[r.target]) continue;
    out[r.target] = r.done_at
      ? { state: r.ok ? 'done' : 'failed', at: r.done_at, message: r.message }
      : r.started_at
        ? { state: 'running', at: r.started_at, message: null }
        : { state: 'waiting', at: r.requested_at, message: null };
  }
  return out;
}

/**
 * A Mac step's chip, from the page's queue row and the run's own record.
 *
 * `pnpm tour` writes `listings` and `explore` into the run's `step_results`
 * whoever starts it — the Mac at the page's asking, or someone at a terminal
 * (phase657). The queue row alone left every film made from the terminal
 * showing an empty chip. A row still waiting or running wins; otherwise the
 * newer of the two says how it ended.
 */
export function macStepState(
  queued: MacStepStatus | undefined,
  recorded: { error?: unknown; ran_at?: string } | undefined,
): { state: MacStepState | 'idle'; message: string | null } {
  if (queued && (queued.state === 'waiting' || queued.state === 'running'))
    return { state: queued.state, message: null };
  const fromRun = recorded
    ? {
        state: recorded.error ? ('failed' as const) : ('done' as const),
        message: typeof recorded.error === 'string' ? recorded.error : null,
      }
    : null;
  if (!queued) return fromRun ?? { state: 'idle', message: null };
  if (fromRun && recorded?.ran_at && Date.parse(recorded.ran_at) > Date.parse(queued.at))
    return fromRun;
  return { state: queued.state, message: queued.message };
}
