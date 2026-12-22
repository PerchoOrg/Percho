/**
 * An agent's Community Picks in its reader's language (phase1133; owner,
 * 2026-12-22: 「分享community picks的网页版可以切换语言 并且切换以后要把对应字幕
 * 加到视频里」). The server words a list in English, for the app reads the same
 * answer; the web page turns its lines here, on the server, where the whole
 * dictionary is (`@percho/shared/lang-tx`). The page's own buttons are in
 * `app/p/[code]/words.ts`.
 *
 * What a person wrote stays as they wrote it — the agent's own title, note and
 * reasons, the client's notes. The letter the app drafts is turned while it is
 * still the app's: with one line of the agent's own in it, all of it stays.
 * PURE; the subtitles are read by `placeSubtitles` in `./subtitles.ts`.
 */
import type { FilmLines } from '@/lib/lang/served';
import { type Lang, isLang, langOf } from '@percho/shared/lang';
import { tx, txKnown } from '@percho/shared/lang-tx';
import type { PickExplore } from './explore';
import type { PickPage, PickPagePlace } from './server';

type OpenPage = Extract<PickPage, { closed: false }>;

export type SaidPlace = PickPagePlace & {
  /** The card's figures apart from what each is: "Top-rated" · "schools". */
  figures: { value: string; label: string }[];
  /** Its film's subtitles in the page's language; empty where it has none. */
  subtitles: FilmLines;
};

export type SaidPage = Omit<OpenPage, 'places'> & { places: SaidPlace[] };

/** Which language was chosen on the page, kept for the next visit. */
export const LANG_COOKIE = 'percho-lang';

/** The link's own language, else the one chosen before, else the browser's. */
export function readerLang(from: {
  asked?: string | undefined;
  kept?: string | undefined;
  accepts?: string | null | undefined;
}): Lang {
  if (isLang(from.asked)) return from.asked;
  if (isLang(from.kept)) return from.kept;
  return langOf((from.accepts ?? '').split(',').map((t) => (t.split(';')[0] ?? '').trim()));
}

/** "Top-rated schools", "62 min to Atlanta": the figure, then what it is. */
function figureOf(fact: string): { value: string; label: string } {
  const m = /^(\S+(?: min)?)\s+(.*)$/.exec(fact);
  return { value: m?.[1] ?? fact, label: m?.[2] ?? '' };
}

/** The drafted letter, line by line; as it came once a line of it is the agent's own. */
export function sayNote(note: string, lang: Lang): string {
  if (lang === 'en') return note;
  const lines = note.split('\n');
  const signature = lines.findLastIndex((l) => l.trim() !== '');
  const ours = lines.every(
    (l, i) => l.trim() === '' || (i === signature && /^\s*[—–-]/.test(l)) || txKnown(l, lang),
  );
  return ours ? lines.map((l) => tx(l, lang)).join('\n') : note;
}

export function sayPage(
  page: OpenPage,
  lang: Lang,
  subtitles: ReadonlyMap<string, FilmLines>,
): SaidPage {
  const say = (line: string) => tx(line, lang);
  const cell = (c: { en: string }) => ({ ...c, en: say(c.en) });
  return {
    ...page,
    title: say(page.title),
    note: page.note === null ? null : sayNote(page.note, lang),
    criteria: page.criteria.map(say),
    blocks: page.blocks.map((b) => ({
      ...b,
      title: cell(b.title),
      columns: b.columns.map(cell),
      rows: b.rows.map((r) => ({ ...r, label: cell(r.label), values: r.values.map(cell) })),
      ...(b.source ? { source: cell(b.source) } : {}),
    })),
    places: page.places.map((p) => ({
      ...p,
      basis: p.basis.map(say),
      figures: p.facts.map(figureOf).map((f) => ({ value: say(f.value), label: say(f.label) })),
      subtitles: subtitles.get(p.id) ?? [],
      homesInBudget: p.homesInBudget.map((h) => ({ ...h, tags: h.tags.map(say) })),
    })),
  };
}

export function sayExplore(explore: PickExplore, lang: Lang): PickExplore {
  const say = (line: string) => tx(line, lang);
  return {
    ...explore,
    highlights: explore.highlights.map((h) => ({
      kind: say(h.kind),
      places: h.places.map((p) => ({
        ...p,
        distance: p.distance === null ? null : say(p.distance),
      })),
    })),
    tools: explore.tools.map((g) => ({
      group: say(g.group),
      links: g.links.map((l) => ({ ...l, label: say(l.label) })),
    })),
  };
}
