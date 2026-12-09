/**
 * One question to the research model, answered as JSON (phase843) — for the
 * city pipeline's `profile` and `script` steps.
 */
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
  try {
    return JSON.parse(body.slice(from, to + 1));
  } catch {
    return null;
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
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { ok: false, error: 'GEMINI_API_KEY not set' };
  const model = opts.model ?? process.env.GEMINI_RESEARCH_MODEL ?? 'gemini-3.7-flash';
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
