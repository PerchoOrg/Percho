/**
 * What a told film is, whoever chose its pictures: how long, how many pictures
 * of a place, what it is for and what no line of it may say. PURE.
 *
 * Until phase1419 a new film's writer named its pictures as it wrote (phase1146,
 * the script first and the shots cut to its words) and this module held its
 * prompt. A new film's photographs are chosen first now (`pick-pictures.ts`)
 * and its lines are written over them as a film's told again are
 * (`retell.ts`), which reads its rules from here. What is left of the script's
 * way is `fillTold`: more pictures under lines that stand.
 *
 * Owner 2026-12-22: 「90以内」. 2026-12-24, of films that played 14 pictures of the
 * 80 usable ones their community held: 「内容要丰富 有好的照片可以展示生活的 不要
 * 浪费」.
 */

import { TOUR_XFADE_S } from '@/lib/feed/tour-segments';
import { LINE_GAP_S, roomForLines } from './line-room';
import { type OwnFact, renderOwnFacts } from './own-facts';
import { WORDS_PER_SECOND } from './pace';
import { DURATION_MIN, onScreenS } from './scheduler';
import type { TellingShot, TellingStop } from './telling';
import { countWords } from './vo-pass';

/** As long as a told film runs, when nobody named its length. */
export const TOLD_SECONDS = 90;
/** As long as a still is ever held: a line that ran over what it was written for. */
export const TOLD_STILL_MAX_S = 8;
/**
 * Past this a still shares its words with another picture of its place
 * (`fillLines`) — owner 2026-12-24, 「好」 to four seconds and a half.
 */
export const TOLD_STILL_AIM_S = 4.5;
/**
 * Pictures of one place in a film (owner 2026-12-24: 「同一个地方不要超过三张」).
 * The community itself has no count: 「一个community没有照片数量上线 时间最长是90秒」.
 */
export const PLACE_PICTURES = 3;
/**
 * A picture's share of a film: what the 260 films on show cut before the
 * script came first give one at the median (24 pictures, 3.5 s each). A film
 * of twenty at five seconds was a rule of mine, and he said so: 「不要因为自己
 * 定的这种规则影响内容丰富度」.
 */
const PICTURE_S = 3.5;
/** The pictures a film of this length plays. */
export const filmPictures = (seconds: number = TOLD_SECONDS): number =>
  Math.round(seconds / PICTURE_S);

export interface ToldStop<T extends TellingShot> extends TellingStop<T> {
  name: string;
  /** How far it is, as the film's label says it ("0.6 mi"). */
  away?: string;
  /** What each picture shows, beside `shots`. */
  seen: readonly string[];
}

/** A fact as a line names it, and where it is from. */
export interface ToldFact {
  id: string;
  fact: string;
  source?: string;
  /** One of the community's Facts, not of the film's own search. */
  own?: boolean;
  /** And then which list it is on: a buyer is glad of it, or an owner lives with it. */
  side?: OwnFact['side'];
}

/** How other films begin and end, to keep clear of. */
export const others = (heard: readonly string[] | undefined): string =>
  heard?.length
    ? `OTHER FILMS OF THIS CITY begin and end like this. Yours shares no first words with them, and does not end on the same turn:\n${heard.map((l) => `- ${l}`).join('\n')}\n\n`
    : '';

/** A guide may say how far a thing is. */
export const MILES_RULE =
  'Miles are in square brackets after a place\'s name. Say one for the nearest school and for the groceries, rounded the way a person would ("half a mile off", "under three miles"), never to a decimal; three in the film at most, never two lines running.';

/**
 * A community the owner let have a film with no picture of itself (phase1192):
 * the words may not claim one.
 */
export const unseenRule = (name: string): string =>
  `THERE IS NO PICTURE OF ${name.toUpperCase()} ITSELF, and the viewer must not be made to think there is. This goes before anything above about the gate, home or what the community keeps for itself.
- The film opens on picture 1, a place near it: the first line starts from what is on screen and says where ${name} lies from there.
- What the facts say of ${name} may be told over a place it has to do with, as something known, never as something on screen: no "here", no "this street", no "behind the gate". Never its pool or playground over another place's.
- Do not say that a picture is missing.`;

