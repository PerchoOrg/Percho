/**
 * Claude as a drop-in for the pipeline's text steps (phase1012).
 *
 * Owner 2026-12-12: his Anthropic credit ($351.77) expires in two days —
 * 「规则变了可以在监控下用 不要浪费了credit」 — and which model each step
 * uses is decided after a test run. So nothing here picks a model: every
 * step keeps its own `GEMINI_*_MODEL` variable, and a value that starts with
 * `claude-` sends that step here instead of to Gemini.
 *
 * "Under monitoring":
 * - The key is read from a file (`~/.config/percho/anthropic-key`), never
 *   from `ANTHROPIC_API_KEY` — the `claude` CLI on this Mac would pick that
 *   variable up too and bill the agent sessions to it.
 * - Every call is written to a ledger with its cost, and no call starts once
 *   the ledger reaches the cap (`PERCHO_ANTHROPIC_CAP_USD`, default $330 —
 *   under the balance, which the console stays the truth for).
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';

const HOME_DIR = path.join(homedir(), '.config', 'percho');
const KEY_FILE = process.env.PERCHO_ANTHROPIC_KEY_FILE ?? path.join(HOME_DIR, 'anthropic-key');
const LEDGER_FILE =
  process.env.PERCHO_ANTHROPIC_LEDGER ?? path.join(HOME_DIR, 'anthropic-ledger.jsonl');
const CAP_USD = Number(process.env.PERCHO_ANTHROPIC_CAP_USD ?? 330);

/** US dollars per million tokens: input, output, cache read, cache write (5 min). */
const PRICE: Record<string, [number, number, number, number]> = {
  'claude-fable-5-1': [10, 50, 1, 12.5],
  'claude-opus-5-5': [4, 20, 0.2, 5],
  'claude-sonnet-5-5': [2, 10, 0.2, 2.5],
  'claude-haiku-5-5': [0.1, 0.5, 0.01, 0.125],
};
/** Web search is billed per search, on top of the tokens its results add. */
const SEARCH_USD = 10 / 1000;

/** The searches and page reads one answer may make (`max_uses`). */
const SEARCHES = 25;
const FETCHES = 15;

/**
 * The prompt with its search budget said out loud (phase1018). Not told,
 * Opus spent its 25 searches on the first categories and wrote "search
 * limit reached" for the rest — Bridgemill's post office, Canton's
 * restaurants. `plan` names what must be answered first. PURE.
 */
export function withSearchBudget(prompt: string, plan?: string): string {
  return `${prompt}

SEARCH BUDGET: you have at most ${SEARCHES} web searches and ${FETCHES} page fetches for this whole answer, and none after that. Plan before your first search${plan ? `: ${plan}` : '.'} Keep two searches in reserve to check what you are unsure of.`;
}

/** True when a step's model setting names Claude. PURE. */
export function isClaudeModel(model: string | undefined): model is string {
  return Boolean(model?.startsWith('claude-'));
}

export interface ClaudeUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  searches: number;
}

/** What a call cost at list price, in dollars. Unknown models are priced as Fable. PURE. */
export function claudeCost(model: string, u: ClaudeUsage): number {
  const [i, o, cr, cw] = PRICE[model] ?? [10, 50, 1, 12.5];
  return (
    (u.input * i + u.output * o + u.cacheRead * cr + u.cacheWrite * cw) / 1e6 +
    u.searches * SEARCH_USD
  );
}

/** Dollars in the ledger's lines; a line that does not parse counts nothing. PURE. */
export function ledgerTotal(text: string): number {
  let total = 0;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const cost = (JSON.parse(line) as { cost?: unknown }).cost;
      if (typeof cost === 'number') total += cost;
    } catch {
      // a half-written line from a killed process — its call is still in the console
    }
  }
  return total;
}

/** Spent so far by this ledger. */
export function claudeSpent(): number {
  return existsSync(LEDGER_FILE) ? ledgerTotal(readFileSync(LEDGER_FILE, 'utf8')) : 0;
}

