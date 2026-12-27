/**
 * An in-town film's script, written from facts and cut to its own words
 * (phase1146). PURE: `tour-steps/plan.ts` asks and keeps.
 *
 * The other films are cut first and spoken over after. Here the writer holds
 * both: every place in the telling's order, all the strong pictures there are
 * of it, and what was found out about it (`place-facts.ts`). It names the
 * pictures each line plays over, and the shots are timed to the words. So a
 * picture and its line agree, and a long line has something to look at.
 *
 * Owner 2026-12-22, on `/demos/neighborhood-stories-v2`: 「90以内」.
 *
 * And a film of pictures (phase1244). Written for "eight or nine stops", a
 * film showed 14 pictures of the 80 usable ones its community held, each for
 * six seconds and a half. Owner 2026-12-24: 「内容要丰富 有好的照片可以展示生活的
 * 不要浪费」. So the writer is asked for a picture every four or five seconds,
 * a place with little to tell gets a short line, not none, and `fillLines`
 * gives a still held long another picture of its place.
 */

import { TOUR_XFADE_S } from '@/lib/feed/tour-segments';
import { z } from 'zod';
import { LINE_GAP_S, roomForLines } from './line-room';
import { type OwnFact, ownId, renderOwnFacts, widened } from './own-facts';
import { WORDS_PER_SECOND } from './pace';
import type { FilmFacts } from './place-facts';
import { DURATION_MIN, onScreenS } from './scheduler';
import { speaksToTheBuyer } from './school-language';
import type { TellingShot, TellingStop } from './telling';
import { countWords } from './vo-pass';

/** As long as a told film runs, when nobody named its length. */
export const TOLD_SECONDS = 90;
/** As long as a still is ever held: a line that ran over what it was written for. */
export const TOLD_STILL_MAX_S = 8;
/** As long as a still is held in the script as it is asked for. */
export const TOLD_STILL_S = 5;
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

/** The pictures a film may play of each stop: three of a place, all of the community itself. */
const offered = <T extends TellingShot>(stops: readonly TellingStop<T>[]): number[] =>
  [...new Map(stops.map((stop) => [stop.id, stop])).values()].map((stop) =>
    stop.home ? stop.shots.length : Math.min(PLACE_PICTURES, stop.shots.length),
  );

/**
 * As long as a film runs: as its telling runs (`floor`), and longer while its
 * stops hold the pictures for it, to ninety seconds.
 */
export const toldSeconds = <T extends TellingShot>(
  floor: number,
  stops: readonly TellingStop<T>[],
): number =>
  Math.min(
    TOLD_SECONDS,
    Math.max(floor, Math.ceil(offered(stops).reduce((n, k) => n + k, 0) * PICTURE_S)),
  );

/**
 * Words that fit over this many pictures, or over these: a clip made before is
 * as long as it is. `still`: as long as one of them may be held.
 */
export const wordsOver = (
  pictures: number | ReadonlyArray<{ clip_s?: number }>,
  still: number = TOLD_STILL_S,
): number => {
  const held =
    typeof pictures === 'number'
      ? pictures * (still - TOUR_XFADE_S)
      : pictures.reduce((n, p) => n + (p.clip_s ?? still) - TOUR_XFADE_S, 0);
  return Math.floor((held - LINE_GAP_S) * WORDS_PER_SECOND);
};

export interface ToldStop<T extends TellingShot> extends TellingStop<T> {
  name: string;
  /** How far it is, as the film's label says it ("0.6 mi"): given to a guide, who may say it. */
  away?: string;
  /** What each picture shows, beside `shots`. */
  seen: readonly string[];
}

