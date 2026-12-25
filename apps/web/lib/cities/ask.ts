/**
 * One question to the research model, answered as JSON (phase843) — for the
 * city pipeline's `profile` and `script` steps.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { askClaude, isClaudeModel } from '@/lib/ai/claude';
import { geminiUsage, recordGemini } from '@/lib/ai/gemini';
import { isCodexModel, runCodex } from '@/lib/insights/codex';
import { GEMINI_API_BASE, postJson } from '@/lib/poi/tour-steps/research';

/** A searching call reads a dozen pages before it answers. */
const GROUNDED_TIMEOUT_MS = process.env.VERCEL ? 240_000 : 600_000;
const PLAIN_TIMEOUT_MS = 180_000;
const THINKING_TOKENS = 8192;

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
 * `grounded` lets the model search the web (it cannot also be held to JSON
 * output, so the answer is parsed out of its text).
 */
export async function askJson(
  prompt: string,
  opts: {
    grounded?: boolean;
    maxOutputTokens?: number;
    temperature?: number;
    /** A stronger model than the research default, for the film's direction (phase850). */
    model?: string;
  } = {},
): Promise<{ ok: true; value: unknown } | { ok: false; error: string }> {
  const model = opts.model ?? process.env.GEMINI_RESEARCH_MODEL ?? 'gemini-3.7-flash';
  if (isClaudeModel(model)) {
    const asked = await askClaude(prompt, { model, label: 'askJson', search: opts.grounded });
    if (!asked.ok) return asked;
    const value = jsonIn(asked.text);
    return value === null
      ? {
          ok: false,
          error: `no JSON in the answer (${asked.text.length} chars): ${asked.text.slice(-160)}`,
        }
      : { ok: true, value };
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { ok: false, error: 'GEMINI_API_KEY not set' };
  try {
    const res = await postJson(
      `${GEMINI_API_BASE}/${model}:generateContent`,
      { 'x-goog-api-key': key, 'content-type': 'application/json' },
      JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        ...(opts.grounded ? { tools: [{ google_search: {} }] } : {}),
        generationConfig: {
          temperature: opts.temperature ?? 0.4,
          // The model's thinking is counted against this limit: an 800-character
          // answer came back cut in half under 6,000. The answer's own size is
          // `maxOutputTokens`; the thinking gets its budget on top.
          maxOutputTokens: (opts.maxOutputTokens ?? 8000) + THINKING_TOKENS,
          thinkingConfig: { thinkingBudget: THINKING_TOKENS },
          ...(opts.grounded ? {} : { responseMimeType: 'application/json' }),
        },
      }),
      opts.grounded ? GROUNDED_TIMEOUT_MS : PLAIN_TIMEOUT_MS,
    );
    if (res.status < 200 || res.status >= 300) {
      return { ok: false, error: `Gemini HTTP ${res.status}: ${res.text.slice(0, 300)}` };
    }
    const data = JSON.parse(res.text) as {
      candidates?: Array<{ content?: { parts?: { text?: string; thought?: boolean }[] } }>;
    };
    recordGemini({ label: 'askJson', model: model, ok: true, usage: geminiUsage(data) });
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => p.text && !p.thought)
      .map((p) => p.text)
      .join('');
    const value = jsonIn(text);
    return value === null
      ? {
          ok: false,
          error: `no JSON in the answer (${text.length} chars): ${text.slice(0, 120)} … ${text.slice(-160)}`,
        }
      : { ok: true, value };
  } catch (err) {
    return { ok: false, error: (err as Error).message.slice(0, 300) };
  }
}

/** What one long answer cost: the tokens of every request it took. */
export interface AskUsage {
  input: number;
  output: number;
  thinking: number;
  /** Google searches the answer ran — billed apart, per search (phase1016). */
  searches?: number;
}

/**
 * One long searching answer (phase875) — the city's research on the
 * strongest model, which reads for ten minutes and writes tens of thousands
 * of tokens. Its thinking is the model's own: no budget is set. An answer
 * that stops at the request's limit (`finishReason: CONTINUATION`) is asked
 * on from its `continuationToken`, the request otherwise unchanged, and the
 * parts are joined (owner: 「不要停」). Mac only: past any request on Vercel.
 */