/** Paper: what somebody meant to build, which nothing here shows was built. */
const PAPERWORK = /\b(plans?|planned|propos\w+|permits?|zon(ed|ing)|rezon\w+|applied)\b/i;
/** Its builder, by the firm's name: Pulte Homes, Century Communities. */
const BUILDER = /[A-Z]\w+ (Homes|Communities)\b/;
/** Asked not to say it, the writer said it twice running, so it is not given to them. PURE. */
export const withoutPaperwork = <F extends { fact: string; kind?: string }>(
  facts: readonly F[],
): F[] =>
  facts.filter((f) => f.kind !== 'record' && !PAPERWORK.test(f.fact) && !BUILDER.test(f.fact));

const ITS_OWN =
  '\\b(pool|playground|clubhouse|cabana|courts?|lake|pavilion|trails?|sidewalks?|gate|gazebo)\\b';
/** "The new neighborhood has its own fishing lake", over a county park's playground. PURE. */
export function claimsItsOwn(sentence: string, name: string): boolean {
  const it = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const its = new RegExp(`(${it}|\\bthe (new )?(neighborhood|community))(?!\\w).*${ITS_OWN}`, 'i');
  return its.test(sentence);
}

const OWN_HEAD = (name: string) =>
  `WHAT SIX MONTHS OF LIVING HERE TEACHES — from ${name}'s own pages, each held against its page. "+" is something a buyer is glad of, "−" something an owner lives with:`;

/** What a told film is for. */
export const FILM_FOR = `WHAT THE FILM IS FOR
By its end the viewer wants to come and see it, can picture a week of their own here, and has learned a thing or two a neighbor would tell a friend before they bought. The pictures show the place. The voice tells what they cannot: what you can do here, what it is like when the thing on screen is in use, what sets this place apart from the next one down the road. What this place turns on is yours to find in the facts and the pictures, and it decides what gets the time.`;

/**
 * The community's Facts as a writer is given them, and how the good and the
 * not so good are told (owner 2026-12-27: 「balance 好的和不好的」). Empty
 * where a community has none.
 */
export const ownBlock = (name: string, own: readonly OwnFact[] | undefined): string =>
  own?.length
    ? `
${OWN_HEAD(name)}
${renderOwnFacts(own)}
These are the heart of the film, and most of what it tells of them is good.

THE GOOD AND THE NOT SO GOOD
The film is on the buyer's side. Most of what it tells is good, and it is fair: when it speaks of something that has a catch among the "−" (a gate only one section may use, a trail that closes at dusk), it says the catch with it: after the good, in the same line, with the way round it where the facts give one ("The dock is for members, but anyone may launch a kayak from the beach beside it"). A buyer told of the gate and not of who may use it has been misled. ${CATCH_LINES} such lines in the film at most, so choose which things to tell; the "−" listed first is the one that matters most to a buyer. Never one such line after another, never the first line or the last. What has no good thing on screen to belong to (a fee paid at the purchase, a fine, the dues, traffic, a rule on renting, pets, trash or parking) stays on the page under the film, where everything an owner lives with is in writing.
`
    : '';

/**
 * Whose life a film is about (phase1385). Owner 2026-12-27: 「buyer为啥想听别人的
 * 故事 除非真实的特别有意义的」, and 2026-12-28 「好」 to the past being told only
 * where it can still be seen. "They earn their time only when they change what
 * you see or do here" left it to the writer, and it told who bought the coffee shop.
 */
export const THE_VIEWERS_OWN =
  "- It is the viewer's life here, not other people's. What somebody did, or what was here before, is told only for what is left of it: a thing one can see or use here today. How the place itself began is a sentence at most.";

