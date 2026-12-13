/**
 * List prices of the models the pipeline calls — one table per provider, read
 * by the two clients (`gemini.ts`, `claude.ts`) for their ledgers and by the
 * admin's step summaries (`lib/cities/step-io.ts`). No imports: a client
 * component reads this file.
 */

/**
 * US dollars per million tokens, input and output (thinking is billed as
 * output). Searches are billed apart ($10 per 1,000) and not in these figures.
 * A model that is not here is written to the ledger with its tokens and no
 * cost — add its price rather than guess one.
 */
export const GEMINI_PRICE: Record<string, [number, number]> = {
  'gemini-4-carbon': [4, 20],
  'gemini-4-neon': [3, 15],
  'gemini-4-hydrogen': [1.5, 7.5],
  'gemini-3.1-pro-preview': [2, 12],
  'gemini-3.7-flash': [0.75, 3.75],
};

/** US dollars per million tokens: input, output, cache read, cache write (5 min). */
export const CLAUDE_PRICE: Record<string, [number, number, number, number]> = {
  'claude-fable-5-1': [10, 50, 1, 12.5],
  'claude-opus-5-5': [4, 20, 0.2, 5],
  'claude-sonnet-5-5': [2, 10, 0.2, 2.5],
  'claude-haiku-5-5': [0.1, 0.5, 0.01, 0.125],
};