function record(entry: Record<string, unknown>) {
  mkdirSync(path.dirname(LEDGER_FILE), { recursive: true });
  appendFileSync(LEDGER_FILE, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
}

let client: Anthropic | null = null;
function anthropic(): Anthropic | null {
  if (client) return client;
  if (!existsSync(KEY_FILE)) return null;
  const apiKey = readFileSync(KEY_FILE, 'utf8').trim();
  if (!apiKey) return null;
  client = new Anthropic({ apiKey, maxRetries: 3 });
  return client;
}

export type ClaudeAnswer =
  | { ok: true; text: string; usage: ClaudeUsage; cost: number; seconds: number }
  | { ok: false; error: string; usage: ClaudeUsage; cost: number; seconds: number };

/**
 * One prompt to Claude. `search` lets it search and read pages (Gemini's
 * `google_search`); the answer is the text it writes after, joined.
 * `label` names the step in the ledger.
 */
export async function askClaude(
  prompt: string,
  opts: {
    model: string;
    label: string;
    search?: boolean;
    /** What a searching answer must find first (see `withSearchBudget`). */
    searchPlan?: string;
    maxTokens?: number;
  },
): Promise<ClaudeAnswer> {
  const started = Date.now();
  const usage: ClaudeUsage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, searches: 0 };
  const done = (r: { ok: true; text: string } | { ok: false; error: string }): ClaudeAnswer => {
    const cost = claudeCost(opts.model, usage);
    const seconds = Math.round((Date.now() - started) / 1000);
    if (cost > 0 || !r.ok) {
      record({
        label: opts.label,
        model: opts.model,
        ok: r.ok,
        cost: Number(cost.toFixed(4)),
        seconds,
        ...usage,
        ...(r.ok ? {} : { error: r.error.slice(0, 200) }),
      });
    }
    return { ...r, usage, cost, seconds };
  };

  const sdk = anthropic();
  if (!sdk) return done({ ok: false, error: `no Anthropic key at ${KEY_FILE}` });
  const spent = claudeSpent();
  if (spent >= CAP_USD) {
    return done({
      ok: false,
      error: `Anthropic cap reached: $${spent.toFixed(2)} of $${CAP_USD} spent`,
    });
  }

  const messages: Anthropic.Beta.BetaMessageParam[] = [
    { role: 'user', content: opts.search ? withSearchBudget(prompt, opts.searchPlan) : prompt },
  ];
  const effort = process.env.PERCHO_CLAUDE_EFFORT as
    | Anthropic.Beta.BetaOutputConfig['effort']
    | undefined;
  let text = '';
  try {
    // A searching answer can stop at `pause_turn` (the server's own tool loop
    // ran long); it is asked on with what it has written so far.
    for (let turn = 0; turn < 6; turn++) {
      const message = await sdk.beta.messages
        .stream({
          model: opts.model,
          max_tokens: opts.maxTokens ?? 64_000,
          messages,
          ...(opts.search
            ? {
                tools: [
                  { type: 'web_search_20260209', name: 'web_search', max_uses: SEARCHES },
                  { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: FETCHES },
                ],
              }
            : {}),
          ...(effort ? { output_config: { effort } } : {}),
          // A searching answer is many rounds, and each round reads the whole
          // conversation so far again; cached, the repeat costs a tenth.
          // Unset, Woodmont's research read 412k tokens to keep ~40k (phase1013).
          cache_control: { type: 'ephemeral' },
          // A policy decline is answered by another model in the same call
          // rather than coming back empty.
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
        })
        .finalMessage();
      const u = message.usage;
      usage.input += u.input_tokens;
      usage.output += u.output_tokens;
      usage.cacheRead += u.cache_read_input_tokens ?? 0;
      usage.cacheWrite += u.cache_creation_input_tokens ?? 0;
      usage.searches += u.server_tool_use?.web_search_requests ?? 0;
      for (const block of message.content) if (block.type === 'text') text += block.text;
      if (message.stop_reason === 'refusal') {
        return done({ ok: false, error: `refused (${message.stop_details?.category ?? '?'})` });
      }
      if (message.stop_reason === 'max_tokens') {
        return done({ ok: false, error: `answer stopped at max_tokens (${text.length} chars)` });
      }
      if (message.stop_reason !== 'pause_turn') break;
      messages.push({ role: 'assistant', content: message.content });
    }
  } catch (err) {
    return done({ ok: false, error: (err as Error).message.slice(0, 300) });
  }
  return text.trim()
    ? done({ ok: true, text })
    : done({ ok: false, error: 'Claude wrote no text' });
}