/** What no line of a told film may say. */
export const neverSaid = (ask: {
  /** The year it is: a line that names it, or a later one, is soon old. */
  year: number;
  /** Everyday chains nearby: a clause for them at most. */
  chains?: readonly string[];
  /** Schools near it that no picture shows: a buyer hears their names. */
  unseenSchools: readonly string[];
}): string =>
  `WHAT MAY NEVER BE SAID
- Anything the facts do not say. Nothing added, rounded up or stretched, and a fact's reach stays as written: "some homes", "one section", "members".
- Anything that will not be so in a year: a plan, what is coming, "now", "this year", a year from ${ask.year} on, an amount of money.
- Who lives here or whom it suits. Safety, religion, a price, a ranking.
- How good a school is, or that a home is "zoned" for or "assigned" to one, or what "your child" will do. A school is its name, its grades and the order a child goes through them, in plain words: no "cluster", no "feeder".${ask.unseenSchools.length ? ` No picture shows ${ask.unseenSchools.join(', ')}: ${ask.unseenSchools.length > 1 ? 'they are' : 'it is'} named once all the same, in the order a child goes through them, with the schools or over the neighborhood itself.` : ''}
- Anyone who was ill, in need, hurt or died.
- The story of a business: who owns, founded or cooks at it, how it began, what stood there before it.
- What a business charges, its hours or how to book it: this is not an advertisement. What one goes there for takes a few words.${ask.chains?.length ? ` The everyday stores close by (${ask.chains.join(', ')}) may be said in a clause.` : ''}
- "I" or "we": the voice does not claim to live here.`;

export interface ToldLine<T> {
  /** Which stop, from 1. */
  stop: number;
  text: string;
  shots: T[];
  /** The words spoken under each picture, where `fillLines` shared them out. */
  under?: number[];
  /** The facts it rests on, by the writer's own account (`factsOf`). */
  facts?: ToldFact[];
}
/** Lines of a film that may tell what an owner lives with (owner 2026-12-27: 「可以」). */
export const CATCH_LINES = 2;

/**
 * The good and the not so good, by the facts each line names (owner
 * 2026-12-27, of three films that opened on what costs extra: 「一开头的facts
 * 不要让人一听就下头」, 「balance 好的和不好的 … 公正 但是不要全是缺点 这部分会在
 * explore里以文字的形式呈现」). A film opens and ends on something good; it
 * tells a catch in two lines at most, never one after another. That a catch
 * stands beside its good thing is asked for and not checked: a check by the
 * facts a line names took "You can kayak on the lake. Docks are allowed only
 * along certain stretches" for a catch alone, its writer having named no fact
 * for the kayak.
 */
export function unbalanced(
  lines: ReadonlyArray<{ stop: number; facts?: readonly ToldFact[] }>,
  /** What a line is called by its number: a stop, or the picture a line begins at. */
  called = 'stops',
): string[] {
  const sides = lines.map((l) => new Set((l.facts ?? []).flatMap((f) => (f.side ? [f.side] : []))));
  const tells = sides.map((side) => side.has('watch'));
  const out: string[] = [];
  if (tells[0]) out.push('the film opens on a catch: open on something a buyer is glad of');
  if (lines.length > 1 && tells.at(-1))
    out.push('the film ends on a catch: end on something a buyer is glad of');
  const n = tells.filter(Boolean).length;
  if (n > CATCH_LINES)
    out.push(`${n} lines tell a catch: ${CATCH_LINES} at most, the others are on the page`);
  lines.forEach((line, i) => {
    if (!tells[i]) return;
    if (tells[i + 1])
      out.push(`${called} ${line.stop} and ${lines[i + 1]?.stop} tell a catch one after another`);
  });
  return out;
}

type Timed = { duration_s: number; engine?: string | null };

/** The words spoken under each of a line's pictures. */
function wordsUnder<T>(line: ToldLine<T>): number[] {
  const n = line.shots.length;
  if (line.under?.length === n) return line.under;
  const sentences = line.text.split(/(?<=[.!?])\s+/).filter(Boolean);
  return sentences.length === n
    ? sentences.map(countWords)
    : line.shots.map(() => countWords(line.text) / n);
}

/**
 * The film's shots, each as long as its words: a sentence a picture when there
 * are as many of each, else the line shared out evenly. `stop` ties a shot to
 * its line however many places its pictures come from. A still for all of it,
 * but for a photo that has a generated clip: the cut plays that, at the length it
 * was made (`clip_s`).
 */
