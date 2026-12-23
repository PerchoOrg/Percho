/**
 * Which film target is researched next, and when Codex may be asked (phase1189).
 *
 * Owner 2026-12-23: 「不间断的用codex跑research 不要浪费5h的额度 … 选择下一个
 * community 的方式就是从admin fmls phase 1 target里按照从大到小的顺序」. Research
 * is the one step that costs nothing but the plan's allowance, so it runs
 * ahead of the films: every target by rank, whatever its form or city, that
 * has a Percho row and no research yet. The answer is kept on a run that holds
 * nothing else; a film started later carries it (`carriedResearch`).
 *
 * Pure; `scripts/admin/research-loop.ts` reads the rows and asks.
 */

import type { CodexLimitWindow, CodexLimits } from '@/lib/insights/codex';
import type { QueueTarget } from './target-queue';

/** A run of a community, as far as the queues need it. */
export interface RunMark {
  community_id: string;
  /** `community_tour_runs.status`: `researching` until a later step moves it. */
  status: string;
  /** `step_results.agent_research.agents.gemini_a.ok`. */
  ok: boolean | null;
  /** `step_results.spotlight.agent_film_id`: an agent's own film. */
  spotlight: string | null;
}

/**
 * The communities whose film has been started: a run that went past research,
 * or an agent's Spotlight. A run that only researched is not one — `resolve`
 * is the first step to move a run's status.
 */
export function startedOf(runs: readonly RunMark[]): Set<string> {
  return new Set(
    runs.filter((r) => r.status !== 'researching' || r.spotlight).map((r) => r.community_id),
  );
}

/** The communities with a research answer on some run. */
export function researchedOf(runs: readonly RunMark[]): Set<string> {
  return new Set(runs.filter((r) => r.ok === true).map((r) => r.community_id));
}

export type ResearchHeld = 'no_row' | 'name' | 'researched' | 'started';

/** The targets by rank: those to research, and those passed over with why. */
export function researchQueue(input: {
  targets: QueueTarget[];
  researched: ReadonlySet<string>;
  started: ReadonlySet<string>;
  /** `communityNameIssue`: a plat's or one side's name is not researched. */
  nameIssue: (name: string) => string | null;
}): { ready: QueueTarget[]; held: Array<{ target: QueueTarget; why: ResearchHeld }> } {
  const ready: QueueTarget[] = [];
  const held: Array<{ target: QueueTarget; why: ResearchHeld }> = [];
  const taken = new Set<string>();
  for (const t of [...input.targets].sort((a, b) => a.rank - b.rank)) {
    const why: ResearchHeld | null = !t.row
      ? 'no_row'
      : input.researched.has(t.row.id) || taken.has(t.row.id)
        ? 'researched'
        : // A film made before research was kept: its run is the film's, not ours to add to.
          input.started.has(t.row.id)
          ? 'started'
          : input.nameIssue(t.row.name)
            ? 'name'
            : null;
    if (why) held.push({ target: t, why });
    else {
      ready.push(t);
      if (t.row) taken.add(t.row.id);
    }
  }
  return { ready, held };
}

/**
 * The share of the week research leaves alone: the films' narration and the
 * owner's own chats run on the same plan, and a week spent on research in its
 * first two days would stop them for the other five.
 */
export const WEEK_KEPT_PERCENT = 20;
/** In the week's last day what was kept is research's too: unused, it is lost. */
export const WEEK_RELEASE_MS = 24 * 3_600_000;

/**
 * Whether research may ask now: null, or why not and when to look again.
 * The five-hour window is spent to the end; the week to `WEEK_KEPT_PERCENT`.
 */
export function researchWait(
  limits: CodexLimits,
  now: number,
): { why: string; until: number | null } | null {
  const at = (w: CodexLimitWindow | null) => (w?.resetsAt ? w.resetsAt * 1000 : null);
  const week = limits.secondary;
  if (week && week.usedPercent >= 100) return { why: 'the week is spent', until: at(week) };
  const five = limits.primary;
  if ((five && five.usedPercent >= 100) || limits.allowed === false)
    return { why: 'the five hours are spent', until: at(five) };
  const weekEnds = at(week);
  if (
    week &&
    week.usedPercent >= 100 - WEEK_KEPT_PERCENT &&
    weekEnds !== null &&
    weekEnds - now > WEEK_RELEASE_MS
  )
    return {
      why: `the week is at ${week.usedPercent}%: the rest is kept for the films until its last day`,
      until: weekEnds - WEEK_RELEASE_MS,
    };
  return null;
}
