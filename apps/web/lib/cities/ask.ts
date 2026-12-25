/**
 * One question to the research model, answered as JSON (phase843) — for the
 * city pipeline's `profile` and `script` steps.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RESEARCH_CODEX_MODEL, isCodexModel, runCodex } from '@/lib/insights/codex';

/** The JSON object in a model's answer, fenced or not. Null when there is none. PURE. */
export function jsonIn(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = (fenced?.[1] ?? text).trim();
  const from = body.indexOf('{');
  const to = body.lastIndexOf('}');
  if (from < 0 || to <= from) return null;
  const json = body.slice(from, to + 1);
  try {
    return JSON.parse(json);
  } catch {
    // A backslash before a character JSON does not escape (phase1022.9):
    // Gainesville's research wrote "Gainesville\'s" — 74,674 characters
    // otherwise whole — and Brookhaven's first answer likely the same. The
    // backslash is dropped; nothing else is touched.
    try {
      return JSON.parse(
        json.replace(/\\([\s\S])/g, (m, c: string) => ('"\\/bfnrtu'.includes(c) ? m : c)),
      );
    } catch {
      return null;
    }
  }
}

/**
 * A long answer that would not parse, kept on the Mac (phase1022.2):
 * Brookhaven's research came back whole — 67,180 characters, opening and
 * closing brace — with a slip somewhere inside, and only its first and last
 * lines were kept, so the paid answer could be neither read nor mended.
 * Returns "; kept at <path>" for the error, or '' where there is no disk.
 */
function keepAnswer(text: string): string {
  if (process.env.VERCEL || !text) return '';
  try {
    const dir = join(tmpdir(), 'percho-answers');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}.txt`);
    writeFileSync(file, text);
    return `; kept at ${file}`;
  } catch {
    return '';
  }
}

/**
 * On the Codex plan since phase1300 (owner: 「搬」), as research and the
 * narration are; Gemini's Flash before. `grounded` lets it search the web.
 * The Mac's only: every step that asks is one the Mac runs.
 */
export async function askJson(
  prompt: string,
  opts: {
    /** Names the step in the ledger, and with the city the chat in the Codex app. */
    label: string;
    place: string;
    grounded?: boolean;
    reasoning?: 'low' | 'medium' | 'high';
  },
): Promise<{ ok: true; value: unknown } | { ok: false; error: string }> {
  try {
    const { text } = await runCodex(prompt, {
      model: RESEARCH_CODEX_MODEL,
      search: opts.grounded === true,
      reasoning: opts.reasoning,
      label: opts.label,
      place: opts.place,
    });
    const value = jsonIn(text);
    return value === null
      ? {
          ok: false,
          error: `no JSON in the answer (${text.length} chars): ${text.slice(0, 120)} … ${text.slice(-160)}`,
        }
      : { ok: true, value };
  } catch (err) {
    return { ok: false, error: (err as Error).message.slice(-300) };
  }
}

/** What one long answer cost: the tokens of every request it took. */
export interface AskUsage {
  input: number;
  output: number;
  thinking: number;
  /** The searches the answer ran. */
  searches?: number;
}

/**
 * One long answer (phase875), asked of the Codex plan — the city's research,
 * which reads for ten minutes, a script, a section, a direction. Mac only:
 * past any request on Vercel. A spent allowance fails the call; nothing falls
 * back to a paid model.
 *
 * Until phase1300 this was Gemini's Carbon, and until phase1312 the paid
 * models were still reachable by naming one in `model`: a job with words is
 * the plan's (CLAUDE.md §11), so a model that is not Codex's is answered by
 * the research model.
 */
export async function askLong(
  prompt: string,
  opts: {
    /** A Codex model; anything else is the research model. */
    model?: string;
    grounded?: boolean;
    /** The step in the ledger, and the city the chat is named for. */
    label?: string;
    place?: string;
    reasoning?: 'low' | 'medium' | 'high';
    timeoutMs?: number;
  },
): Promise<
  | { ok: true; value: unknown; usage: AskUsage; seconds: number; continued: number }
  | { ok: false; error: string; usage: AskUsage; seconds: number; continued: number }
> {
  const started = Date.now();
  const usage: AskUsage = { input: 0, output: 0, thinking: 0 };
  const done = <T extends object>(r: T) => ({
    ...r,
    usage,
    seconds: Math.round((Date.now() - started) / 1000),
    // Codex answers whole: nothing is asked on.
    continued: 0,
  });
  try {
    const { text, tokens, searches } = await runCodex(prompt, {
      model: isCodexModel(opts.model) ? opts.model : RESEARCH_CODEX_MODEL,
      search: opts.grounded === true,
      label: opts.label ?? 'askLong',
      place: opts.place,
      reasoning: opts.reasoning,
      timeoutMs: opts.timeoutMs,
    });
    usage.output = tokens ?? 0;
    usage.searches = searches;
    const value = jsonIn(text);
    return value === null
      ? done({
          ok: false as const,
          error: `no JSON in the answer (${text.length} chars${keepAnswer(text)}): ${text.slice(0, 120)} … ${text.slice(-160)}`,
        })
      : done({ ok: true as const, value });
  } catch (err) {
    return done({ ok: false as const, error: (err as Error).message.slice(-300) });
  }
}
