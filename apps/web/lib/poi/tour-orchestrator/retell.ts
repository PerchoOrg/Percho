/**
 * New lines for a film that stands (phase1162). PURE: `tour-steps/retell.ts`
 * asks and keeps.
 *
 * Owner 2026-12-23, on six films made again with their lines: 「照片怎么也不一样？
 * 照片不应该一样的吗 只是改台词」. Every photo of a film has been passed by a
 * person, one by one, in the order it plays. So here nothing is chosen: the
 * same photos in the same order, and the lines are laid over them, each photo
 * held as long as its words.
 */

import { TOUR_XFADE_S } from '@/lib/feed/tour-segments';
import { z } from 'zod';
import { LINE_GAP_S, roomForLines } from './line-room';
import { WORDS_PER_SECOND } from './pace';
import { onScreenS } from './scheduler';
import { speaksToTheBuyer } from './school-language';
import { type Telling, lineRules, tellingVoice } from './telling';
import { MILES_RULE, type ScriptAsk, TOLD_SECONDS, houseRules, others } from './told-script';
import { countWords } from './vo-pass';

/** Fewer words than this are a remark, not a line. */
const wordsLeast = (telling: Telling): number => (telling === 'neighbor' ? 13 : 9);
/** A line takes nine seconds, about; a guide's seven: ten in ninety, seven in sixty. */
const linesMost = (ask: { seconds: number; telling: Telling }): number =>
  Math.round(ask.seconds / (ask.telling === 'neighbor' ? 9 : 7));

/** How a film that stands is told again, by telling. */
const HOW: Partial<Record<Telling, string>> = {
  neighbor:
    "Find the one thing that makes this place itself and not the next subdivision down the road. The opening says it plainly, with the place's name; the last line comes back to it, meaning more than it did, whatever picture is last.",
  guide:
    'Tell it as a guide would, plainly: the opening names the place and the one thing it turns on, which you find in the facts and the pictures, whatever it is here. Then what is on screen, in the order it comes, each with the fact that belongs to it. Name what the community keeps for itself, and its schools. No scene-setting, no thread, no return at the end.',
  'one-story':
    'Tell it as a guide would, plainly: the opening names the place and the one thing it turns on, which you find in the facts and the pictures. Then what is on screen, in order, each with its fact. But one line, about the middle, is THE STORY: the best thing in the facts, told like something you know, with its human end, the longest line of the film and the only one told that way.',
};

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
}

export interface RetellAsk
  extends Pick<
    ScriptAsk<never>,
    | 'name'
    | 'city'
    | 'state'
    | 'mustKnow'
    | 'chains'
    | 'facts'
    | 'seconds'
    | 'year'
    | 'unseenSchools'
    | 'others'
  > {
  /** `neighbor`, `guide` or `one-story`: the photos' order is the film's, so no other fits. */
  telling: Telling;
  frames: readonly Frame[];
  /** The film's present first line, when its first sentence is to stay. */
  opening?: string;
  /** Lines written for it before, and liked. */
  liked?: readonly string[];
}