export interface ScriptAsk<T extends TellingShot> {
  name: string;
  city: string | null;
  state: string | null;
  /** `tellingVoice`: whose voice it is. */
  voice: string;
  /** `tellingBrief`: how it is told and what a line is. */
  brief: string;
  /** `mustKnow`: what the film must leave the viewer with. */
  mustKnow: string;
  /** Everyday chains nearby: a clause for them at most. */
  chains?: readonly string[];
  stops: readonly ToldStop<T>[];
  facts: FilmFacts;
  seconds: number;
  /** The year it is: a line that names it, or a later one, is soon old. */
  year: number;
  /** Schools near it that no picture shows: a buyer hears their names. */
  unseenSchools: readonly string[];
  /** How other films of its city begin and end: this one is not to sound like them. */
  others?: readonly string[];
  /** Where the community sits (`where-it-sits.ts`): said once, never shown. */
  where?: WhereItSits;
  /** The community's Facts (`own-facts.ts`): what six months of living there teaches. */
  own?: readonly OwnFact[];
  /**
   * Asked by the short prompt (`slimPrompt`): how it is told, in a sentence
   * (`tellingHint`). `brief` and `mustKnow` are then not sent.
   */
  slim?: string;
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

/**
 * Every fact of an ask by the id the prompt gives it: the neighborhood's
 * first, then each stop's in film order (`f1`…), and the community's Facts
 * (`c1`…).
 */
export function factsOf<T extends TellingShot>(
  ask: ScriptAsk<T>,
): {
  hood: ToldFact[];
  stops: ToldFact[][];
  byId: Map<string, ToldFact>;
} {
  let n = 0;
  const numbered = (f: { fact: string; source?: string }): ToldFact => ({
    id: `f${++n}`,
    fact: f.fact,
    ...(f.source ? { source: f.source } : {}),
  });
  const hood = ask.facts.neighborhood.map(numbered);
  const stops = ask.stops.map((s) =>
    s.home ? [] : (ask.facts.places[s.id]?.facts ?? []).map(numbered),
  );
  const own = (ask.own ?? []).map(
    (f, i): ToldFact => ({
      id: ownId(i),
      fact: `${f.line}. ${f.why}`,
      source: f.source,
      own: true,
      side: f.side,
    }),
  );
  return { hood, stops, byId: new Map([...hood, ...stops.flat(), ...own].map((f) => [f.id, f])) };
}

/**
 * Where a community sits, for whoever knows it by its address alone
 * (phase1356): research's sentence on what the city's name hides, and the
 * places it named farther out, with miles by road where we hold the place.
 */
export interface WhereItSits {
  sits: string;
  places: readonly { name: string; miles: number | null }[];
}

/**
 * Owner 2026-12-27, of films that never name anything past seven miles:
 * 「对于一个外州的人 是不是错过了一些重要的城市范围的介绍」, and of one sentence
 * added to a line (`/demos/research-v8-v1`) 「我觉得这个可以」. Said, not shown:
 * his ruling of August keeps a far town square out of the pictures.
 *
 * In the opening line and nowhere else: offered "or where the film leaves the
 * neighborhood", Fox Hills' script put it last, beside the chains. And asked
 * for a place or two, not allowed them: allowed, three scripts of three named
 * the county and no place ("…is in unincorporated southeast Cobb County");
 * asked, each said what town it is by ("…near Sandy Springs").
 */
export const whereBlock = (where: WhereItSits | undefined): string =>
  where
    ? `
WHERE IT SITS — the viewer may be moving from another state and knows this place by its address alone. Say it ONCE, in one sentence of the opening line: the county or the side of town, and one or two of the places below by name, the nearest first. The picture then is still one of the film's own, so describe none of them. Miles only as given here, rounded, with "about"; never minutes; nothing is nearer than another unless these miles say so.
  ${where.sits}
${where.places.map((p) => `  ${p.name}${p.miles === null ? '' : `: about ${p.miles} miles by road`}`).join('\n')}
`
    : '';

/** Every picture of the film by its id, the neighborhood's own once. */
function pictures<T extends TellingShot>(stops: readonly ToldStop<T>[]) {
  const ids = new Map<string, string>();
  for (const s of stops)
    for (const shot of s.shots)
      if (!ids.has(shot.photo_id)) ids.set(shot.photo_id, `p${ids.size + 1}`);
  return ids;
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
const unseenRule = (name: string): string =>
  `THERE IS NO PICTURE OF ${name.toUpperCase()} ITSELF, and the viewer must not be made to think there is. This goes before anything above about the gate, home or what the community keeps for itself.
- The film opens on STOP 1, a place near it: the first line starts from what is on screen and says where ${name} lies from there.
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

/** What holds for every line of a told film, whoever chose its pictures. */
export function houseRules(
  ask: Pick<ScriptAsk<TellingShot>, 'year' | 'chains' | 'unseenSchools'>,
): string {
  return `RULES
- The film plays for a year or more: nothing that expires. No "now closed for the season", no "this January", no "next year"; a thing that moved "has moved to" where it is. No year from ${ask.year} on: when a fact dates something that comes round every year, say when it comes round ("every October"), and only what holds each time.
- Only these facts. Do not round, merge, stretch or explain them. Two may share a line when one completes the other.
- NOT AN ADVERTISEMENT. A shop, a gym or a restaurant is in the film for what it was, who started it or what it is to the street, never for what it sells, its classes or how to book. If its facts say only that, leave it out.${ask.chains?.length ? ` Everyday stores are close by (${ask.chains.join(', ')}): one clause may say so where a line has room, or none.` : ''}
- A COMMUNITY TOO NEW TO HAVE A STORY: parcels, approvals, permits, a builder's announcements are paperwork, and nobody repeats paperwork. Never open or close on them. A plan is not a place: what was planned, proposed or zoned is not said to be there, and who "is building" it is old news by next year. Say plainly and kindly that the place is new, or tell the one thing about how it was laid out that a person living there would notice, and let the stories be the ones around it.
- An event is told by what happens on the day, never by its name alone.
- PEOPLE: name only who started, built or runs a thing. Never anyone who was ill, in need, helped, hurt or died, by name or as "one family", though a paper told it.
- Write "you" for the viewer. Never say who lives here or whom it suits: no families, couples, young, old, diverse.
- SCHOOLS: a school is told by its name and what the facts say of it: its building, its grades, what comes after it, which side it serves. How the years run is said in plain words ("kindergarten through fifth here, then sixth through eighth at Howard"), never "cluster", "feeder", "zone" or "serves". Never "your child", "will attend" or "assigned to", never how good it is.${ask.unseenSchools.length ? ` No picture shows ${ask.unseenSchools.join(', ')}: name ${ask.unseenSchools.length > 1 ? 'them' : 'it'} once, in the line about a school, as close by too, the schools in the order a child goes through them. That line may have ${wordsOver(1, TOLD_STILL_MAX_S)} words over one picture.` : ''}
- Never a floor plan: no square feet, no bedroom count, no plan's name, no builder's option.
- No price, no ranking, no safety, no religion, no "beloved", "vibrant", "nestled", "hidden gem", "boasts", "offers", "charm".
- The lines are read on screen too: years, "5K" and a bus route in figures (1883), minutes in words.
- Never "I", "me" or "we". No dash. No question. Do not name the city more than once.`;
}

export function scriptPrompt<T extends TellingShot>(
  ask: ScriptAsk<T>,
  /** The last try and what was wrong with it. */
  last?: { text: string; problems: readonly string[] },
): string {
  if (ask.slim) return slimPrompt(ask, last);
  const { hood, stops, words } = material(ask);
  const runs = Math.min(ask.seconds, words / WORDS_PER_SECOND + 5);
  const shown = filmPictures(runs);
  return `Write the voice-over for a film about ${ask.name}, a neighborhood of ${[ask.city, ask.state].filter(Boolean).join(', ')}. It is watched by someone who may buy a home there and has never been. ${ask.voice} Spoken English.

${ask.brief}
${ask.stops.some((s) => s.home || s.own) ? '' : `\n${unseenRule(ask.name)}\n`}
THE STOPS, in film order. Round brackets are pictures, by what they show; square brackets are facts you may use.

THE NEIGHBORHOOD AS A WHOLE — facts for the opening, the end, or wherever one belongs:
${hood}
${whereBlock(ask.where)}${ownRules(ask)}
${stops}

A BUYER MUST COME AWAY KNOWING, somewhere in the film and never as a list: ${ask.mustKnow}

THE FILM
- It runs ${ask.seconds} seconds at most: about ${words - 10} words in all, never over ${words}.
- IT IS A FILM OF PICTURES: about ${shown} of them, three to four and a half seconds each. The viewer wants to see what living here is like, so no good picture of a stop you keep is wasted, and a place worth seeing is not left out for want of a story.
- You may be offered more stops than the film can hold: the time is the only limit. Keep the ones that show most of what living here is like, as many as the time allows. Leave out a second of a kind before a first of another, a stop of which nothing true can be said, and anything beside the point. Never leave out the first or the last, nor the stop with the best story. The stops with something to tell get the long lines; one whose facts are thin gets a short line that says what it is and how near, and nine words can be a line. When there is little to say the lines are short and the film is short: nothing is padded, and no picture is there to fill time.
- One line a stop, one or two sentences. Vary the length.
- Each line plays over the pictures you name for it, in the order of its words: one to ${PLACE_PICTURES}, from its own stop, the first always — never more than ${PLACE_PICTURES} of one place. A line at the stop that is the neighborhood itself may play over as many of that stop's pictures as it has words for. When a sentence is about the streets, the houses or the porches, a picture of the neighborhood itself may carry it. No picture twice.
- A line over one picture has ${wordsOver(1)} words at most; over two, ${wordsOver(2)}; over three, ${wordsOver(3)}; over more, nine or ten words a picture. A line that wants more words wants more of its stop's pictures: name them.
- THE PICTURE MUST AGREE WITH THE WORDS. A picture of something else, a ball field while you speak of a trolley, is worse than one picture held longer. Something rebuilt, moved or replaced (see TRUE NOW) may still look the old way in the pictures: say where it is now, or leave the stop out.
${ask.stops.some((x) => x.away) ? `- ${MILES_RULE}\n` : ''}
${houseRules(ask)}

${others(ask.others)}OUTPUT — JSON only: {"turns_on": "what this place turns on, as you found it, in a few words", "lines": [{"stop": 1, "text": "...", "facts": ["f1"], "pictures": ["p1", "p2"]}], "left_out": [{"stop": 5, "why": "..."}]}${again(last)}`;
}

/** The last try and what to mend in it. */
const again = (last?: { text: string; problems: readonly string[] }): string =>
  last
    ? `

YOUR LAST TRY, and what is wrong with it. Keep what is good, word for word where you can; mend only this:
${last.problems.map((p) => `- ${p}`).join('\n')}

${last.text}`
    : '';

/** What the writer is given, as the prompt prints it, and the words there is room for. */
function material<T extends TellingShot>(ask: ScriptAsk<T>) {
  const ids = pictures(ask.stops);
  const known = factsOf(ask);
  const said = (f: ToldFact) => `  [${f.id}] ${f.fact}`;
  const stops = ask.stops
    .map((s, i) => {
      const notes = s.home ? undefined : ask.facts.places[s.id];
      return [
        `STOP ${i + 1} — ${s.home ? 'the neighborhood itself' : s.name}${s.away ? ` [${s.away}]` : ''}`,
        ...s.shots.map((shot, k) => `  (${ids.get(shot.photo_id)}) ${s.seen[k] ?? ''}`),
        ...(known.stops[i] ?? []).map(said),
        ...(notes?.warning ? [`  TRUE NOW: ${notes.warning}`] : []),
      ].join('\n');
    })
    .join('\n');
  return { hood: known.hood.map(said).join('\n'), stops, words: wordsRoom(ask) };
}

/** No more words than the pictures carry: a film is as long as its material. */
const wordsRoom = <T extends TellingShot>(ask: ScriptAsk<T>): number =>
  Math.min(
    Math.floor((ask.seconds - 5) * WORDS_PER_SECOND),
    offered(ask.stops).reduce((n, k) => n + wordsOver(k), 0),
  );

/** The pictures a film has room for: what its length plays, and no more than its stops offer. */
const pictureRoom = <T extends TellingShot>(ask: ScriptAsk<T>): number =>
  Math.min(
    filmPictures(Math.min(ask.seconds, wordsRoom(ask) / WORDS_PER_SECOND + 5)),
    offered(ask.stops).reduce((n, k) => n + k, 0),
  );
/**
 * The least of that room a script may name before it is sent back. Asked to
 * say nothing where nothing was worth saying, the short prompt's writer left
 * whole stops out: three in-town films of the ten tried came back with 11, 14
 * and 17 pictures where the films on show play 19, 20 and 23, against the
 * owner's own rule (2026-12-24: 「内容要丰富 有好的照片可以展示生活的 不要浪费」).
 * `fillLines` adds to what is named, so this is under the whole. Six tenths
 * until a walk of 19 pictures passed with 12.
 */
const PICTURES_LEAST = 0.75;

const OWN_HEAD = (name: string) =>
  `WHAT SIX MONTHS OF LIVING HERE TEACHES — from ${name}'s own pages, each held against its page. "+" is something a buyer is glad of, "−" something an owner lives with:`;

/** The community's Facts, and how a film told by the long prompt uses them. */
const ownRules = <T extends TellingShot>(ask: ScriptAsk<T>): string =>
  ask.own?.length
    ? `
${OWN_HEAD(ask.name)}
${renderOwnFacts(ask.own)}
THESE COME BEFORE ANY OTHER FACT OF THE COMMUNITY.
- The line over something the community has, its lake, its pool, its course, its gate, says what buying a home here gets you there, with its catch in the same line where one of these gives it.
- The opening rests on one of these wherever a picture of the community can carry it.
- A "−" is said once and plainly, as a neighbor would: not softened, not dwelt on.
- Its reach stays as written: "some homes", "one section", "members" are never widened to everyone.
- No amount of money: that a thing costs extra, never how much.
- One about fees, renting, pets or parking that no picture of the film can carry stays out: the page has it.
- Name each one a line rests on in "facts".
`
    : '';

/**
 * The short prompt (phase1347, tried beside the long one): what the film is
 * for, what may never be said, and the room the film has. Owner 2026-12-27:
 * 「告诉我有多少写死的规则是必须的 我们要控制质量 但是还要保持多样性 同时模型在
 * 不断加强 以后规则会成为瓶颈」. Of the long prompt's seventy-odd rules, what is
 * kept here is what no better writer makes untrue: the law and the licence,
 * what is so, the owner's own rulings on pictures and length, and how many
 * words a picture carries. How a film goes — its order of thought, where it
 * opens, what every film must mention — is the writer's.
 *
 * Tried without them on three communities, three rules came back: without
 * "the schools are named" two films of three left their schools out; without
 * "a fact over a picture that can carry it" a fee paid at the purchase was told
 * over tennis courts; and with nothing said of the end, one film ended on
 * hauling the trash to the gate. A fourth, later: a school "cluster".
 *
 * And one thing it had never said (owner 2026-12-27: 「版本必须要统一 intown到底
 * 差在哪里了？」): that the place itself is the lead. Main's prompt holds it in
 * what "a buyer must come away knowing"; without it three in-town films told
 * their neighborhood in 20 to 34 words where main's prompt gave it 64 to 86,
 * over half its pictures, and what was around it came out as before. An
 * in-town neighborhood has no pool to stand for it: it is its streets, its
 * houses and its year.
 */
function slimPrompt<T extends TellingShot>(
  ask: ScriptAsk<T>,
  last?: { text: string; problems: readonly string[] },
): string {
  const { hood, stops, words } = material(ask);
  // Eight tenths of the words until the unified try: fewer words made a shorter
  // film, not a quieter one (a picture is held as long as its words).
  const aim = words - 10;
  const shown = pictureRoom(ask);
  const unseen = !ask.stops.some((s) => s.home || s.own);
  return `Write the voice-over for a film about ${ask.name}, a neighborhood of ${[ask.city, ask.state].filter(Boolean).join(', ')}. It is watched on a phone by someone who may buy a home there and has never been. Spoken English, heard once; the same words are the subtitles.

WHAT THE FILM IS FOR
By its end the viewer wants to come and see it, can picture a week of their own here, and has learned a thing or two a neighbor would tell a friend before they bought. The pictures show the place. The voice tells what they cannot: what you can do here, what it is like when the thing on screen is in use, what sets this place apart from the next one down the road. What this place turns on is yours to find in the facts and the pictures, and it decides what gets the time.

${ask.voice} ${ask.slim}

WHAT YOU HAVE
The stops in film order. Round brackets are pictures, by what they show; square brackets are facts.

THE NEIGHBORHOOD AS A WHOLE:
${hood}
${whereBlock(ask.where)}${
  ask.own?.length
    ? `
${OWN_HEAD(ask.name)}
${renderOwnFacts(ask.own)}
These are the heart of the film, and most of what it tells of them is good.

THE GOOD AND THE NOT SO GOOD
The film is on the buyer's side. Most of what it tells is good, and it is fair: when it speaks of something that has a catch among the "−" (a gate only one section may use, a trail that closes at dusk), it says the catch with it: after the good, in the same line, with the way round it where the facts give one ("The dock is for members, but anyone may launch a kayak from the beach beside it"). A buyer told of the gate and not of who may use it has been misled. ${CATCH_LINES} such lines in the film at most, so choose which things to tell; the "−" listed first is the one that matters most to a buyer. Never one such line after another, never the first line or the last. What has no good thing on screen to belong to (a fee paid at the purchase, a fine, the dues, traffic, a rule on renting, pets, trash or parking) stays on the page under the film, where everything an owner lives with is in writing.
`
    : ''
}
${stops}

HOW TO WRITE IT
- The neighborhood itself is the lead and what is around it the support: its own pictures get the most room. Over them tell ${ask.own?.length ? 'what the "+" say first, then ' : ''}what its houses and streets are, what happens here through the year, how one gets about, as far as the facts go.
- Tell what the picture cannot show, about what is on screen as the words are said.
- Speak to "you" where it comes naturally: what living here lets you do.
- A fact is told over a picture that can carry it. One about the neighborhood as a whole is told over the neighborhood's own streets and houses.
- Understood at one hearing by someone who knows nothing here.
- No words for the sake of words. Where there is little to say of a stop, say little and let its pictures play: a place worth seeing is not left out for want of a story.
- Other people and the past earn their time only when they change what you see or do here today. How the place began is a sentence at most, and only where it explains what is on screen.

WHAT MAY NEVER BE SAID
- Anything the facts do not say. Nothing added, rounded up or stretched, and a fact's reach stays as written: "some homes", "one section", "members".
- Anything that will not be so in a year: a plan, what is coming, "now", "this year", a year from ${ask.year} on, an amount of money.
- Who lives here or whom it suits. Safety, religion, a price, a ranking.
- How good a school is, or that a home is "zoned" for or "assigned" to one, or what "your child" will do. A school is its name, its grades and the order a child goes through them, in plain words: no "cluster", no "feeder".${ask.unseenSchools.length ? ` No picture shows ${ask.unseenSchools.join(', ')}: ${ask.unseenSchools.length > 1 ? 'they are' : 'it is'} named once all the same, in the order a child goes through them, with the schools or over the neighborhood itself.` : ''}
- Anyone who was ill, in need, hurt or died. People are named for what they started, built or run.
- What a business sells, its hours or how to book it: this is not an advertisement.${ask.chains?.length ? ` The everyday stores close by (${ask.chains.join(', ')}) may be said in a clause.` : ''}
- "I" or "we": the voice does not claim to live here.${unseen ? `\n${unseenRule(ask.name)}` : ''}

THE FILM'S ROOM
- ${ask.seconds} seconds at most. About ${aim} words of speech, never over ${words}; the rest is pictures and music.
- A line is a thought of one or two sentences. The line at the neighborhood itself is the exception: it may run to four or five sentences, one for each thing worth telling of the place, over as many of its pictures. It plays over the pictures you name for it, in the order of its words, and it may take in one stop or several that belong to one thought. The lines follow the order of the stops, and the first stop opens the film, on something a buyer is glad of: as a rule one of the "+", what you can do here and not next door.
- Pictures: about ${shown} in the film, for it is a film of pictures: the viewer came to see what living here is like. At most ${PLACE_PICTURES} of any one place, as many of the neighborhood itself as it has words for, none twice. A good picture of a stop you keep is not wasted.
- A picture carries about ${wordsOver(1)} words. With fewer it plays on without them; a line of more names more pictures.
- The picture agrees with the words: never one place's name over a picture of another. Where TRUE NOW says a thing has moved or been rebuilt, say where it is now or leave it out.
- The schools among the stops are named, in the order a child goes through them; one line may take them all in.
- The film ends on something of this place a buyer is glad of: never on a fee, a chore or a list of names.
- Years and route numbers in figures, the rest in words.${ask.stops.some((x) => x.away) ? ' Miles in square brackets after a name may be said, the way a person would.' : ''}

${others(ask.others)}OUTPUT — JSON only: {"turns_on": "what this place turns on, as you found it, in a few words", "lines": [{"stops": [1], "text": "...", "facts": ["c1", "f3"], "pictures": ["p1", "p2"]}], "left_out": [{"stop": 5, "why": "..."}]}${again(last)}`;
}

const scriptSchema = z.object({
  turns_on: z.string().optional(),
  lines: z
    .array(
      z.object({
        stop: z.number().int().optional(),
        /** The short prompt's: the stops one thought takes in. */
        stops: z.array(z.number().int()).optional(),
        /** May be empty: pictures the writer left to be looked at (`readScript`). */
        text: z.string(),
        pictures: z.array(z.string()).default([]),
        facts: z.array(z.string()).default([]),
      }),
    )
    .min(1),
});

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
export interface ToldScript<T> {
  lines: ToldLine<T>[];
  /** What the writer is asked to mend; what is left at the last try is noted on the plan. */
  problems: string[];
  /** What the writer found the place turns on, in its words. */
  theme?: string;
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
function unbalanced<T>(lines: readonly ToldLine<T>[]): string[] {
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
      out.push(`stops ${line.stop} and ${lines[i + 1]?.stop} tell a catch one after another`);
  });
  return out;
}

/** The script as answered, its pictures found; null when it was no script. */
export function readScript<T extends TellingShot>(
  text: string,
  ask: ScriptAsk<T>,
): ToldScript<T> | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  } catch {
    console.warn(`[told] an answer that is no JSON: ${text.slice(0, 200)}`);
    return null;
  }
  const parsed = scriptSchema.safeParse(raw);
  if (!parsed.success) {
    console.warn(
      `[told] an answer of another shape: ${parsed.error.issues[0]?.path.join('.')} ${parsed.error.issues[0]?.message}`,
    );
    return null;
  }

  const byId = new Map([...pictures(ask.stops)].map(([photo, id]) => [id, photo]));
  const all = ask.stops.flatMap((s) => s.shots);
  const home = new Set(
    ask.stops.filter((s) => s.home).flatMap((s) => s.shots.map((x) => x.photo_id)),
  );
  const unseen = !ask.stops.some((s) => s.home || s.own);
  const used = new Set<string>();
  const problems: string[] = [];
  const lines: ToldLine<T>[] = [];
  const known = factsOf(ask).byId;
  // Each stop is told once, by the first line that names it.
  const taken = new Set<number>();
  const asked = parsed.data.lines
    .map((line) => ({
      ...line,
      at: [
        ...new Set(line.stops?.length ? line.stops : line.stop === undefined ? [] : [line.stop]),
      ].sort((a, b) => a - b),
    }))
    .sort((a, b) => (a.at[0] ?? 0) - (b.at[0] ?? 0));
  for (const line of asked) {
    // The stops one thought takes in: one, or with the short prompt several.
    const at = line.at.filter((n) => ask.stops[n - 1] && !taken.has(n));
    const first = at[0];
    const stop = first === undefined ? undefined : ask.stops[first - 1];
    if (first === undefined || !stop) continue;
    const told = at.map((n) => ask.stops[n - 1] as ToldStop<T>);
    // A line with no words: told to let a stop's pictures play, the short
    // prompt's writer names them with nothing to say, and until this was read a
    // whole script was refused for it (Crestmont, three tries of three, twice).
    // They play under the line before, three of a place at most.
    if (!line.text.trim()) {
      const before = lines.at(-1);
      if (!before) continue;
      const seen = new Map<string, number>();
      for (const p of line.pictures) {
        const id = byId.get(p);
        const place = told.find((s) => s.shots.some((x) => x.photo_id === id));
        const shot = place?.shots.find((x) => x.photo_id === id);
        if (!id || !place || !shot || used.has(id)) continue;
        const n = seen.get(place.id) ?? 0;
        if (!place.home && n >= PLACE_PICTURES) continue;
        seen.set(place.id, n + 1);
        used.add(id);
        before.shots.push(shot);
      }
      for (const n of at) taken.add(n);
      continue;
    }
    const heardOf = line.text
      .trim()
      .split(/(?<=[.!?])\s+/)
      .filter((sentence) => !speaksToTheBuyer(sentence));
    if (heardOf.join(' ') !== line.text.trim()) {
      problems.push(`stop ${first} promises the listener a school: speak of the school instead`);
    }
    const kept = heardOf.filter((sentence) => !unseen || !claimsItsOwn(sentence, ask.name));
    if (kept.length < heardOf.length) {
      problems.push(
        `stop ${first} tells of ${ask.name}'s own over a picture of another place: leave that out`,
      );
    }
    const said = kept.join(' ');
    if (!said) continue;
    const own = new Set(told.flatMap((s) => s.shots.map((x) => x.photo_id)));
    const free = (id: string | undefined) => !!id && !used.has(id);
    // Three of a place at most, however many places a line takes in.
    const placeOf = new Map(told.flatMap((s) => s.shots.map((x) => [x.photo_id, s] as const)));
    const count = new Map<string, number>();
    const room = (id: string): boolean => {
      const place = placeOf.get(id);
      if (!place || place.home) return true;
      const n = count.get(place.id) ?? 0;
      if (n >= PLACE_PICTURES) return false;
      count.set(place.id, n + 1);
      return true;
    };
    const fit = line.pictures
      .map((p) => byId.get(p))
      .filter((id): id is string => free(id) && (own.has(id as string) || home.has(id as string)));
    const named =
      told.length === 1 ? fit.slice(0, stop.home ? undefined : PLACE_PICTURES) : fit.filter(room);
    // The first is the place's own, and a line too long for its pictures takes more of them.
    const spare = told
      .flatMap((s) => s.shots.map((x) => x.photo_id))
      .filter((id) => free(id) && !named.includes(id));
    if (!own.has(named[0] ?? '') && spare[0]) named.unshift(spare.shift() as string);
    // The line that names the schools no picture shows has names to get through.
    const names = ask.unseenSchools.some((school) =>
      said.toLowerCase().includes(school.toLowerCase().replace(/\s+school$/, '')),
    );
    const over = () =>
      wordsOver(
        named.map((id) => all.find((s) => s.photo_id === id) as { clip_s?: number }),
        names ? TOLD_STILL_MAX_S : TOLD_STILL_S,
      );
    while (countWords(said) > over() && spare.length) {
      const next =
        told.length > 1
          ? spare.findIndex(room)
          : stop.home || named.length < PLACE_PICTURES
            ? 0
            : -1;
      if (next < 0) break;
      named.push(...spare.splice(next, 1));
    }
    if (!own.has(named[0] ?? '')) {
      problems.push(`stop ${first} has no picture of its own left`);
      continue;
    }
    if (countWords(said) > over()) {
      problems.push(
        `stop ${first} has ${countWords(said)} words over ${named.length} picture(s): ${over()} at most`,
      );
    }
    // A district's word for its schools, which a buyer has to look up: it came back
    // in two scripts of sixteen once the short prompt no longer forbade it.
    const jargon = ask.slim ? said.match(/\b(cluster|feeder)\b/i)?.[0] : undefined;
    if (jargon) problems.push(`stop ${first} says "${jargon}": say which school comes after which`);
    const dated = said.match(/\b20\d\d\b/g)?.find((y) => Number(y) >= ask.year);
    if (dated) problems.push(`stop ${first} says ${dated}: the film is watched after it`);
    const rests = line.facts.flatMap((id) => known.get(id) ?? []);
    // A Fact told of everyone that its page says of some (`own-facts.ts`).
    for (const fact of rests) {
      const i = fact.own ? Number(fact.id.slice(1)) - 1 : -1;
      const reach = ask.own?.[i] ? widened(said, ask.own[i]) : null;
      if (reach)
        problems.push(`stop ${first} tells [${fact.id}] of everyone: it is so for ${reach}`);
    }
    for (const id of named) used.add(id);
    for (const n of at) taken.add(n);
    const shown = told.flatMap((s) => s.shots);
    lines.push({
      stop: first,
      text: said,
      shots: named.map(
        (id) => shown.find((s) => s.photo_id === id) ?? all.find((s) => s.photo_id === id),
      ) as T[],
      ...(rests.length ? { facts: rests } : {}),
    });
  }
  if (lines.length === 0) {
    console.warn(`[told] a script with no line that stands: ${problems.join('; ')}`);
    return null;
  }
  if (!taken.has(1)) problems.push('the first stop is left out');
  // Where the film ends is the short prompt's writer's own.
  if (!ask.slim && !taken.has(ask.stops.length)) problems.push('the last stop is left out');
  if (ask.slim) problems.push(...unbalanced(lines));
  const named = lines.reduce((n, l) => n + l.shots.length, 0);
  if (ask.slim && named < Math.floor(pictureRoom(ask) * PICTURES_LEAST)) {
    // Where the room is: the neighborhood's own pictures first.
    const home = ask.stops.find((stop) => stop.home);
    const spare = home?.shots.filter((x) => !used.has(x.photo_id)).length ?? 0;
    problems.push(
      `the film shows ${named} pictures and has room for about ${pictureRoom(ask)}: ${
        spare > 1
          ? `${spare} pictures of the neighborhood itself are unused — its line may be four or five sentences, so tell more of the place over more of them; and `
          : ''
      }a place worth seeing is not left out for want of a story — keep it, under a short line or the line before`,
    );
  }
  const heard = lines.map((l) => l.text.toLowerCase()).join(' ');
  for (const school of ask.unseenSchools) {
    const name = school.toLowerCase().replace(/\s+school$/, '');
    if (!heard.includes(name)) problems.push(`${school} is not named`);
  }
  const seconds = onScreenS(toldShots(lines).map((s) => s.duration_s));
  if (seconds > ask.seconds) {
    problems.push(
      `it runs ${seconds} seconds, ${ask.seconds} at most: leave out the weakest stop or two, do not shorten the others`,
    );
  }
  return { lines, problems, ...(parsed.data.turns_on ? { theme: parsed.data.turns_on } : {}) };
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
