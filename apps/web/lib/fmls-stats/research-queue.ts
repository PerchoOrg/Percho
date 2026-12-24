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
 * The targets by rank that hold research and whose film has not been started:
 * what a board is made for next (phase1219). A row two targets share once.
 */
export function boardQueue(input: {
  targets: QueueTarget[];
  researched: ReadonlySet<string>;
  started: ReadonlySet<string>;
  nameIssue: (name: string) => string | null;
}): QueueTarget[] {
  const taken = new Set<string>();
  return [...input.targets]
    .sort((a, b) => a.rank - b.rank)
    .filter((t) => {
      const row = t.row;
      if (!row || taken.has(row.id)) return false;
      if (!input.researched.has(row.id) || input.started.has(row.id)) return false;
      if (input.nameIssue(row.name)) return false;
      taken.add(row.id);
      return true;
    });
}

/** A window by its length: "5h", "week". PURE. */
export function windowName(w: CodexLimitWindow): string {
  const mins = w.windowDurationMins;
  if (mins === 10080) return 'week';
  return mins ? `${Math.round(mins / 60)}h` : 'window';
}

/** "5h 41% · week 11%": the plan's windows, as many as it has. PURE. */
export function limitsLine(limits: CodexLimits): string {
  const windows = [limits.primary, limits.secondary].filter((w) => w !== null);
  return windows.map((w) => `${windowName(w)} ${w.usedPercent}%`).join(' · ') || 'no window read';
}

/** What a board's plan takes of the Codex week, in percent (87k tokens; 680k to a percent, 2026-12-23). */
export const PLAN_WEEK_PERCENT = 0.13;
/** Beside the boards' share: the films he passes are narrated again, and lines translated. */
const KEPT_MARGIN_PERCENT = 3;

/**
 * The share of the plan's longest window research leaves for the boards still
 * to be made (phase1233). Research ahead of every list would spend the week in
 * hours — 1,821 communities are three quarters of one — and the board loop,
 * which he set going at ten an hour, would stop for the rest of it. PURE.
 */
export function keptForBoards(boardsLeft: number): number {
  return boardsLeft > 0 ? Math.ceil(boardsLeft * PLAN_WEEK_PERCENT) + KEPT_MARGIN_PERCENT : 0;
}

/**
 * Whether Codex may be asked now: null, or why not and when to look again.
 * Every window is spent to the end (owner 2026-12-23, asked whether a fifth
 * of the week should be kept for the films' narration: 「不留」) — but for
 * `kept` percent of the longest, which research passes and the boards do not.
 */
export function researchWait(
  limits: CodexLimits,
  kept = 0,
): { why: string; until: number | null } | null {
  const at = (w: CodexLimitWindow) => (w.resetsAt ? w.resetsAt * 1000 : null);
  // The longer window first: its reset is the one to wait for.
  for (const w of [limits.secondary, limits.primary]) {
    if (w && w.usedPercent >= 100) return { why: `the ${windowName(w)} is spent`, until: at(w) };
  }
  const longest = limits.secondary ?? limits.primary;
  if (kept > 0 && longest && longest.usedPercent >= 100 - kept) {
    return {
      why: `the ${windowName(longest)} is at ${longest.usedPercent}%: the last ${kept}% is kept for the boards`,
      until: at(longest),
    };
  }
  if (limits.allowed === false) {
    const first = limits.primary ?? limits.secondary;
    return { why: 'the plan allows no more', until: first ? at(first) : null };
  }
  return null;
}
