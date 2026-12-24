/**
 * A film's subtitles in another language (phase1123). PURE.
 *
 * The voice stays English, so a translated line has no time of its own: it
 * stands for a run of the English lines, first to last, and is shown while
 * they are spoken. A film cut again with the same words keeps its translation
 * and takes the new cut's times.
 */
import { createHash } from 'node:crypto';
import { lineEm } from '@percho/shared/subtitle-lines';
import type { FilmSubtitle } from '@percho/shared/subtitles';
import { z } from 'zod';

/** [first English line, last English line, the text]. */
export type FilmLine = readonly [first: number, last: number, text: string];

export const filmLinesSchema = z.array(
  z.tuple([z.number().int().min(0), z.number().int().min(0), z.string().trim().min(1)]),
);

export const sha = (text: string) => createHash('sha256').update(text).digest('hex');

/** What a film's translation is found by: its English lines, and nothing about the cut. */
export const filmSource = (subtitles: readonly FilmSubtitle[]) =>
  subtitles.map((s) => s.text).join('\n');

/**
 * The widest line the card has room for, in ems of 15 pt type — the figure the
 * render worker cuts English to (`captions.py`, `MAX_EM`). The phone shrinks a
 * line to 0.8 before it cuts it off, so one past this is small, not lost.
 */
export const MAX_EM = 246 / 15;
export const MAX_SHRUNK_EM = MAX_EM / 0.8;

/**
 * A Latin word in a Chinese or Korean line that the English does not have, or
 * null. Names are kept as they are, so every such word is the English's own; one
 * that is not is a slip ("공립대학입니status", twice in 1,172 films).
 */
export function strangeWord(source: string, text: string): string | null {
  // An English word of the sentence and not of a name, left standing alone:
  // "距 here不到2英里" (phase1220).
  const left =
    /(?:^|[^\p{ASCII}])\s*(the|and|with|from|for|here|there|you|your|this|that|its|are|was)\s*(?=$|[^\p{ASCII}])/u;
  const stray = left.exec(text)?.[1];
  if (stray) return stray;
  // "HOA" is how a buyer says "association" in any of the four (phase1220).
  // One of the English's many is its own word too: "Roswell and Abernathy roads"
  // is "Roswell Road".
  const known = new Set([
    'hoa',
    ...(source.toLowerCase().match(/[a-z]+/g) ?? []).flatMap((w) => [w, w.replace(/s$/, '')]),
  ]);
  return (
    text
      .toLowerCase()
      .match(/[a-z]{3,}/g)
      ?.find((w) => !known.has(w)) ?? null
  );
}

/** A space between Chinese and a name in Latin letters, always: "在 Burdett Park". */
export function spaced(text: string): string {
  return text
    .replace(/(\p{Script=Han})([A-Za-z])/gu, '$1 $2')
    .replace(/([A-Za-z])(\p{Script=Han})/gu, '$1 $2');
}

/** The lines the phone would cut off. */
export function tooWide<T extends FilmLine>(lines: readonly T[]): T[] {
  return lines.filter(([, , text]) => lineEm(text) > MAX_SHRUNK_EM);
}

/** Why these lines cannot be this film's, or null when they can. */
export function filmLinesProblem(count: number, lines: readonly FilmLine[]): string | null {
  let next = 0;
  for (const [first, last, text] of lines) {
    if (first !== next) return `line "${text}" starts at ${first}, not ${next}`;
    if (last < first) return `line "${text}" ends before it starts`;
    if (lineEm(text) > MAX_SHRUNK_EM) return `line "${text}" is too wide`;
    next = last + 1;
  }
  return next === count ? null : `lines end at ${next - 1} of ${count - 1}`;
}

/** The lines on the film's clock: each from its first English line to its last. */
export function putOnFilm(
  subtitles: readonly FilmSubtitle[],
  lines: readonly FilmLine[],
): [from: number, to: number, text: string][] | null {
  if (filmLinesProblem(subtitles.length, lines) !== null) return null;
  return lines.flatMap(([first, last, text]) => {
    const from = subtitles[first]?.from;
    const to = subtitles[last]?.to;
    return from === undefined || to === undefined
      ? []
      : [[from, to, text] as [number, number, string]];
  });
}
