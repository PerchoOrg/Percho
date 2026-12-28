/**
 * New lines for a film that stands (phase1162). PURE: `tour-steps/retell.ts`
 * asks and keeps.
 *
 * Owner 2026-12-23, on six films made again with their lines: 「照片怎么也不一样？
 * 照片不应该一样的吗 只是改台词」. Every photo of a film has been passed by a
 * person, one by one, in the order it plays. So here nothing is chosen: the
 * same photos in the same order, and the lines are laid over them, each photo
 * held as long as its words.
 *
 * Told from the community's Facts since phase1373 (`lines.retell` v6). Owner
 * 2026-12-27, of fifty films made again from nothing: the new lines are
 * better, the pictures a person had passed were richer. So 「已经选取的旧的照片
 * 和地点就不用再变了 … 台词根据这些已经 review 过的照片和地点 根据新的 facts
 * 再生成」: what a told film is for and may never say (`told-script.ts`, v9),
 * over pictures that stand. The first line says where the place sits, off the
 * map (`opening-where.ts`). And where a film's pictures stand in parts, one
 * kind of place after another (`film-kind.ts`), a line keeps to its part:
 * 「学校应该放在一起来说 吃饭、娱乐也应该放在一起来说」.
 */

import { TOUR_XFADE_S } from '@/lib/feed/tour-segments';
import { z } from 'zod';
import { type FilmKind, KIND_NAMES, inParts, partsOf } from './film-kind';
import { LINE_GAP_S, roomForLines } from './line-room';
import { PLACED_RULE, type PlacedByCode, placedLines, wrongWay } from './opening-where';
import { type OwnFact, ownId, widened } from './own-facts';
import { WORDS_PER_SECOND } from './pace';
import { onScreenS } from './scheduler';
import { speaksToTheBuyer } from './school-language';
import { type Telling, tellingHint, tellingVoice } from './telling';
import {
  FILM_FOR,
  MILES_RULE,
  type ScriptAsk,
  TOLD_SECONDS,
  type ToldFact,
  neverSaid,
  others,
  ownBlock,
  unbalanced,
} from './told-script';
import { countWords } from './vo-pass';

/** As few words as the line of a part of one picture may have. */
const ALONE_LEAST = 6;
/** Fewer words than this are a remark, not a line. */
const wordsLeast = (telling: Telling): number => (telling === 'neighbor' ? 13 : 9);
/** A line takes nine seconds, about; a guide's seven: ten in ninety, seven in sixty. */
const linesMost = (ask: Pick<RetellAsk, 'seconds' | 'telling' | 'frames'>): number =>
  Math.max(
    Math.round(ask.seconds / (ask.telling === 'neighbor' ? 9 : 7)),
    // A part has a line of its own.
    partsIn(ask.frames).length,
  );

/** The parts a film stands in, when it stands in parts (`inParts`); else none. */
const partsIn = (frames: readonly Frame[]) => {
  const kinds = frames.map((f) => f.kind);
  return inParts(kinds) ? partsOf(kinds) : [];
};

/** A school as a line names it: "Lambert" of Lambert High School. */
const schoolSaid = (name: string): string =>
  (
    name.split(/\s+(?:elementary|primary|intermediate|middle|junior|high|academy|school)\b/i)[0] ||
    name
  )
    .trim()
    .toLowerCase();

/** Words that say where and nothing else: "It's in … County, near …". */
const WHERE_WORDS = new Set(
  `it it's its is sits lies you you're are in near the of and a an about just right part side edge
  north south east west northeast northwest southeast southwest northern southern eastern western
  county counties city limits inside outside between both from by miles mile unincorporated area
  one two three four five six seven eight nine ten half georgia`.split(/\s+/),
);
const wordsOf = (text: string): string[] =>
  (text.toLowerCase().match(/[a-z0-9][a-z0-9'’]*/g) ?? []).map((w) => w.replace(/['’]s$/, ''));

/**
 * A sentence that says where a place sits and nothing more: taken away the
 * names the map gave, the place's own and the words of direction, nothing is
 * left. "It's in Cherokee County, near Holly Springs and outside Canton."
 * PURE.
 */
export function saysOnlyWhere(sentence: string, name: string, placed: PlacedByCode): boolean {
  const names = new Set(
    wordsOf(
      [
        name,
        placed.county,
        placed.addressCity,
        placed.insideOther,
        ...placed.near.map((n) => n.name),
      ]
        .filter(Boolean)
        .join(' '),
    ),
  );
  const said = wordsOf(sentence);
  return said.length > 0 && said.every((w) => names.has(w) || WHERE_WORDS.has(w));
}

