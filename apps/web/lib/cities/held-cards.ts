/**
 * One card a line (phase1424). An area film printed every figure it said on
 * the photograph that was up as it was said — three prices, three photographs,
 * three cards — and the owner, of the film: 「我说的是数字卡片 每个照片都蹦出来
 * 一个」 (2026-12-28). Of three ways to thin them he chose this one, its rows
 * arriving one at a time (「逐行出」): a line's figures are ONE card that lists
 * them, a row as each is said, and stays while the line's pictures change.
 *
 * The script is not changed by it: a line's shots carry a `stat` each, in the
 * order they are said, and a send-back spreads them as before (`cardsOver`).
 * This reads the film's SHOTS, where the worker draws from: a `list` is the
 * same card on each of the line's clips from its first figure on, with how
 * many rows were up before the clip (`up`) and are up by its end (`to`).
 */
import type { CityFilmCallout } from '@/lib/zod/city-profile';

/** A line's figures as one card, as it stands over one of the line's clips. */
export interface ListCard {
  type: 'list';
  /** What every row measures, where they measure one thing ("Typical home"). */
  heading?: string;
  rows: Array<{ big: string; label: string }>;
  source?: string;
  /** Rows up when the clip begins: 0 on the clip the card arrives on. */
  up: number;
  /** Rows up when it ends. */
  to: number;
}
export type DrawnCard = CityFilmCallout | ListCard;

type Stat = Extract<CityFilmCallout, { type: 'stat' }>;
const SEP = ' · ';
const same = (words: readonly string[]) =>
  words.every((w) => w.toLowerCase() === words[0]?.toLowerCase());
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * What the rows have in common is said once, over them: "Tacoma · typical
 * home" and "Federal Way · typical home" are "Typical home" over "Tacoma" and
 * "Federal Way". Labels that share neither end stay whole. PURE.
 */
export function listOf(stats: readonly Stat[]): Omit<ListCard, 'up' | 'to'> {
  const parts = stats.map((s) => s.label.split(SEP));
  const two = parts.every((p) => p.length >= 2);
  const last = two && same(parts.map((p) => p.at(-1) ?? ''));
  const first = two && !last && same(parts.map((p) => p[0] ?? ''));
  const heading = last ? parts[0]?.at(-1) : first ? parts[0]?.[0] : undefined;
  // A publisher is named once, as the first of its figures names it.
  const sources = stats
    .flatMap((s) => (s.source ? [s.source] : []))
    .filter((s, i, all) => all.findIndex((o) => o.split(',')[0] === s.split(',')[0]) === i);
  return {
    type: 'list',
    ...(heading ? { heading: capital(heading) } : {}),
    rows: stats.map((s, i) => {
      const p = parts[i] ?? [s.label];
      const label = last ? p.slice(0, -1) : first ? p.slice(1) : p;
      return { big: s.big, label: label.join(SEP) };
    }),
    ...(sources.length ? { source: sources.join(SEP) } : {}),
  };
}

/**
 * The film's shots with one card a line. A card is a figure: one with no digit
 * in it (the name of a part of the area) is not drawn. A line's one figure is
 * the card it was; two or more are a list from the first one's clip to the
 * line's last. A line with a counter is left as it is. PURE.
 */
export function oneCardALine<S extends { callout?: DrawnCard }>(
  shots: readonly S[],
  lines: ReadonlyArray<{ startClip: number; endClip: number }>,
): S[] {
  const out = shots.map((s) => {
    const card = s.callout;
    if (card?.type !== 'stat' || /\d/.test(card.big)) return s;
    const { callout: _name, ...bare } = s;
    return bare as S;
  });
  for (const { startClip, endClip } of lines) {
    const mine = out.slice(startClip, endClip + 1);
    if (mine.some((s) => s.callout && s.callout.type !== 'stat')) continue;
    const at = mine.flatMap((s, i) => (s.callout?.type === 'stat' ? [i] : []));
    if (at.length < 2) continue;
    const list = listOf(at.map((i) => mine[i]?.callout as Stat));
    for (let i = at[0] ?? 0; i < mine.length; i += 1) {
      const shot = out[startClip + i];
      if (!shot) continue;
      out[startClip + i] = {
        ...shot,
        callout: {
          ...list,
          up: at.filter((a) => a < i).length,
          to: at.filter((a) => a <= i).length,
        },
      };
    }
  }
  return out;
}
