/**
 * A film's first line, written again so that it says where its community sits
 * (phase1367). PURE: `tour-steps/opening-where.ts` asks and keeps.
 *
 * Owner 2026-12-27. Films name nothing past seven miles, and somebody moving
 * from another state knows a place by its address alone: 「对于一个外州的人 是不是
 * 错过了一些重要的城市范围的介绍」. A film made or told again since is given it
 * among its facts (`where-it-sits.ts`). The 592 on phones that day were made
 * before that, and they are the ones that sell most: 「线上的很重要 … 如果唯一的区别是
 * 那一句话就单独跑那一句话？」, then 「做」.
 *
 * So one SENTENCE of a film is written again and nothing else is: the rest of
 * its line and every other line word for word (put back by code, not asked
 * for), every photograph and its order. Given a whole opening line to write
 * again, the writer ran three sentences of Windward's into one and turned
 * "October" into "Oct." in Ansley Park's. And what the sentence may say comes
 * off the map, not from a model's memory — the county, the city whose limits
 * hold it, the nearest cities, which way they lie and how far in a straight
 * line. Research had put Halcyon seven miles from Park Meadows; it is 3.3.
 */
import { countWords } from './vo-pass';

/** Where a community lies, by coordinates alone. */
export interface PlacedByCode {
  /** "Cobb". */
  county: string | null;
  /** The city in its address. */
  addressCity: string | null;
  /** Inside that city's limits; null when they are not held. */
  insideAddressCity: boolean | null;
  /** Another city whose limits hold it. */
  insideOther: string | null;
  /** City centres near it, the nearest first: which way, and how many miles in a straight line. */
  near: readonly { name: string; side: string; miles: number }[];
}

export interface OpeningWhereAsk {
  name: string;
  /** The film's first line as it is said now. */
  line: string;
  placed: PlacedByCode;
  /** Words the sentence may gain, when the film has room for fewer than `OPENING_ADDED_MAX`. */
  room?: number;
}

/** Words the sentence may gain: a clause, not a second line. */
export const OPENING_ADDED_MAX = 16;
/** Fewer than this and nothing can be said: "in Pickens County, near Nelson". */
export const OPENING_ADDED_MIN = 5;