/** "At Great Sky in Canton, ...": a first line that opens on where the place is. PURE. */
export const opensOnWhere = (line: string, name: string): boolean =>
  new RegExp(
    `^(?:at|in)\\s+(?:the\\s+)?${name.replace(/^the\s+/i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`,
    'i',
  ).test(line.trim());

/** "Outside Canton", "outside Buford's city limits": the limits said, not the side. PURE. */
const saysOutside = (text: string, city: string): boolean =>
  new RegExp(
    `\\boutside\\s+(?:of\\s+)?(?:the\\s+city\\s+(?:limits\\s+)?of\\s+)?${city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`,
    'i',
  ).test(text);

/**
 * As long as a film of so many photos runs, unless a length was named: with
 * eighteen photos under twice the words, each stood still for five seconds and
 * some for eight (owner 2026-12-22: 「为啥照片不变 时间有的增加了30秒？」). A
 * minute at least, a minute and a half at most.
 */
export const retellSeconds = (photos: number): number =>
  Math.min(TOLD_SECONDS, Math.max(60, Math.round(photos * 3.6)));

/** As long as one is held: a line of more words goes on over the next. */
const HELD_MAX_S = 6.5;
/** Words that fit over these photos. */
const wordsOver = (photos: ReadonlyArray<{ clip_s?: number }>): number =>
  Math.floor(
    (photos.reduce((n, p) => n + (p.clip_s ?? HELD_MAX_S) - TOUR_XFADE_S, 0) - LINE_GAP_S) *
      WORDS_PER_SECOND,
  );

/** As short as a photo is held, however few words it has. */
const SHORTEST_S = 2.5;

/** One photo of the film as it stands. */
export interface Frame {
  /** The place it shows, as the film labels it. */
  place: string;
  /** The place's id in the facts; null for the community's own. */
  placeId: string | null;
  seen: string;
  /** How far, as the film's label says it ("0.6 mi"). */
  away?: string;
  clip_s?: number;
  /** What kind of place it is (`filmKind`). */
  kind?: FilmKind;
}

export interface RetellAsk
  extends Pick<
    ScriptAsk<never>,
    'name' | 'city' | 'state' | 'chains' | 'facts' | 'seconds' | 'year' | 'unseenSchools' | 'others'
  > {
  /** `neighbor`, `guide` or `one-story`: the photos' order is the film's, so no other fits. */
  telling: Telling;
  /** `mustKnow`: what the film must leave the viewer with, where the community has no Facts. */
  mustKnow: string;
  /** The community's Facts (`own-facts.ts`): what six months of living there teaches. */
  own?: readonly OwnFact[];
  /** Where it sits, by coordinates: said in the first line. */
  placed?: PlacedByCode | null;
  frames: readonly Frame[];
  /** The film's present first line, when its first sentence is to stay. */
  opening?: string;
  /** Lines written for it before, and liked. */
  liked?: readonly string[];
}

/**
 * Every fact of an ask by the id the prompt gives it: the community's as a
 * whole first, then each place's under its first picture (`f1`…), and the
 * community's Facts (`c1`…).
 */
function factsOf(ask: RetellAsk): {
  hood: ToldFact[];
  frames: ToldFact[][];
  byId: Map<string, ToldFact>;
} {
  let n = 0;
  const numbered = (f: { fact: string; source?: string }): ToldFact => ({
    id: `f${++n}`,
    fact: f.fact,
    ...(f.source ? { source: f.source } : {}),
  });
  const hood = ask.facts.neighborhood.map(numbered);
  const told = new Set<string>();
  const frames = ask.frames.map((f) => {
    if (f.placeId === null || told.has(f.placeId)) return [];
    told.add(f.placeId);
    return (ask.facts.places[f.placeId]?.facts ?? []).map(numbered);
  });
  const own = (ask.own ?? []).map(
    (f, i): ToldFact => ({
      id: ownId(i),
      fact: `${f.line}. ${f.why}`,
      source: f.source,
      own: true,
      side: f.side,
    }),
  );
  return { hood, frames, byId: new Map([...hood, ...frames.flat(), ...own].map((f) => [f.id, f])) };
}

/** The schools a film shows, by the names it labels them with. */
const schoolsShown = (frames: readonly Frame[]): string[] => [
  ...new Set(frames.filter((f) => f.kind === 'schools').map((f) => f.place)),
];

