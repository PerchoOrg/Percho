/**
 * One small job with words, on the Codex plan (phase1305).
 *
 * Owner 2026-12-25: 「codex 应该做除了照片，声音和渲染以外的需要ai帮助的所有工作」.
 * The big jobs were there already — research, facts, lines, translation —
 * each through `runCodex` with its own handling. The small ones were not: a
 * sentence under a place on a page, a line said again without a place that
 * was taken out, a music track's title. They asked Gemini's Flash from
 * wherever they ran. This is the one way they ask now.
 *
 * The Mac's only: there is no Codex on Vercel, so nothing a request runs may
 * call this (`codex-only.test.ts` keeps the paid models to photographs, voice
 * and music). A spent allowance fails the ask; nothing falls back to a paid
 * model.
 */
import { RESEARCH_CODEX_MODEL, runCodex } from '@/lib/insights/codex';

export type WordsAnswer = { ok: true; text: string } | { ok: false; text: ''; error: string };

export async function askWords(
  prompt: string,
  opts: {
    /** Names the job in the ledger (`~/.config/percho/codex-ledger.jsonl`). */
    label: string;
    /** The place it is for. */
    place?: string;
    /** True for a job that has to look something up; most write from what they are given. */
    search?: boolean;
    reasoning?: 'low' | 'medium' | 'high';
  },
): Promise<WordsAnswer> {
  try {
    const { text } = await runCodex(prompt, {
      model: RESEARCH_CODEX_MODEL,
      reasoning: opts.reasoning ?? 'low',
      search: opts.search === true,
      label: opts.label,
      place: opts.place,
      // One of hundreds: its chat is not kept among the owner's own.
      listed: false,
    });
    return { ok: true, text };
  } catch (err) {
    return { ok: false, text: '', error: (err as Error).message.slice(-300) };
  }
}
