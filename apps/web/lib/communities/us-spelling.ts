/**
 * A fact in American spelling (phase1616; owner 2026-12-31, 「好」): the research
 * writes "neighbourhood", "town centre", "practise golf", which an American
 * buyer reads as mistakes. Every fact passes here on its way to a page, a
 * city's and a metro area's too (`own-lines.ts`), so what is found next year
 * is spelled right as well. Spelling only: no word is changed for another.
 *
 * A name keeps its own: "Fox Theatre", "Ameris Bank Amphitheatre", "Newnan
 * Centre", "Victoria Harbour Marina". A capital is taken for a name's unless
 * it opens a sentence and the next word has none ("Practise golf at home").
 */
const WORDS: readonly (readonly [RegExp, string])[] = [
  [/neighbour/, 'neighbor'],
  [/\bcentred\b/, 'centered'],
  [/\bcentre/, 'center'],
  [/theatre/, 'theater'],
  [/\bpractis(?=e|ing)/, 'practic'],
  [/organis(?=e|ing|ation)/, 'organiz'],
  [/\bprogramme(?=s?\b)/, 'program'],
  [/\bcancell(?=ed|ing)/, 'cancel'],
  [/\btravell(?=ed|ing|er)/, 'travel'],
  [/\bstoreys\b/, 'stories'],
  [/\bstorey\b/, 'story'],
  [/\blicence/, 'license'],
  [/\bfibre/, 'fiber'],
  [/\bcheque/, 'check'],
  [/colour/, 'color'],
  [/favour/, 'favor'],
  [/\bhonour/, 'honor'],
  [/\bmetre/, 'meter'],
  [/\bgrey\b/, 'gray'],
];

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** The same word opening a sentence, with a word in small letters after it. */
const opening = (re: RegExp) =>
  new RegExp(
    `(^|[.!?]\\s+)${re.source.replace(/^(\\b)?([a-z])/, (_, b, c: string) => `${b ?? ''}${c.toUpperCase()}`)}(?=[a-z]* [a-z0-9])`,
    'g',
  );

const RULES = WORDS.flatMap(([re, to]) => [
  // Small letters up to there: "Amphitheatre" is a name's.
  { re: new RegExp(`(?<=\\b[a-z]*)${re.source}`, 'g'), to },
  { re: opening(re), to: `$1${upper(to)}` },
]);

export const usSpelling = (text: string): string =>
  RULES.reduce((s, r) => s.replace(r.re, r.to), text);
