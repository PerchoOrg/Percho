/**
 * An English line in the buyer's language (phase1123). PURE.
 *
 * A line is looked up as it is drawn. The dictionary (`lang-words/`) is keyed by the
 * English itself; a line with something in it that changes is written as a
 * pattern:
 *
 *   {n}  a figure: "7", "$725K", "1,030", "3.5", "1996"
 *   {y}  a year, told from a day: "Dec 2026" is not "Dec 20"
 *   {s}  a place's or a school's name, kept as it is: words that start with a
 *        capital, so a sentence that ends in "Elementary School" is not one
 *   {x}  anything else kept as it is
 *   {t}  words that are looked up in their turn, kept if they are not known
 *   {w}  words that must be known, or the pattern is not this line's
 *
 * with a digit when there is more than one ("{x1}, {x2}"). The server can add
 * lines the app was not built with (`served`): a city's history, an event. They
 * come with the page that draws them (`lang-served.ts`).
 *
 * What is not found is returned as it came: a place's name, a street, a line
 * added since — English, never a gap.
 */
import type { Lang } from './lang';
import { WORDS } from './lang-words';

/** Chinese, Korean, Spanish, Vietnamese — a missing one does not compile. */
export type Said = readonly [zh: string, ko: string, es: string, vi: string];

const COLUMN: Record<Exclude<Lang, 'en'>, 0 | 1 | 2 | 3> = { zh: 0, ko: 1, es: 2, vi: 3 };

const HOLE = /\{([nysxtw]\d?)\}/g;
/** What a hole takes. None reaches over " · " or " — ": those join two lines. */
const TAKES: Record<string, string> = {
  n: '[≈~<+−–-]?\\s?\\$?\\d[\\d,.]*[KMB]?',
  y: '(?:19|20)\\d\\d',
  s: "[A-Z0-9][\\w.'&-]*(?: (?:[A-Z0-9][\\w.'&-]*|&|-|at|of|the|on|in|de))*?",
  x: '(?![·—])(?:(?! [·—] ).)+?',
};

interface Pattern {
  regex: RegExp;
  holes: string[];
  said: Said;
  /** Letters outside the holes: the pattern that says most is tried first. */
  weight: number;
}

/**
 * Curly quotes and runs of white space are how a line was typed, not what it
 * says. A line is looked up by this, so what the server sends is keyed by it.
 */
export const plain = (s: string) =>
  s
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/‑/g, '-')
    .replace(/\s+/g, ' ');

function compile(key: string, said: Said): Pattern {
  const holes: string[] = [];
  const escaped = key.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  const source = escaped.replace(HOLE, (_, hole: string) => {
    holes.push(hole);
    return `(${TAKES[hole[0] ?? 'x'] ?? TAKES.x})`;
  });
  return {
    regex: new RegExp(`^${source}$`),
    holes,
    said,
    weight: key.replace(HOLE, (_, hole: string) => (hole.startsWith('y') ? '~' : '')).length,
  };
}

const exact = new Map<string, Said>();
const patterns: Pattern[] = [];
for (const [key, said] of Object.entries(WORDS)) {
  const k = plain(key);
  if (/\{[nysxtw]\d?\}/.test(k)) patterns.push(compile(k, said));
  else exact.set(k, said);
}
patterns.sort((a, b) => b.weight - a.weight);

/** Lines the server sends for one language: English → that language. */
export type Served = Readonly<Record<string, string>>;

/** What a line may carry at its ends that is not part of what it says. */
const EDGES = /^((?:[＋+↺●•·↓]\s?)?)(.*?)((?:\s?[›▾↗✓:*]|…)?)$/s;

function known(line: string, lang: Exclude<Lang, 'en'>, served: Served | null): string | null {
  const word = exact.get(line)?.[COLUMN[lang]] ?? served?.[line];
  if (word !== undefined) return word;
  for (const p of patterns) {
    const m = p.regex.exec(line);
    if (!m) continue;
    const held: Record<string, string> = {};
    let fits = true;
    for (const [i, hole] of p.holes.entries()) {
      const raw = m[i + 1] ?? '';
      if (/^[nysx]/.test(hole)) held[hole] = raw;
      else {
        const said = translate(raw, lang, served);
        if (said === null && hole.startsWith('w')) {
          fits = false;
          break;
        }
        held[hole] = said ?? raw;
      }
    }
    if (fits) return p.said[COLUMN[lang]].replace(HOLE, (_, hole: string) => held[hole] ?? '');
  }
  return null;
}

/** The line in `lang`, or null when nothing in it is known. */
function translate(line: string, lang: Exclude<Lang, 'en'>, served: Served | null): string | null {
  const [, before = '', core = '', after = ''] = EDGES.exec(line) ?? [];
  // "Explore this city ›" is a button's own line, before "Explore {x}" takes it with its mark.
  const button = before || after ? exact.get(core)?.[COLUMN[lang]] : undefined;
  if (button !== undefined && !exact.has(line)) return `${before}${button}${after}`;
  const whole = known(line, lang, served);
  if (whole !== null) return whole;
  if ((before || after) && core) {
    const said = known(core, lang, served);
    if (said !== null) return `${before}${said}${after}`;
  }
  // "to the hospital · flood zone X": two things said on one line.
  for (const mark of [' · ', ' — ']) {
    if (!line.includes(mark)) continue;
    const parts = line.split(mark);
    const said = parts.map((p) => translate(p, lang, served));
    if (said.some((s) => s !== null)) return parts.map((p, i) => said[i] ?? p).join(mark);
  }
  // "Schools, Cost": a list, only when every part of it is known.
  if (line.includes(', ')) {
    const said = line.split(', ').map((p) => known(p, lang, served));
    if (said.every((s) => s !== null)) return said.join(lang === 'zh' ? '、' : ', ');
  }
  return null;
}

const memo = new Map<string, string>();
let memoOf: Served | null = null;

/** To be called when lines were added to a `served` already looked in: one kept as English may now be known. */
export function forgetLines(): void {
  memo.clear();
}

export function tx(text: string, lang: Lang, served: Served | null = null): string {
  if (lang === 'en' || !/[A-Za-z]/.test(text)) return text;
  if (served !== memoOf) {
    memo.clear();
    memoOf = served;
  }
  const id = `${lang}\n${text}`;
  const kept = memo.get(id);
  if (kept !== undefined) return kept;
  const [, lead = '', core = '', tail = ''] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text) ?? [];
  const said = translate(plain(core), lang, served);
  const out = said === null ? text : `${lead}${said}${tail}`;
  memo.set(id, out);
  return out;
}

/** Whether anything in the line is known — what the coverage check asks. */
export function txKnown(text: string, lang: Exclude<Lang, 'en'>, served: Served | null = null) {
  return translate(plain(text.trim()), lang, served) !== null;
}

/**
 * A letter the app drafted (`letterNote`), line by line, its signature as it is.
 * With one line in it that is not the app's — the agent's own words — all of it
 * stays as it came.
 */
export function txLetter(note: string, lang: Lang): string {
  if (lang === 'en') return note;
  const lines = note.split('\n');
  const written = lines.map((l, i) => (l.trim() === '' ? -1 : i)).filter((i) => i >= 0);
  const signature = written[written.length - 1];
  const ours = lines.every(
    (l, i) => l.trim() === '' || (i === signature && /^\s*[—–-]/.test(l)) || txKnown(l, lang),
  );
  return ours ? lines.map((l) => tx(l, lang)).join('\n') : note;
}
