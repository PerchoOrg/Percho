/**
 * The one way a `generateContent` request goes to Gemini (phase1025).
 *
 * Until this existed eleven files each wrote their own `fetch` to the same
 * URL, with five different retry rules, and only Claude's calls were written
 * down with what they cost — while Gemini was most of the bill ($109.84 for
 * 1–11 December). What is here is what those copies shared:
 *
 * - the URL and the key header;
 * - a deadline on every call (one that never answers holds a pipeline slot
 *   for ever — see `google-places.ts`, owner 2026-08-23);
 * - an optional back-off on 429/503, for callers that run many at once;
 * - a ledger line per call: who asked (`label`), the model, the tokens, and
 *   the cost where the model's price is known.
 *
 * It does not build prompts, choose models or read the answer's JSON — each
 * caller keeps its own request body and its own `GEMINI_*_MODEL` variable.
 * `tour-steps/research.ts` and `cities/ask.ts` send through `postJson`
 * (node:https, for answers that take longer than fetch's header timeout
 * allows); they write to the same ledger with `recordGemini`.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { GEMINI_PRICE } from './prices';

const LEDGER_FILE =
  process.env.PERCHO_GEMINI_LEDGER ??
  path.join(homedir(), '.config', 'percho', 'gemini-ledger.jsonl');

export const geminiUrl = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

/** The part of a `generateContent` answer the callers read. */
export interface GeminiResponse {
  candidates?: {
    content?: {
      parts?: {
        text?: string;
        /** A thinking block, not part of the answer. */
        thought?: boolean;
        inlineData?: { mimeType?: string; data?: string };
      }[];
    };
    finishReason?: string;
  }[];
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
  };
}

export interface GeminiUsage {
  input: number;
  output: number;
  thinking: number;
}

/** Tokens from an answer's `usageMetadata`. PURE. */
export function geminiUsage(data: GeminiResponse): GeminiUsage {
  const u = data.usageMetadata ?? {};
  return {
    input: u.promptTokenCount ?? 0,
    output: u.candidatesTokenCount ?? 0,
    thinking: u.thoughtsTokenCount ?? 0,
  };
}

/** What a call cost at list price, in dollars; null for a model with no known price. PURE. */
export function geminiCost(model: string, u: GeminiUsage): number | null {
  const price = GEMINI_PRICE[model];
  if (!price) return null;
  return (u.input * price[0] + (u.output + u.thinking) * price[1]) / 1e6;
}

/**
 * One line in the ledger. Never throws: on Vercel the home directory cannot
 * be written, and a call's answer matters more than its record.
 */
export function recordGemini(entry: {
  label: string;
  model: string;
  ok: boolean;
  usage?: GeminiUsage;
  /** What it cost, for a call billed by the piece and not by tokens (a music track). */
  cost?: number;
  seconds?: number;
  error?: string;
}): void {
  if (process.env.VERCEL || process.env.VITEST) return;
  try {
    const cost = entry.cost ?? (entry.usage ? geminiCost(entry.model, entry.usage) : null);
    mkdirSync(path.dirname(LEDGER_FILE), { recursive: true });
    appendFileSync(
      LEDGER_FILE,
      `${JSON.stringify({
        at: new Date().toISOString(),
        label: entry.label,
        model: entry.model,
        ok: entry.ok,
        ...(cost === null ? {} : { cost: Number(cost.toFixed(5)) }),
        ...(entry.seconds === undefined ? {} : { seconds: entry.seconds }),
        ...(entry.usage ?? {}),
        ...(entry.error ? { error: entry.error.slice(0, 200) } : {}),
      })}\n`,
    );
  } catch {
    // no ledger on this machine
  }
}

export type GeminiAnswer =
  | { ok: true; data: GeminiResponse; text: string | null; usage: GeminiUsage }
  /** `status` 0: the request itself failed (deadline, network). `body` is the answer's first 300 characters. */
  | { ok: false; status: number; body: string };

/**
 * POST one `generateContent` body. `retries` re-asks after a 429/503, waiting
 * 2 s, 4 s, 8 s …; the default is none, because most callers have an answer
 * for "no" that is better than waiting.
 */
export async function geminiGenerate(
  model: string,
  body: unknown,
  opts: { label: string; timeoutMs?: number; retries?: number },
): Promise<GeminiAnswer> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { ok: false, status: 0, body: 'GEMINI_API_KEY not set' };
  const started = Date.now();
  const seconds = () => Math.round((Date.now() - started) / 1000);
  const send = () =>
    fetch(geminiUrl(model), {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 60_000),
    });
  try {
    let res = await send();
    for (
      let attempt = 0;
      (res.status === 429 || res.status === 503) && attempt < (opts.retries ?? 0);
      attempt += 1
    ) {
      await new Promise((r) => setTimeout(r, 2_000 * 2 ** attempt));
      res = await send();
    }
    if (!res.ok) {
      const text = (await res.text()).slice(0, 300);
      recordGemini({
        label: opts.label,
        model,
        ok: false,
        seconds: seconds(),
        error: `${res.status} ${text}`,
      });
      return { ok: false, status: res.status, body: text };
    }
    const data = (await res.json()) as GeminiResponse;
    const usage = geminiUsage(data);
    recordGemini({ label: opts.label, model, ok: true, usage, seconds: seconds() });
    const text = data.candidates?.[0]?.content?.parts?.find((p) => p.text)?.text ?? null;
    return { ok: true, data, text, usage };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    recordGemini({ label: opts.label, model, ok: false, seconds: seconds(), error: message });
    return { ok: false, status: 0, body: message };
  }
}