export function retellPrompt(
  ask: RetellAsk,
  last?: { text: string; problems: readonly string[] },
): string {
  const known = factsOf(ask);
  const said = (f: ToldFact) => `  [${f.id}] ${f.fact}`;
  const hood = known.hood.map(said).join('\n');
  const parts = partsIn(ask.frames);
  const told = new Set<string>();
  const frames = ask.frames
    .map((f, i) => {
      const first = f.placeId !== null && !told.has(f.placeId);
      if (f.placeId) told.add(f.placeId);
      const notes = first && f.placeId ? ask.facts.places[f.placeId] : undefined;
      const part = parts.find((p) => p.start === i);
      return [
        ...(part
          ? [
              `PART — ${KIND_NAMES[part.kind]}${part.kind === 'own' && part.start > 0 ? ', again' : ''}`,
            ]
          : []),
        `${i + 1}. ${f.place}${f.away && first ? ` [${f.away}]` : ''}: ${f.seen}${f.clip_s ? ` (plays ${f.clip_s} seconds, no longer)` : ''}`,
        ...(known.frames[i] ?? []).map(said),
        ...(notes?.warning ? [`  TRUE NOW: ${notes.warning}`] : []),
      ].join('\n');
    })
    .join('\n');
  const words = Math.floor((ask.seconds - 5) * WORDS_PER_SECOND);
  const schools = schoolsShown(ask.frames);
  const most = linesMost(ask);
  return `Write the voice-over for a film about ${ask.name}, a community in ${[ask.city, ask.state].filter(Boolean).join(', ')}. It is watched on a phone by someone who may buy a home there and has never been. Spoken English, heard once; the same words are the subtitles.

${FILM_FOR}

${tellingVoice(ask.telling)} ${tellingHint(ask.telling)}

THE FILM IS CUT. Its ${ask.frames.length} pictures stay, all of them, in this order: a person has passed every one. You write what is said over them.
${
  ask.opening
    ? `
THE FILM OPENS NOW WITH: "${ask.opening}"
Its first sentence stays, word for word, as the first thing said. Go on from it.
`
    : ''
}${
  ask.liked?.length
    ? `
LINES WRITTEN BEFORE, for other pictures, and liked. The first opened that film and the last closed it: keep them at the two ends, the first over the first pictures, the last begun from what the last picture shows. What the first holds back for the last to tell stays held back until then. Between them take the best that the film has room for, the whole line, never a shortened one; leave the others. Change a word where it no longer agrees with the picture; only the last line goes "back home".
${ask.liked.map((l) => `- ${l}`).join('\n')}
`
    : ''
}
THE PICTURES, by number, with what each shows. Square brackets are facts you may use, under the first picture of their place.${parts.length ? ' They stand in PARTS, one kind of place after another.' : ''}
${frames}
${
  hood
    ? `
THE COMMUNITY AS A WHOLE:
${hood}
`
    : ''
}${
  ask.placed
    ? `
WHERE IT SITS, off the map. The viewer may be moving from another state and knows this place by its address alone. The sentence of the first line that names ${ask.name} also says, once and in passing, where it sits: the county, and the one or two cities below that tell a stranger most, the nearest, and the one in its address when that is another. It is a phrase inside that sentence, never a sentence of its own: "It's in Cherokee County, near Holly Springs" after the sentence that names the place is a label, not a line. Where it lies outside a city's limits, say which side of that city it is on ("east of Duluth"), not that it is "outside" it. The sentence begins with what it is about, never with "At ${ask.name}" or "In ${ask.name}": a film that opens on where it is sounds like every other. As these do, each in its own way; the words and the turn of the sentence are yours, not theirs:
- Before Big Canoe, Samuel Weaver built two mills here in Pickens County, near Nelson.
- Tuxedo Park began with summer estates along West Paces Ferry Road, in Fulton County near Brookhaven.
- Chastain Park, in Sandy Springs in Fulton County, is wooded streets wrapped around a city park.
The picture then is still one of the film's own, so describe none of the cities.
${placedLines(ask.placed)}
${PLACED_RULE}
`
    : ''
}${ownBlock(ask.name, ask.own)}${
  ask.own?.length
    ? ''
    : `
A BUYER MUST COME AWAY KNOWING, somewhere in the film and never as a list: ${ask.mustKnow}
`
}
HOW TO WRITE IT
- ${ask.name} itself is the lead and what is around it the support. Over its own pictures tell ${ask.own?.length ? 'what the "+" say first, then ' : ''}what its houses and streets are, what happens here through the year, how one gets about, as far as the facts go.
- Tell what the picture cannot show, about what is on screen as the words are said.
- Speak to "you" where it comes naturally: what living here lets you do.
- A fact is told over a picture that can carry it. One about the community as a whole is told over the community's own pictures.
- Other people and the past earn their time only when they change what you see or do here today. How the place began is a sentence at most, and only where it explains what is on screen.

THE LINES
- A line plays over a run of pictures, "from" one number "to" another. The runs follow each other with no gap: together they cover every picture, 1 to ${ask.frames.length}.
- ${most - 2} TO ${most} LINES, no more, however many pictures there are. Each is a whole thought of one or two sentences, ${wordsLeast(ask.telling)} to 34 words, that someone who knows nothing here follows at one hearing: it says what the thing is before it says anything about it. A clipped remark over a picture is not a line.
- So a line runs over several pictures, up to seven. A picture needs no words of its own: parks, shops and streets may go by while you finish what you have to say of one of them, of the community, or of what lies around it. What must not happen is that the words name one place while the picture plainly shows another by name.${
    parts.length
      ? `\n- A LINE KEEPS TO ITS PART. It does not begin among the schools and end among the shops: a part has a line of its own, or several. A part of a single picture has a short line of its own, ${ALONE_LEAST} to ${wordsOver([{}])} words.`
      : ''
  }
- Put | in the text where the next picture comes in: as many as the line has pictures, less one, in the middle of a sentence if need be. A picture is on screen for two seconds at least, about five words. One picture alone holds ${wordsOver([{}])} words at most, so nearly every line runs over two or more.
- THE FIRST LINE names ${ask.name}, over the first pictures, and is two sentences at most${ask.placed ? '; the one that names it says, in passing, where it sits' : ''}. It opens on something a buyer is glad of.${
    schools.length
      ? `\n- THE SCHOOLS on screen are ${schools.join(', ')}: each is named as it comes on${parts.length ? ', the part in one line or two' : ''}.${ask.unseenSchools.length ? ` ${ask.unseenSchools.join(', ')}, which no picture shows, ${ask.unseenSchools.length > 1 ? 'are' : 'is'} named there too and nowhere else, so that the schools are told together, in the order a child goes through them.` : ''}`
      : ''
  }
- THE LAST PICTURE is number ${ask.frames.length}, ${ask.frames.at(-1)?.place}. The last line is over it, and the film ends on something of this place a buyer is glad of: never on a fee, a chore or a list of names.${ask.frames.some((f) => f.away) && ask.telling !== 'neighbor' ? `\n- ${MILES_RULE}` : ''}
- The film runs ${ask.seconds} seconds at most: about ${words - 12} words in all, never over ${words}.
- Years and route numbers in figures, the rest in words.

${neverSaid(ask, null)}

${others(ask.others)}OUTPUT — JSON only: {"turns_on": "what this place turns on, as you found it, in a few words", "lines": [{"from": 1, "to": 3, "text": "... | ... | ...", "facts": ["c1", "f3"]}]}${
    last
      ? `

YOUR LAST TRY, and what is wrong with it. Keep what is good, word for word where you can; mend only this:
${last.problems.map((p) => `- ${p}`).join('\n')}

${last.text}`
      : ''
  }`;
}

