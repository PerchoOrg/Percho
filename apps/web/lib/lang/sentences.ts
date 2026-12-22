/**
 * Which of a film's subtitle lines belong to one spoken sentence (phase1135).
 * PURE.
 *
 * The lines carry no full stops, and `subtitle-lines.ts` must not run one
 * sentence into the next. The worker starts a new line wherever a sentence of
 * the script starts (`captions.py`), so the sentences are found by walking the
 * script beside the lines.
 */
import type { Lang } from '@percho/shared/lang';
import { BREAK, type SpokenLine } from '@percho/shared/subtitle-lines';
import type { FilmSubtitle } from '@percho/shared/subtitles';
import type { FilmLine } from './film';

/** `captions.py`'s `_SENTENCE_END`. */
const SENTENCE_END =
  /(?<=[.!?])(?<![A-Z]\.[A-Z]\.)(?<!\b[A-Z][a-z]\.)(?<!\b[A-Z]\.)\s+|(?<=[;:])\s+/;

const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** The lines a sentence starts at, first to last; every line when the script is not there. */
export function sentenceStarts(lines: readonly string[], script: readonly string[]): number[] {
  const sentences = script
    .flatMap((s) => s.split(SENTENCE_END))
    .map(letters)
    .filter(Boolean);
  if (sentences.length === 0) return lines.map((_, i) => i);
  const said = lines.map(letters);
  const starts = [0];
  for (const [k, sentence] of sentences.entries()) {
    if (k === 0) continue;
    const last = starts[starts.length - 1] ?? 0;
    let at = said.findIndex(
      (line, i) =>
        i > last &&
        line.length > 0 &&
        (sentence.startsWith(line) || line.slice(0, 10) === sentence.slice(0, 10)),
    );
    // "Twenty-two minutes" is shown as "22 minutes": then by how the one before ends.
    const before = sentences[k - 1] ?? '';
    const end = said.findIndex(
      (line, i) =>
        i >= last &&
        line.length > 3 &&
        (before.endsWith(line) || before.slice(-8) === line.slice(-8)),
    );
    if (at < 0 && end >= 0 && end + 1 < said.length) at = end + 1;
    if (at > last) starts.push(at);
  }
  return starts;
}

const segmenter = new Intl.Segmenter('zh', { granularity: 'word' });
/** A word of one character that ends what came before it: 的, 了, 里. */
const ENDS = /^[的了着过里上下中内外们间旁边、，。]$/;

/** Chinese with a break allowed between its words; names and figures stay whole. */
export function breakable(text: string): string {
  return text
    .split(/(\s+)/)
    .map((part) => {
      if (!/[㐀-鿿]/.test(part)) return part;
      const words: string[] = [];
      let open = false;
      for (const { segment } of segmenter.segment(part)) {
        const ends = ENDS.test(segment);
        // Any other single character starts what comes next: 多|层 is 多层.
        if (words.length > 0 && (ends || open)) words[words.length - 1] += segment;
        else words.push(segment);
        open = !ends && /^[㐀-鿿]$/.test(segment);
      }
      const last = words.pop() ?? '';
      if (last.length === 1 && words.length > 0) words[words.length - 1] += last;
      else words.push(last);
      return words.join(BREAK);
    })
    .join('');
}

/** A film's lines in one language, a list for each sentence, on the film's clock. */
export function sentencesOf(
  subtitles: readonly FilmSubtitle[],
  lines: readonly FilmLine[],
  starts: readonly number[],
  lang: Lang,
): SpokenLine[][] {
  const out: SpokenLine[][] = [];
  let sentence = -1;
  for (const [first, last, text] of lines) {
    const from = subtitles[first]?.from;
    const to = subtitles[last]?.to;
    if (from === undefined || to === undefined) continue;
    const of = starts.filter((s) => s <= first).length;
    if (of !== sentence) out.push([]);
    sentence = of;
    out[out.length - 1]?.push([from, to, lang === 'zh' ? breakable(text) : text]);
  }
  return out;
}