const SENTENCE_END = /(?<=[.!?])\s+(?=[A-Z“"])/;

/**
 * The sentence of a first line that is written again — the first that names
 * the community, else the first — and what stands before and after it, which
 * is put back as it was. "Day one. Kirkwood's streetcar days left Victorians
 * and bungalows." says where in its second. PURE.
 */
export function sentenceToSay(
  line: string,
  name: string,
): { before: string; sentence: string; after: string } {
  const all = line.trim().split(SENTENCE_END);
  const called = name
    .replace(/^the\s+/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
  const at = Math.max(
    0,
    all.findIndex((s) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '')
        .includes(called),
    ),
  );
  return {
    before: all.slice(0, at).join(' '),
    sentence: all[at] ?? '',
    after: all.slice(at + 1).join(' '),
  };
}

/** How a place off the map may be said, and what may not be added to it. */
export const PLACED_RULE = `Only what is listed here: no other place, no district, nothing from memory. A city is named as a city ("near Sandy Springs", "south of Lawrenceville"), never as a downtown or a square. A direction or "near" is enough; a figure only where it helps, as "about N miles". Never minutes. No "just", no "only", no superlative, nothing on who lives here.`;

/** Where it lies, as a writer is given it: a line a thing. */
export const placedLines = (p: PlacedByCode): string =>
  [
    p.addressCity
      ? `Its address says ${p.addressCity}.${
          p.insideAddressCity === true
            ? ` It lies inside ${p.addressCity}'s city limits.`
            : p.insideAddressCity === false
              ? ` It lies OUTSIDE ${p.addressCity}'s city limits${p.insideOther ? `, inside ${p.insideOther}'s` : ''}.`
              : ''
        }`
      : '',
    p.county ? `It is in ${p.county} County.` : '',
    ...p.near.map((n) => `${n.name} lies to the ${n.side}, about ${n.miles} miles away.`),
  ]
    .filter(Boolean)
    .map((l) => `- ${l}`)
    .join('\n');

export function openingWherePrompt(
  ask: OpeningWhereAsk,
  /** The last try and what was wrong with it. */
  last?: { text: string; problems: readonly string[] },
): string {
  const { sentence } = sentenceToSay(ask.line, ask.name);
  return `A short film about ${ask.name}, a residential community, opens with this line:

"${ask.line}"

Whoever watches may be moving from another state: they know the address and nothing else of the area. Write ONE sentence of that line again, this one, so that it also says, once and in passing, where the place sits:

"${sentence}"

Everything the sentence says now stays, in its plain spoken English. It gains ${ask.room ?? OPENING_ADDED_MAX} words at most; it may become two sentences. The rest of the line is not yours to touch and is put back as it is.

WHERE IT SITS, off the map. Say the county, and the one or two cities below that tell a stranger most: the nearest, and the one in its address when that is another.
${placedLines(ask.placed)}

${PLACED_RULE}

OUTPUT — JSON only: {"text": "that one sentence as it is now said"}${
    last
      ? `

YOUR LAST TRY, and what is wrong with it. Mend only this:
${last.problems.map((p) => `- ${p}`).join('\n')}

${last.text}`
      : ''
  }`;
}

const COMPASS = [
  'north',
  'northeast',
  'east',
  'southeast',
  'south',
  'southwest',
  'west',
  'northwest',
] as const;

/**
 * "West of Acworth", said of a place Acworth lies to the west of: the cities
 * a sentence puts on the wrong side. The map says which way a city lies FROM
 * the community; the sentence says where the community is FROM the city, so
 * the two are opposite, give or take an eighth of the compass. PURE.
 */
export function wrongWay(said: string, near: PlacedByCode['near']): string[] {
  const out: string[] = [];
  for (const city of near) {
    const name = city.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const told = new RegExp(
      `\\b(north|south)?-?(east|west)?(?:ern)?\\s+(?:side\\s+|edge\\s+|part\\s+)?of\\s+(?:the\\s+city\\s+of\\s+)?${name}\\b`,
      'i',
    ).exec(said);
    const way = `${told?.[1] ?? ''}${told?.[2] ?? ''}`.toLowerCase();
    const at = COMPASS.indexOf(way as (typeof COMPASS)[number]);
    const lies = COMPASS.indexOf(city.side as (typeof COMPASS)[number]);
    if (!told || at < 0 || lies < 0) continue;
    const off = Math.abs(((at - ((lies + 4) % 8) + 12) % 8) - 4);
    if (off > 1)
      out.push(`${city.name} lies to the ${city.side}, so this place is not ${way} of it`);
  }
  return out;
}

const words = (s: string) => s.toLowerCase().match(/[a-z][a-z'’]*/g) ?? [];
/** A name as its words, small ones apart: "Sandy Springs" is `sandy`, `springs`. */
const nameWords = (names: readonly (string | null)[]) =>
  new Set(names.flatMap((n) => words(n ?? '')).filter((w) => w.length > 2));

/**
 * The first line with its one sentence said anew, and what is wrong with that
 * sentence: longer than a clause, a word of the old one gone, the county
 * unsaid, a place named that the map did not give. Null when the answer is no
 * sentence at all. PURE.
 */
export function readOpeningWhere(
  text: string,
  ask: OpeningWhereAsk,
): { text: string; problems: string[] } | null {
  const from = text.indexOf('{');
  const to = text.lastIndexOf('}');
  let answer: unknown;
  try {
    answer = (JSON.parse(text.slice(from, to + 1)) as { text?: unknown }).text;
  } catch {
    return null;
  }
  if (typeof answer !== 'string' || !answer.trim()) return null;
  const said = answer.trim().replace(/\s+/g, ' ');
  const { before, sentence, after } = sentenceToSay(ask.line, ask.name);
  const problems: string[] = [];

  const gained = countWords(said) - countWords(sentence);
  const room = ask.room ?? OPENING_ADDED_MAX;
  if (gained > room) problems.push(`the sentence is ${gained} words longer; ${room} at most`);

  // What it said before is still said. The address city may go: the county and
  // a city by name now say more than "Marietta's Fox Hills" did.
  const now = new Set(words(said));
  const city = nameWords([ask.placed.addressCity]);
  const gone = [...new Set(words(sentence))].filter(
    (w) => w.length > 4 && !now.has(w) && !city.has(w.replace(/['’]s$/, '')),
  );
  if (gone.length > 1) problems.push(`the sentence no longer says: ${gone.join(', ')}`);

  const county = ask.placed.county?.toLowerCase();
  if (county && !said.toLowerCase().includes(county))
    problems.push(`${ask.placed.county} County is not said`);

  // A capital inside a sentence is a name: one of the sentence's own, or one given.
  const given = nameWords([
    ask.name,
    ask.placed.county,
    ask.placed.addressCity,
    ask.placed.insideOther,
    'County Counties Georgia',
    ...ask.placed.near.map((n) => n.name),
  ]);
  const had = new Set(words(sentence));
  const strange = [
    ...new Set(
      (said.match(/(?<![.!?]\s)(?<!^)\b[A-Z][a-z]+\b/g) ?? []).filter(
        (w) => !given.has(w.toLowerCase()) && !had.has(w.toLowerCase()),
      ),
    ),
  ];
  if (strange.length) problems.push(`names what the map did not give: ${strange.join(', ')}`);

  problems.push(...wrongWay(said, ask.placed.near));

  if (/\bminutes?\b/i.test(said) && !/\bminutes?\b/i.test(sentence))
    problems.push('says minutes: miles, or none');
  if (/\b(downtown|square)\b/i.test(said) && !/\b(downtown|square)\b/i.test(sentence))
    problems.push('calls a city a downtown or a square: name the city');
  return { text: [before, said, after].filter(Boolean).join(' '), problems };
}