export async function askLong(
  prompt: string,
  opts: {
    model: string;
    grounded?: boolean;
    continuations?: number;
    /** On the Codex plan: the step in the ledger, and the city the chat is named for. */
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
  let continued = 0;
  const done = <T extends object>(r: T) => ({
    ...r,
    usage,
    seconds: Math.round((Date.now() - started) / 1000),
    continued,
  });
  if (isClaudeModel(opts.model)) {
    const asked = await askClaude(prompt, {
      model: opts.model,
      label: 'askLong',
      search: opts.grounded,
      maxTokens: 128_000,
    });
    usage.input = asked.usage.input + asked.usage.cacheRead + asked.usage.cacheWrite;
    usage.output = asked.usage.output;
    if (!asked.ok) return done({ ok: false as const, error: asked.error });
    const value = jsonIn(asked.text);
    return value === null
      ? done({
          ok: false as const,
          error: `no JSON in the answer (${asked.text.length} chars): ${asked.text.slice(0, 120)} … ${asked.text.slice(-160)}`,
        })
      : done({ ok: true as const, value });
  }
  // The owner's plan (phase1300), as a community's narration is: a spent
  // allowance fails the call, never a paid model in its place.
  if (isCodexModel(opts.model)) {
    try {
      const { text, tokens, searches } = await runCodex(prompt, {
        model: opts.model,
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
      return done({
        ok: false as const,
        error: (err as Error).message.slice(-300),
      });
    }
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) return done({ ok: false as const, error: 'GEMINI_API_KEY not set' });
  let text = '';
  let token: string | undefined;
  // Why the last request ended, kept for the error: an empty answer said only
  // "0 chars" (Woodstock's research, 2026-12-11 — 438 s, nothing generated).
  let ended = '';
  for (let request = 0; request <= (opts.continuations ?? 3); request++) {
    try {
      const res = await postJson(
        `${GEMINI_API_BASE}/${opts.model}:generateContent`,
        { 'x-goog-api-key': key, 'content-type': 'application/json' },
        JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          ...(opts.grounded ? { tools: [{ google_search: {} }] } : {}),
          generationConfig: { maxOutputTokens: 65_536 },
          ...(token ? { continuationToken: token } : {}),
        }),
        30 * 60_000,
      );
      if (res.status < 200 || res.status >= 300) {
        return done({
          ok: false as const,
          error: `Gemini HTTP ${res.status}: ${res.text.slice(0, 300)}`,
        });
      }
      const data = JSON.parse(res.text) as {
        candidates?: Array<{
          content?: { parts?: { text?: string; thought?: boolean }[] };
          finishReason?: string;
          finishMessage?: string;
          continuationToken?: string;
          groundingMetadata?: { webSearchQueries?: string[] };
        }>;
        promptFeedback?: { blockReason?: string };
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
          thoughtsTokenCount?: number;
        };
      };
      recordGemini({
        label: 'askLong',
        model: opts.model,
        ok: true,
        usage: geminiUsage(data),
      });
      usage.input += data.usageMetadata?.promptTokenCount ?? 0;
      usage.output += data.usageMetadata?.candidatesTokenCount ?? 0;
      usage.thinking += data.usageMetadata?.thoughtsTokenCount ?? 0;
      const candidate = data.candidates?.[0];
      usage.searches =
        (usage.searches ?? 0) + (candidate?.groundingMetadata?.webSearchQueries?.length ?? 0);
      ended = [
        candidate ? `finish ${candidate.finishReason ?? '(none)'}` : 'no candidate',
        candidate?.finishMessage,
        data.promptFeedback?.blockReason && `blocked ${data.promptFeedback.blockReason}`,
      ]
        .filter(Boolean)
        .join(' · ');
      text += (candidate?.content?.parts ?? [])
        .filter((p) => p.text && !p.thought)
        .map((p) => p.text)
        .join('');
      if (candidate?.finishReason !== 'CONTINUATION' || !candidate.continuationToken) break;
      token = candidate.continuationToken;
      continued++;
    } catch (err) {
      return done({ ok: false as const, error: (err as Error).message.slice(0, 300) });
    }
  }
  const value = jsonIn(text);
  return value === null
    ? done({
        ok: false as const,
        error: `no JSON in the answer (${text.length} chars; ${ended}${keepAnswer(text)}): ${text.slice(0, 120)} … ${text.slice(-160)}`,
      })
    : done({ ok: true as const, value });
}