export function retellPrompt(
  ask: RetellAsk,
  last?: { text: string; problems: readonly string[] },
): string {
  let n = 0;
  const said = (fact: string) => `  [f${++n}] ${fact}`;
  const hood = ask.facts.neighborhood.map((f) => said(f.fact)).join('\n');
  const told = new Set<string>();
  const frames = ask.frames
    .map((f, i) => {
      const first = f.placeId !== null && !told.has(f.placeId);
      if (f.placeId) told.add(f.placeId);
      const notes = first && f.placeId ? ask.facts.places[f.placeId] : undefined;
      return [
        `${i + 1}. ${f.place}${f.away && first ? ` [${f.away}]` : ''}: ${f.seen}${f.clip_s ? ` (plays ${f.clip_s} seconds, no longer)` : ''}`,
        ...(notes?.facts ?? []).map((x) => said(x.fact)),
        ...(notes?.warning ? [`  TRUE NOW: ${notes.warning}`] : []),
      ].join('\n');
    })
    .join('\n');
  const words = Math.floor((ask.seconds - 5) * WORDS_PER_SECOND);
  return `Write the voice-over for a film about ${ask.name}, a community in ${[ask.city, ask.state].filter(Boolean).join(', ')}. It is watched by someone who may buy a home there and has never been. ${tellingVoice(ask.telling)} Spoken English.

THE FILM IS CUT. Its ${ask.frames.length} pictures stay, all of them, in this order. You write what is said over them.

${lineRules(ask.telling)}

${HOW[ask.telling] ?? HOW.neighbor}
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
THE PICTURES, by number, with what each shows. Square brackets are facts you may use, under the first picture of their place.
${frames}

THE COMMUNITY AS A WHOLE — facts for the opening, the end, its own pool or lake or streets, or wherever one belongs:
${hood}

A BUYER MUST COME AWAY KNOWING, somewhere in the film and never as a list: ${ask.mustKnow}

THE LINES
- A line plays over a run of pictures, "from" one number "to" another. The runs follow each other with no gap: together they cover every picture, 1 to ${ask.frames.length}.
- ${linesMost(ask) - 2} TO ${linesMost(ask)} LINES, no more, however many pictures there are. Each is a whole thought of one or two sentences, ${wordsLeast(ask.telling)} to 34 words, that someone who knows nothing here follows at one hearing: it says what the thing is before it says anything about it. A clipped remark over a picture is not a line.
- So a line runs over several pictures, up to seven. A picture needs no words of its own: parks, shops and streets may go by while you finish a story about one of them, about the community, or about what lies around it. What must not happen is that the words name one place while the picture plainly shows another by name.
- Put | in the text where the next picture comes in: as many as the line has pictures, less one, in the middle of a sentence if need be. A picture is on screen for two seconds at least, about five words. One picture alone holds ${wordsOver([{}])} words at most, so nearly every line runs over two or more.
- THE LAST PICTURE is number ${ask.frames.length}, ${ask.frames.at(-1)?.place}. ${ask.telling === 'neighbor' ? 'The last line begins from what is there and turns home in its words. It does not say "here" or "back home" as if the picture showed it.' : 'The last line is about it, and stops there.'}${ask.frames.some((f) => f.away) && ask.telling !== 'neighbor' ? `\n- ${MILES_RULE}` : ''}
- The film runs ${ask.seconds} seconds at most: about ${words - 12} words in all, never over ${words}. 
- A COMMUNITY TOO NEW TO HAVE A STORY: parcels, approvals, permits, a builder's announcements are paperwork, and nobody repeats paperwork. Never open or close on them. Say plainly and kindly that the place is new, or tell the one thing about how it was laid out that a person living there would notice, and let the stories be the ones around it.

${houseRules(ask)}

${others(ask.others)}OUTPUT — JSON only: {"turns_on": "what this place turns on, as you found it, in a few words", "lines": [{"from": 1, "to": 3, "text": "... | ... | ...", "facts": ["f1"]}]}${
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
    .array(z.object({ from: z.number().int(), to: z.number().int(), text: z.string().min(1) }))
    .min(1),
});

export interface LaidLine {
  /** First and last picture, from 0. */
  start: number;
  end: number;
  text: string;
  /** Words said over each of its pictures. */
  words: number[];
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
    const parts = line.text.split('|').map((p) => p.trim());
    const said = parts.join(' ').replace(/\s+/g, ' ').trim();
    const pictures = end - start + 1;
    if (parts.length !== pictures) {
      problems.push(
        `the line from ${line.from} has ${pictures} picture(s) and ${parts.length - 1} bar(s)`,
      );
    }
    const words =
      parts.length === pictures
        ? parts.map(countWords)
        : Array.from({ length: pictures }, () => countWords(said) / pictures);
    if (countWords(said) < wordsLeast(ask.telling)) {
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
    if (speaksToTheBuyer(said)) {
      problems.push(`the line from ${line.from} promises the listener a school`);
    }
    const dated = said.match(/\b20\d\d\b/g)?.find((y) => Number(y) >= ask.year);
    if (dated)
      problems.push(`the line from ${line.from} says ${dated}: the film is watched after it`);
    return { start, end, text: said, words };
  });
  if (lines.length === 0) return null;
  const most = linesMost(ask);
  if (lines.length > most + 1) {
    problems.push(
      `there are ${lines.length} lines, ${most} at most: let some run over more pictures`,
    );
  }
  const heard = lines.map((l) => l.text.toLowerCase()).join(' ');
  for (const school of ask.unseenSchools) {
    if (!heard.includes(school.toLowerCase().replace(/\s+school$/, ''))) {
      problems.push(`${school} is not named`);
    }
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
