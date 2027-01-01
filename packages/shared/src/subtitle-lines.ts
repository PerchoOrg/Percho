/**
 * A film's subtitles laid out for a line as wide as the film (phase1135;
 * owner, 2026-12-22: 「字幕要占满一行 分享的链接里没有右侧的button啥的」).
 *
 * The render worker cuts a line to the feed card, which gives its right side to
 * two buttons (`scripts/render-worker/captions.py`). A client's page of picks
 * has no buttons, so there the same words are laid again: a sentence's lines are
 * joined and filled to the full width, its remainder last. A sentence is never
 * run into the next. PURE.
 */

/** [from, to, text], in fractions of the film. */
export type SpokenLine = [from: number, to: number, text: string];

/** A zero-width space: where a line of Chinese, which has none, may be broken. */
export const BREAK = '​';

/**
 * About how wide a line is, in ems: a Chinese character or a Hangul block is
 * one, a Latin letter about half. For where the type itself cannot be measured.
 */
export function lineEm(text: string): number {
  let em = 0;
  for (const ch of text) {
    if (ch === BREAK) continue;
    if (/[　-ヿ㐀-鿿＀-￯]/.test(ch)) em += 1;
    else if (/[가-힯]/.test(ch)) em += 0.92;
    else if (/[MWmw%]/.test(ch)) em += 0.95;
    else if (/[A-Z0-9$&]/.test(ch)) em += 0.66;
    else if (/[ .,'’:;!¡ijltfr|-]/.test(ch)) em += 0.33;
    else em += 0.56;
  }
  return em;
}

interface Piece {
  text: string;
  /** What stands between it and the piece before, when both are on one line. */
  glue: string;
  from: number;
  /** What ending a line before this piece costs. */
  cost: number;
}

/**
 * Costs in the worker's units: how far a line falls short of full, squared. A
 * full line comes first (owner, 2026-12-29, on "You can walk to Publix from |
 * Mirror Lake Villa Rica": 「第一句还是很多这种一半的」): a name is broken sooner
 * than a line is left a fifth empty. These only choose between lines about as full.
 */
const NAME = 0.04;
const SMALL_WORD = 0.02;
const FIGURE_FIRST = 0.03;
/** A last line of next to nothing; less as it nears three tenths of the width. */
const LONE_REMAINDER = 0.08;
/** Where the script has a comma, the cutter's own `_PAUSE_SAVING`. */
const PAUSE = -0.01;

/** Ends in a digit: "2.0," is done with, "1.9" waits for its "miles". */
const FIGURE = /^[$≈~]?\d(?:[\d.,]*\d)?[KMB]?$/;
const CAPITAL = /^[A-Z][\w'’.-]*$/;
const SMALL = /^[a-záéíóúñ]{1,3}$/;

function pieces(lines: readonly SpokenLine[]): Piece[] {
  const out: Piece[] = [];
  for (const [from, to, text] of lines) {
    const words = text.split(/(\s+|​)/);
    const length = text.length || 1;
    let at = 0;
    let glue = out.length > 0 ? ' ' : '';
    let first = true;
    for (const w of words) {
      const start = from + ((to - from) * at) / length;
      at += w.length;
      if (w === '') continue;
      if (w === BREAK || /^\s+$/.test(w)) {
        glue = w === BREAK ? '' : ' ';
        continue;
      }
      const before = out[out.length - 1];
      const last = before?.text.split(' ').pop() ?? '';
      // A figure and what it counts are one: "2.3 miles". One with a name after
      // it belongs to what came before: "North Gwinnett Middle 2.0".
      if (before && FIGURE.test(last) && !CAPITAL.test(w)) {
        before.text += `${glue}${w}`;
      } else {
        out.push({
          text: w,
          glue,
          from: start,
          cost:
            (last.endsWith(',') ? PAUSE : 0) +
            (CAPITAL.test(last) && CAPITAL.test(w) && !first ? NAME : 0) +
            (/^\d/.test(w) ? FIGURE_FIRST : 0) +
            (SMALL.test(last) ? SMALL_WORD : 0),
        });
      }
      first = false;
    }
  }
  return out;
}

/**
 * One sentence's lines, each filled as far as `max` of `width` goes.
 *
 * `spoken` is for the language of the voice: a line comes when its first word is
 * said. In any other there is no such moment, and the sentence's time is shared
 * out by how long each line is to read.
 *
 * `lastMax` is how far a sentence's last line may run, where the reader draws
 * it a little smaller sooner than leave a word over for a line of its own.
 */
export function fillLines(
  sentence: readonly SpokenLine[],
  width: (text: string) => number,
  max: number,
  spoken: boolean,
  lastMax = max,
): SpokenLine[] {
  const all = pieces(sentence);
  const end = sentence[sentence.length - 1]?.[1] ?? 0;
  if (all.length === 0) return [];
  const textOf = (i: number, j: number) =>
    all
      .slice(i, j)
      .map((p, k) => (k === 0 ? p.text : p.glue + p.text))
      .join('')
      // The change of line is the pause.
      .replace(/,$/, '');
  // best[i]: the least cost of laying the pieces from i on, and where the first line of that ends.
  const best: { cost: number; next: number }[] = Array(all.length + 1);
  best[all.length] = { cost: 0, next: all.length };
  for (let i = all.length - 1; i >= 0; i--) {
    let chosen = { cost: Number.POSITIVE_INFINITY, next: i + 1 };
    for (let j = i + 1; j <= all.length; j++) {
      const share = width(textOf(i, j)) / max;
      // Past the width; a piece too wide by itself still has a line.
      if (share > lastMax / max && j > i + 1) break;
      if (share > 1 && j > i + 1 && j < all.length) continue;
      const short = Math.max(0, 1 - share);
      const line =
        j === all.length
          ? i > 0 && share < 0.3
            ? LONE_REMAINDER * (1 - share / 0.3)
            : 0
          : short * short + (all[j]?.cost ?? 0);
      const cost = line + (best[j]?.cost ?? 0);
      if (cost < chosen.cost) chosen = { cost, next: j };
    }
    best[i] = chosen;
  }
  const out: SpokenLine[] = [];
  for (let i = 0; i < all.length; ) {
    const next = best[i]?.next ?? all.length;
    out.push([all[i]?.from ?? 0, all[next]?.from ?? end, textOf(i, next)]);
    i = next;
  }
  if (spoken) return out;
  const start = sentence[0]?.[0] ?? 0;
  const widths = out.map(([, , text]) => width(text));
  const total = widths.reduce((a, b) => a + b, 0) || 1;
  let read = 0;
  return out.map(([, , text], i) => {
    const from = start + ((end - start) * read) / total;
    read += widths[i] ?? 0;
    return [from, start + ((end - start) * read) / total, text];
  });
}