export function toldShots<T>(lines: readonly ToldLine<T>[]): Array<T & Timed & { stop: number }> {
  const shots = lines.flatMap((line) => {
    const n = line.shots.length;
    const words = wordsUnder(line);
    return line.shots.map((shot, i) => {
      const spoken = (words[i] ?? 0) / WORDS_PER_SECOND + (i === n - 1 ? LINE_GAP_S : 0);
      const held = Math.ceil((spoken + TOUR_XFADE_S) * 2) / 2;
      const { engine, clip_s } = shot as { engine?: string | null; clip_s?: number };
      if (clip_s !== undefined) return { ...shot, duration_s: clip_s, stop: line.stop };
      const still =
        engine === 'seedance'
          ? {
              engine: 'kenburns',
              move: 'push_in',
              prompt: null,
              ai_generated: false,
              camera_fixed: false,
            }
          : {};
      return {
        ...shot,
        ...still,
        duration_s: Math.min(TOLD_STILL_MAX_S, Math.max(DURATION_MIN, held)),
        stop: line.stop,
      };
    });
  });
  // A sentence longer than a still is held runs on over the next picture: the
  // plan makes that room too, so the length counted here is the film's.
  let at = 0;
  const spans = lines.map((line) => {
    const startClip = at;
    at += line.shots.length;
    return { text: line.text, startClip, endClip: at - 1 };
  });
  return roomForLines(shots, spans, TOLD_STILL_MAX_S);
}

/**
 * More pictures under the same words (owner 2026-12-24: 「为啥最近的review都只有
 * 14 15个shots」). The writer named one picture for half its lines, and a still
 * was held six seconds and a half where the films cut before were at four. So
 * the still held longest past `aim` hands half its words to another picture of
 * its own place, one the film does not show yet, till none is held that long,
 * its place has no more, or its line plays three (`PLACE_PICTURES`). A line
 * about the community as a whole has no such count, and may take a picture of
 * something of the community's that no line tells. No word changes, and the
 * film is no longer for it: a picture that would take it past `seconds` stays
 * out. Last, a line whose pictures are held unevenly with one still long is
 * shared out evenly between them.
 */
export function fillLines<T extends TellingShot>(
  lines: readonly ToldLine<T>[],
  stops: readonly TellingStop<T>[],
  seconds: number,
  aim: number = TOLD_STILL_AIM_S,
): ToldLine<T>[] {
  const length = (film: readonly ToldLine<T>[]) =>
    onScreenS(toldShots(film).map((s) => s.duration_s));
  const most = Math.max(seconds, length(lines));
  const used = new Set(lines.flatMap((line) => line.shots.map((s) => s.photo_id)));
  const told = new Set(lines.map((line) => stops[line.stop - 1]?.id));
  const untold = stops.filter((stop) => stop.own && !told.has(stop.id)).flatMap((x) => x.shots);
  let out = lines.map((line) => ({ ...line, under: wordsUnder(line) }));
  // Stills whose place has nothing more for them.
  const done = new Set<string>();
  for (;;) {
    const timed = toldShots(out);
    let at = 0;
    const long = out
      .flatMap((line, i) =>
        line.shots.map((shot, k) => ({ i, k, shot, held: timed[at++]?.duration_s ?? 0 })),
      )
      .filter(
        ({ i, shot, held }) =>
          held > aim &&
          (shot as { clip_s?: number }).clip_s === undefined &&
          !done.has(shot.photo_id) &&
          (stops[(out[i]?.stop ?? 0) - 1]?.home || (out[i]?.shots.length ?? 0) < PLACE_PICTURES),
      )
      .sort((a, b) => b.held - a.held)[0];
    if (!long) break;
    const withSpare = (spare: T) =>
      out.map((line, i) => {
        if (i !== long.i) return line;
        const half = (line.under[long.k] ?? 0) / 2;
        return {
          ...line,
          shots: [...line.shots.slice(0, long.k + 1), spare, ...line.shots.slice(long.k + 1)],
          under: [...line.under.slice(0, long.k), half, half, ...line.under.slice(long.k + 1)],
        };
      });
    const stop = stops[(out[long.i]?.stop ?? 0) - 1];
    const spare = [...(stop?.shots ?? []), ...(stop?.home ? untold : [])].find(
      (s) => !used.has(s.photo_id) && length(withSpare(s)) <= most,
    );
    if (!spare) {
      done.add(long.shot.photo_id);
      continue;
    }
    used.add(spare.photo_id);
    out = withSpare(spare);
  }
  // A still left long beside a short one of its own line — "Permanent marker."
  // two seconds, the sentence before it eight — and the line is shared out
  // evenly between its pictures, which are all of the one place.
  const longest = (line: ToldLine<T>) => Math.max(...toldShots([line]).map((s) => s.duration_s));
  for (const [i, line] of out.entries()) {
    const n = line.shots.length;
    const even = { ...line, under: line.shots.map(() => countWords(line.text) / n) };
    if (n < 2 || longest(line) <= aim || longest(even) >= longest(line)) continue;
    const evened = out.map((l, k) => (k === i ? even : l));
    if (length(evened) <= most) out = evened;
  }
  return out;
}

