/**
 * Taking shots out of a film that is on show, and nothing else (phase611,
 * phase762): the shipped cut minus those shots — not a re-plan. Nothing takes
 * their place and nothing else moves.
 *
 *   · A narration line spoken over a removed shot is said again so that it no
 *     longer names the place nobody sees (`lineWithout`: one small ask a line;
 *     the line is kept as it was if that fails). A line all of whose shots
 *     are gone is dropped.
 *   · The worker voices the changed lines only; the rest are stored takes.
 *
 * Used by `scripts/admin/trim-film-shops.ts`, on the Mac. Until phase1305
 * there was a second way in — `POST /api/mobile/agent/film-recut`, the
 * owner's "Re-cut video" in the app, which also applied his photo rulings —
 * and its line was written by Gemini's Flash-Lite on Vercel. The button left
 * the app with the review tools (phase1278; he reviews on /review), nothing
 * called the route, and a job with words runs on the Codex plan
 * (CLAUDE.md §11): the route and what only it used are gone.
 */

import { askWords } from '@/lib/ai/words';

interface Clip {
  photo_id?: string;
  poi_id?: string;
  poi_name?: string;
  label?: string;
  sort_order?: number;
  [k: string]: unknown;
}

interface Segment {
  text?: string;
  startClip?: number;
  endClip?: number;
  words?: number;
  [k: string]: unknown;
}

/**
 * The cut without some of its shots. PURE.
 *
 * `to[i]` is where clip `i` of the old cut sits in the new one, or -1.
 */
export function cutWithout(
  clips: readonly Clip[],
  removed: ReadonlySet<string>,
): { clips: Clip[]; to: number[] } {
  const out: Clip[] = [];
  const to = clips.map((c) => {
    if (c.photo_id && removed.has(c.photo_id)) return -1;
    out.push({ ...c, sort_order: out.length });
    return out.length - 1;
  });
  return { clips: out, to };
}

/**
 * The narration lines that have to change, and how. PURE.
 *
 * For each segment of the old narration: `drop` when every shot it was spoken
 * over is gone; `rewrite` with the place names it should stop mentioning when
 * a removed shot was the only one of its place under that line; otherwise it
 * stands. Indexes are into `segments`.
 */
export function narrationEdits(
  segments: readonly Segment[],
  clips: readonly Clip[],
  to: readonly number[],
): Array<{ at: number; drop: true } | { at: number; drop: false; without: string[] }> {
  const edits: ReturnType<typeof narrationEdits> = [];
  segments.forEach((s, at) => {
    if (typeof s.startClip !== 'number') return;
    const end = typeof s.endClip === 'number' ? s.endClip : s.startClip;
    const span = clips.map((c, i) => ({ c, i })).slice(s.startClip, end + 1);
    const gone = span.filter(({ i }) => to[i] === -1);
    if (gone.length === 0) return;
    const kept = span.filter(({ i }) => to[i] !== -1);
    if (kept.length === 0) {
      edits.push({ at, drop: true });
      return;
    }
    const still = new Set(kept.map(({ c }) => c.poi_id ?? c.poi_name));
    const without = [
      ...new Set(
        gone
          .filter(({ c }) => !still.has(c.poi_id ?? c.poi_name))
          .map(({ c }) => c.poi_name ?? c.label ?? '')
          .filter(Boolean),
      ),
    ];
    if (without.length > 0) edits.push({ at, drop: false, without });
  });
  return edits;
}

/**
 * The narration for the new cut. PURE.
 *
 * `rewritten` holds the new words of the lines `narrationEdits` asked to
 * rewrite (absent: the line keeps its words). Every surviving line is moved
 * onto the new clip indexes; a line whose first shot is gone starts on its
 * next surviving one.
 */
export function narrationFor(
  segments: readonly Segment[],
  to: readonly number[],
  edits: ReturnType<typeof narrationEdits>,
  rewritten: ReadonlyMap<number, string>,
): Segment[] {
  const dropped = new Set(edits.filter((e) => e.drop).map((e) => e.at));
  const out: Segment[] = [];
  segments.forEach((s, at) => {
    if (dropped.has(at)) return;
    if (typeof s.startClip !== 'number') {
      out.push({ ...s });
      return;
    }
    const end = typeof s.endClip === 'number' ? s.endClip : s.startClip;
    const kept = to.slice(s.startClip, end + 1).filter((i) => i !== -1);
    if (kept.length === 0) return;
    const text = rewritten.get(at) ?? s.text;
    out.push({
      ...s,
      text,
      words: typeof text === 'string' ? text.trim().split(/\s+/).length : s.words,
      startClip: kept[0],
      endClip: kept[kept.length - 1],
    });
  });
  return out;
}

/** What a line is asked to be said again with: itself, and the places no longer shown. */
export function withoutPrompt(text: string, places: readonly string[]): string {
  return `This is one line of narration from a short neighbourhood video:

"${text}"

The video no longer shows: ${places.map((p) => `"${p}"`).join(', ')}.

Rewrite the line so it does not mention ${places.length > 1 ? 'those places' : 'that place'}, changing as little as possible: keep every other place, the tone and the tense, and do not add anything new. It must not be longer than the original.

Answer with the rewritten line only, no quotes.`;
}

/** One line, said again without the places that are no longer shown. Null on any failure. */
export async function lineWithout(text: string, places: string[]): Promise<string | null> {
  const prompt = withoutPrompt(text, places);
  const res = await askWords(prompt, { label: 'line without a place' });
  if (!res.ok) return null;
  const line = res.text.trim().replace(/^["“]|["”]$/g, '');
  if (!line || line.length > text.length + 20) return null;
  // A rewrite that still names a removed place has not done its job.
  if (places.some((p) => line.toLowerCase().includes(p.toLowerCase()))) return null;
  return line;
}