const answer = z.object({
  turns_on: z.string().optional(),
  lines: z
    .array(
      z.object({
        from: z.number().int(),
        to: z.number().int(),
        text: z.string().min(1),
        facts: z.array(z.string()).default([]),
      }),
    )
    .min(1),
});

export interface LaidLine {
  /** First and last picture, from 0. */
  start: number;
  end: number;
  text: string;
  /** Words said over each of its pictures. */
  words: number[];
  /** The facts it rests on, by the writer's own account (`factsOf`). */
  facts?: ToldFact[];
}

/** The lines as answered, laid over every picture; null when it was no script. */
export function readRetell(
  text: string,
  ask: RetellAsk,
): { lines: LaidLine[]; problems: string[]; theme?: string } | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  } catch {
    return null;
  }
  const parsed = answer.safeParse(raw);
  if (!parsed.success) return null;
  const problems: string[] = [];
  const count = ask.frames.length;
  const known = factsOf(ask).byId;
  const parts = partsIn(ask.frames);
  const sorted = [...parsed.data.lines]
    .sort((a, b) => a.from - b.from)
    .filter((l, i, all) => l.from >= 1 && l.from <= count && l.from !== all[i - 1]?.from);
  const lines = sorted.map((line, i): LaidLine => {
    // A line runs until the next begins: no picture is left without one.
    const start = i === 0 ? 0 : line.from - 1;
    const end = (sorted[i + 1]?.from ?? count + 1) - 2;
    if (start !== line.from - 1 || end !== line.to - 1) {
      problems.push(`the line from ${line.from} to ${line.to} leaves a gap or runs into the next`);
    }
    const bits = line.text.split('|').map((p) => p.trim());
    const said = bits.join(' ').replace(/\s+/g, ' ').trim();
    const pictures = end - start + 1;
    if (bits.length !== pictures) {
      problems.push(
        `the line from ${line.from} has ${pictures} picture(s) and ${bits.length - 1} bar(s)`,
      );
    }
    const words =
      bits.length === pictures
        ? bits.map(countWords)
        : Array.from({ length: pictures }, () => countWords(said) / pictures);
    // A part of one picture has a short line of its own.
    const alone = parts.some((p) => p.start === start && p.end === end && start === end);
    if (countWords(said) < (alone ? ALONE_LEAST : wordsLeast(ask.telling))) {
      problems.push(
        `the line from ${line.from} has ${countWords(said)} words, a remark: make one thought of it and the line beside it`,
      );
    }
    const room = wordsOver(ask.frames.slice(start, end + 1));
    if (countWords(said) > room) {
      problems.push(
        `the line from ${line.from} has ${countWords(said)} words, ${room} at most over its pictures`,
      );
    }
    const over = parts.filter((p) => p.start <= end && p.end >= start);
    if (over.length > 1) {
      const [a, b] = over;
      problems.push(
        `the line from ${line.from} runs out of ${KIND_NAMES[a?.kind ?? 'own']} into ${KIND_NAMES[b?.kind ?? 'own']}: end it at picture ${(a?.end ?? 0) + 1}`,
      );
    }
    if (speaksToTheBuyer(said)) {
      problems.push(`the line from ${line.from} promises the listener a school`);
    }
    // A district's word for its schools, which a buyer has to look up.
    const jargon = said.match(/\b(cluster|feeder)\b/i)?.[0];
    if (jargon)
      problems.push(
        `the line from ${line.from} says "${jargon}": say which school comes after which`,
      );
    const dated = said.match(/\b20\d\d\b/g)?.find((y) => Number(y) >= ask.year);
    if (dated)
      problems.push(`the line from ${line.from} says ${dated}: the film is watched after it`);
    // A picture may show a building site; the film plays after it is built.
    const toCome = said.match(/\b(under construction|being built|coming soon)\b/i)?.[0];
    if (toCome)
      problems.push(
        `the line from ${line.from} says "${toCome}": the film is watched after it, say what the place is`,
      );
    const rests = line.facts.flatMap((id) => known.get(id) ?? []);
    // A Fact told of everyone that its page says of some (`own-facts.ts`).
    for (const fact of rests) {
      const own = fact.own ? ask.own?.[Number(fact.id.slice(1)) - 1] : undefined;
      const reach = own ? widened(said, own) : null;
      if (reach)
        problems.push(
          `the line from ${line.from} tells [${fact.id}] of everyone: it is so for ${reach}`,
        );
    }
    return { start, end, text: said, words, ...(rests.length ? { facts: rests } : {}) };
  });
  if (lines.length === 0) return null;
  const most = linesMost(ask);
  if (lines.length > most + 1) {
    problems.push(
      `there are ${lines.length} lines, ${most} at most: let some run over more pictures`,
    );
  }
  const opening = lines[0]?.text ?? '';
  const sentences = opening.split(/(?<=[.!?])\s+/).filter(Boolean).length;
  if (sentences > 2) problems.push(`the first line has ${sentences} sentences: two at most`);
  if (ask.placed) {
    const county = ask.placed.county;
    if (county && !opening.toLowerCase().includes(county.toLowerCase()))
      problems.push(`the first line does not say ${county} County`);
    problems.push(...wrongWay(opening, ask.placed.near));
    if (/\bminutes?\b/i.test(opening)) problems.push('the first line says minutes: miles, or none');
    const label = opening
      .split(/(?<=[.!?])\s+/)
      .find((sentence) => saysOnlyWhere(sentence, ask.name, ask.placed as PlacedByCode));
    if (label)
      problems.push(
        `the first line says where it sits in a sentence of its own ("${label}"): say it in passing, inside the sentence that names ${ask.name}`,
      );
    if (opensOnWhere(opening, ask.name))
      problems.push(
        `the first line begins "${opening.split(/[,.]/)[0]}": begin with what it is about`,
      );
    const city = ask.placed.addressCity;
    if (city && ask.placed.insideAddressCity === false && saysOutside(opening, city))
      problems.push(
        `the first line says it is outside ${city}: say which side of ${city} it lies on`,
      );
  }
  problems.push(
    ...unbalanced(
      lines.map((l) => ({ stop: l.start + 1, ...(l.facts ? { facts: l.facts } : {}) })),
      'the lines from',
    ),
  );
  const heard = lines.map((l) => l.text.toLowerCase()).join(' ');
  for (const school of ask.unseenSchools) {
    if (!heard.includes(school.toLowerCase().replace(/\s+school$/, ''))) {
      problems.push(`${school} is not named`);
    }
  }
  const shown = schoolsShown(ask.frames);
  for (const school of shown) {
    if (!heard.includes(schoolSaid(school))) problems.push(`${school} is on screen and not named`);
  }
  // The schools are told together: one no picture shows is named where the others are on screen.
  const among = lines
    .filter((l) => ask.frames.slice(l.start, l.end + 1).some((f) => f.kind === 'schools'))
    .map((l) => l.text.toLowerCase())
    .join(' ');
  for (const school of shown.length ? ask.unseenSchools : []) {
    const name = school.toLowerCase().replace(/\s+school$/, '');
    if (heard.includes(name) && !among.includes(name))
      problems.push(`${school} is named away from the schools on screen: name it with them`);
  }
  const seconds = onScreenS(
    laidShots(
      ask.frames.map((f) => ({ duration_s: SHORTEST_S, clip_s: f.clip_s })),
      lines,
    ).map((s) => s.duration_s),
  );
  if (seconds > ask.seconds) {
    problems.push(
      `it runs ${seconds} seconds, ${ask.seconds} at most: say less where least is said`,
    );
  }
  return { lines, problems, ...(parsed.data.turns_on ? { theme: parsed.data.turns_on } : {}) };
}

