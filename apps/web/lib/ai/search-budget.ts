/**
 * How many searches a searching answer may make, said in its prompt
 * (phase1018). Its own file since phase1312: a community's research says it
 * to the Codex plan, and a file that only wants these words should not have
 * to load a paid model's client to get them (`codex-only.test.ts`).
 */

/** The searches and page reads one answer may make. */
export const SEARCH_BUDGET = { searches: 25, fetches: 15 } as const;

/**
 * The prompt with its search budget said out loud (phase1018). Not told,
 * Opus spent its 25 searches on the first categories and wrote "search
 * limit reached" for the rest — Bridgemill's post office, Canton's
 * restaurants. `plan` names what must be answered first. PURE.
 */
export function withSearchBudget(prompt: string, plan?: string): string {
  return `${prompt}

SEARCH BUDGET: you have at most ${SEARCH_BUDGET.searches} web searches and ${SEARCH_BUDGET.fetches} page fetches for this whole answer, and none after that. Plan before your first search${plan ? `: ${plan}` : '.'} Keep two searches in reserve to check what you are unsure of.`;
}