/**
 * A film as it stands given more pictures under its own lines (phase1253):
 * its lines read back from its script, each over its shots, and filled. A
 * line's place is the stop that holds its first picture; where none does, the
 * line gains nothing. Every shot keeps its line's own `stop`, so the line
 * stands when the narration is asked for (`standingLines`). Null when the film
 * was not cut to a script, or a section of it is silent.
 */
export function fillTold<T extends TellingShot & { stop?: number }>(
  film: readonly T[],
  script: {
    sections: ReadonlyArray<{ index: number; startClip: number; endClip: number }>;
    segments: ReadonlyArray<{ index: number; text: string }>;
  },
  stops: readonly TellingStop<T>[],
  seconds: number,
): Array<T & Timed & { stop: number }> | null {
  const lines = script.sections.map((section) => ({
    stop: film[section.startClip]?.stop,
    text: script.segments.find((g) => g.index === section.index)?.text ?? '',
    shots: film.slice(section.startClip, section.endClip + 1),
  }));
  if (lines.length === 0 || lines.some((line) => line.stop === undefined || !line.text))
    return null;
  const filled = fillLines(
    lines.map((line) => ({
      ...line,
      stop:
        stops.findIndex((stop) => stop.shots.some((x) => x.photo_id === line.shots[0]?.photo_id)) +
        1,
    })),
    stops,
    seconds,
  );
  return toldShots(filled.map((line, i) => ({ ...line, stop: lines[i]?.stop as number })));
}

/**
 * A told film after a send-back: a new picture of the same place plays under
 * the line of the one it took over from, which stands. A picture of another
 * place cannot; it is left out while the line has another picture to play
 * over, else it is a place of its own, to be written.
 */
export function keepStops<T extends TellingShot>(shown: readonly T[], now: readonly T[]): T[] {
  type S = T & { stop?: number };
  const before = shown as readonly S[];
  // Planned before phase1146: no line is tied to its place.
  if (before.every((s) => s.stop === undefined)) return [...now];
  const stopOf = new Map(before.map((s) => [s.photo_id, s.stop]));
  const stands = new Set(
    now.flatMap((s) => (stopOf.has(s.photo_id) ? [stopOf.get(s.photo_id)] : [])),
  );
  let next = Math.max(0, ...before.map((s) => s.stop ?? 0));
  // Slots nothing filled are gone from `now`, so a new shot is placed by its neighbours.
  let at = -1;
  return now.flatMap((s): T[] => {
    const i = before.findIndex((b) => b.photo_id === s.photo_id);
    if (i >= 0) {
      at = i;
      return [s];
    }
    const from = before.slice(at + 1).find((b) => !now.some((x) => x.photo_id === b.photo_id));
    if (from) at = before.indexOf(from);
    // The neighborhood itself comes in under several ids; a community's pool and
    // its lake under one, told apart by their names.
    const same =
      from?.bucket === 'amenities'
        ? s.bucket === 'amenities' && (from.home || from.poi_name === s.poi_name)
        : from?.poi_id === s.poi_id;
    if (from && from.stop !== undefined && same) {
      return [{ ...s, stop: from.stop }];
    }
    if (from && stands.has(from.stop)) return [];
    next += 1;
    return [{ ...s, stop: next }];
  });
}