/**
 * How long each picture of a line is on screen: its own words' time, and two
 * seconds at least. What the short ones take is given back by the long, so a
 * line lasts as long as it is spoken and no longer.
 */
function onScreen(words: readonly number[], fixed: ReadonlyArray<number | undefined>): number[] {
  const spoken = words.map((w) => w / WORDS_PER_SECOND);
  const least = SHORTEST_S - TOUR_XFADE_S;
  const total = spoken.reduce((n, t) => n + t, LINE_GAP_S);
  const out = spoken.map((t, i) => fixed[i] ?? Math.max(least, t));
  for (let guard = 0; guard < 400; guard++) {
    const over = out.reduce((n, t) => n + t, 0) - total;
    if (Math.abs(over) < 0.05) break;
    const open = out
      .map((t, i) => ({ t, i }))
      .filter(({ t, i }) =>
        fixed[i] === undefined && over > 0
          ? t > least + 0.01
          : fixed[i] === undefined && t < HELD_MAX_S - TOUR_XFADE_S,
      )
      .sort((a, b) => (over > 0 ? b.t - a.t : a.t - b.t))[0];
    if (!open) break;
    out[open.i] = open.t - Math.sign(over) * Math.min(0.1, Math.abs(over));
  }
  return out;
}

/** The film's own shots, each held for the words said over it; `stop` ties it to its line. */
export function laidShots<
  T extends { duration_s: number; engine?: string | null; clip_s?: number },
>(shots: readonly T[], lines: readonly LaidLine[]): Array<T & { stop: number }> {
  const timed = lines.flatMap((line, k) => {
    const own = shots.slice(line.start, line.end + 1);
    const times = onScreen(
      line.words,
      own.map((s) => (s.clip_s === undefined ? undefined : s.clip_s - TOUR_XFADE_S)),
    );
    return own.map((shot, i) => ({
      ...shot,
      // Up to a tenth: with thirty photos the half seconds came to seven.
      duration_s: shot.clip_s ?? Math.ceil(((times[i] ?? 0) + TOUR_XFADE_S) * 10 - 0.01) / 10,
      stop: k + 1,
    }));
  });
  return roomForLines(
    timed,
    lines.map((l) => ({ text: l.text, startClip: l.start, endClip: l.end })),
    HELD_MAX_S,
  );
}
