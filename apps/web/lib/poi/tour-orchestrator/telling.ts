/**
 * How a community's film is told (phase1153, phase1175). PURE.
 *
 * Owner 2026-12-22: 「新的台词写得生动 有温度 旧的直接干练 各有利弊 我想要的是多元化
 * 的台词而不是一成不变的」.
 *
 *  - `neighbor`     warm: the way a neighbor shows a friend around
 *  - `guide`        brisk: what is here, in order, a fact a place
 *  - `one-story`    a guide who stops once, for the one thing most worth knowing
 *
 * An in-town neighborhood had three of its own (phase1139): a Saturday, the
 * first month, a walk. Each was an order of the pictures, and the films on show
 * have theirs put together by kind: 「统一 全部和在线的统一」 (2026-12-28). What it
 * keeps of its own is what it shows: what can be reached on foot.
 *
 * What a film is ABOUT is not on any list here (「主题是素材决定的 不要写死」): the
 * writer finds it in the facts and the pictures and says what it found
 * (`turns_on`, kept with the plan).
 */

export const TELLINGS = ['neighbor', 'guide', 'one-story'] as const;
export type Telling = (typeof TELLINGS)[number];

/** The telling named on a run, or null. */
export function namedTelling(stepResults: unknown): Telling | null {
  const key = (stepResults as { telling?: { key?: unknown } } | null)?.telling?.key;
  return TELLINGS.find((t) => t === key) ?? null;
}

/** About half an hour's walk: what an in-town neighborhood's film may show. */
export const TELLING_REACH_M = 2575;
/**
 * How many of its ranked places a told film is offered: as many as it takes
 * for their pictures to come to `want`, and all of them when they never do.
 * No count of places is a rule (owner 2026-12-24: 「不要规定这个上线没意义 只有
 * 总时长上线 内容动态调整 既不能错失好的内容 也不能滥竽充数」) — it was eleven,
 * then sixteen. `picturesWith(n)`: the pictures the first `n` would bring.
 */
export function tellingPlaces(
  places: number,
  picturesWith: (n: number) => number,
  want: number,
): number {
  for (let n = 1; n < places; n++) if (picturesWith(n) >= want) return n;
  return places;
}
/** "The neighborhood itself": three places at least must be this near. */
export const TELLING_NEAR_M = 805;
export const TELLING_MIN_NEAR = 3;

/**
 * Words of a listing's own amenity: a back yard's pool, a condo's lounge. In an
 * in-town neighborhood no gallery's pool is the neighborhood's — Virginia-
 * Highland's first plan said it had one, and a clubhouse (phase1139).
 */
const PRIVATE_AMENITY =
  /\b(pools?|hot tub|spa|club ?house|clubroom|lounge|gym|fitness|sauna|backyards?|patio|rooftop|courtyard|lobby)\b/i;
export const isPrivateAmenity = (description: string | undefined): boolean =>
  PRIVATE_AMENITY.test(description ?? '');

/** An apartment or condo complex that carries the neighborhood's name is not the neighborhood. */
export const isComplex = (types: readonly (string | null | undefined)[]): boolean =>
  types.some((t) => /^(apartment|condominium|housing)_(building|complex)$/.test(t ?? ''));

/** The id of the stop that is the neighborhood itself. */
export const HOME = 'home';

export interface TellingShot {
  photo_id: string;
  poi_id?: string | null;
  poi_name?: string | null;
  bucket?: string | null;
  /** Set here on the neighborhood's own pictures: they share a line. */
  home?: boolean;
}

/** A place the film stops at, with every picture there is of it. */
export interface TellingStop<T> {
  /** The poi, or `home`: the neighborhood itself. */
  id: string;
  home: boolean;
  /** The community's own pool, lake or clubhouse: told from what is known of the community. */
  own?: boolean;
  shots: T[];
}

/** The community as a whole, not one thing it has: its gate, its houses, its lawns. */
const WHOLE = /\b(Entrance|Neighborhood|Amenities|Green Space)$|^Near /;
export const isWhole = (label: string): boolean => WHOLE.test(label);

/**
 * A film's places, each with its pictures: the community itself, each thing it
 * has in the cut's order, then the places around it, the nearest first.
 * `out`: how far out a place is.
 */
export function tellingStops<T extends TellingShot>(
  shots: readonly T[],
  out: (poiId: string) => number | null,
): TellingStop<T>[] {
  const home: TellingStop<T> = { id: HOME, home: true, shots: [] };
  const own = new Map<string, TellingStop<T>>();
  const around = new Map<string, TellingStop<T>>();
  for (const s of shots) {
    const name = s.poi_name ?? '';
    if (s.bucket === 'amenities' && WHOLE.test(name)) {
      home.shots.push({ ...s, home: true });
      continue;
    }
    const [at, id] = s.bucket === 'amenities' ? [own, `own:${name}`] : [around, s.poi_id ?? ''];
    const stop = at.get(id) ?? { id, home: false, ...(at === own ? { own: true } : {}), shots: [] };
    stop.shots.push(s);
    at.set(id, stop);
  }
  const far = (s: TellingStop<T>) => out(s.id) ?? Number.POSITIVE_INFINITY;
  return [
    ...(home.shots.length ? [home] : []),
    ...own.values(),
    ...[...around.values()].sort((a, b) => far(a) - far(b)),
  ];
}

const GUIDE =
  'It is told by A GUIDE, plainly and in order: in at the gate, what the community keeps for itself, the schools, then what is around it, the nearest first. Short sentences. The opening names the place and the one thing it turns on, which you find in the facts and the pictures, whatever it is here. No scene-setting, nobody walking about, no thread, no return at the end: the last line is about the last place and stops.';

/** How each telling goes, for whoever writes a line of it. */
const HOW_TOLD: Record<Telling, string> = {
  neighbor:
    'It is told by A NEIGHBOR SHOWING YOU AROUND, in this order: in at the gate, through what the community keeps for itself, out to what is near, and home again. Find the one thing that makes this place itself and not the next subdivision down the road; say it in the first line or two, and let the last line come back to it, meaning more than it did. The pool, the courts and the playground are on screen: speak of one only when there is something to tell about it.',
  guide: GUIDE,
  'one-story': `${GUIDE.replace('A GUIDE,', 'A GUIDE WHO STOPS ONCE,')}
But one line, about the middle of the film, is THE STORY: the best thing in the facts, told like something you know, with its human end, and given room. It is the longest line of the film and the only one told that way.`,
};

/** Whose voice it is. */
const WARM = 'One voice, warm and dry, a neighbor who has been here ten years and is good company.';
const BRISK =
  'One voice, brisk and exact: someone who has shown this place a hundred times and wastes no word.';
export const tellingVoice = (telling: Telling): string =>
  telling === 'guide'
    ? BRISK
    : telling === 'one-story'
      ? `${BRISK} It slows down once, for the story.`
      : WARM;

/** How each telling goes, for a told film's prompt (`retellPrompt`): what kind of telling it is, and no more. */
const HINT: Record<Telling, string> = {
  neighbor: 'It is told the way a neighbor shows a friend around.',
  guide: 'It is told the way a guide shows a place: what is here, in order.',
  'one-story':
    'It is told the way a guide shows a place, but for one thing: what is most worth knowing here gets room, and is told like something you know.',
};
export const tellingHint = (telling: Telling): string => HINT[telling];

/** What a line is, when the film is told as a story. */
const STORY_LINES = `WHAT IS WRONG WITH THE USUAL VOICE-OVER: it says what the picture already shows ("You walk past the playground"). The viewer can see. They came to be told.

SO, EVERY LINE:
1. starts from what is on screen — a word is enough: "this porch", "that lot", "in here" — so the picture and the voice belong together;
2. then tells the one thing about it the picture cannot show, from the facts below. One fact a line, told like something you know, not read out. Give it its human end: not "opened 2018" but what it took, or what it changed for the street.
   CLEAR BEFORE CLEVER: heard once, by someone who knows nothing here, it must be understood. Say what the thing is or was before saying anything about it ("This was a children's hospital"). No riddles, no in-jokes;
3. hands on to the next where it honestly can: the same people, the same Saturday, what used to be next door. Two or three real threads through the film are worth more than ten facts.`;

/** And when a guide tells it. */
const GUIDE_LINES = `WHAT A GUIDE'S LINE IS: it names what is on screen and says the one useful thing about it. Where the facts below have something, that, in a clause ("The pool is home to a swim team that takes anyone from five to eighteen"); where they have nothing, what the thing is for, or how far it is. The viewer is deciding where to live: what is here, which schools, where the groceries come from.
A line that only describes the picture ("lounge chairs line the deck") is not a line, and an adjective does not do a fact's work. Nine words can be a whole line.`;

/** What a line is, in this telling. */
export const lineRules = (telling: Telling): string =>
  telling === 'guide'
    ? GUIDE_LINES
    : telling === 'one-story'
      ? `${GUIDE_LINES}\nTHE ONE STORY is the exception: told like something you know, not read out, with what it took or what it changed, clear at one hearing.`
      : STORY_LINES;

/** How the film is told, for a line written by itself (`runNarration`). */
export const tellingBrief = (telling: Telling): string =>
  `${HOW_TOLD[telling]}\n\n${lineRules(telling)}`;

/** What the search is asked to find out about the place as a whole. */
export const aboutPlace = (inTown: boolean): string =>
  inTown
    ? 'Four to six for the neighborhood: how it began, what its houses are, its one big day of the year, how the school years go, how one gets downtown.'
    : "Six to ten for the community itself, and these matter most: what the land was before, who built it and when; what its name comes from; what is unusual in how it was laid out; what its own lake, pool, clubhouse, courts or trails are to the people who use them (a swim team, a garden, a concert series, a work day) and who looks after them; what happens here every year and what that day is like; how one gets to work from here. Its association's or club's own site, its newsletter, the builder, the county and the local paper know.";

/** What the film must leave the viewer with. */
export const mustKnow = (telling: Telling): string =>
  telling === 'neighbor'
    ? 'what was here before and how the place began; what its houses are; what people do together here, and when; how the school years run.'
    : 'what the community keeps for itself; its schools by name, and how the years run; where the everyday errands are; and, where the facts say, how it began.';

/** As long as a film told this way runs, when nobody named its length. */
export const tellingSeconds = (telling: Telling): number =>
  telling === 'guide' ? 65 : telling === 'one-story' ? 80 : 90;

const fewest = <K extends string>(fits: readonly K[], used: Readonly<Record<string, number>>): K =>
  [...fits].sort((a, b) => (used[a] ?? 0) - (used[b] ?? 0))[0] as K;
const usedSay = (fits: readonly string[], used: Readonly<Record<string, number>>) =>
  fits.length > 1
    ? `; in this city so far ${fits.map((k) => `${k} ${used[k] ?? 0}`).join(', ')}`
    : '';

/**
 * How a community with its own act is told, from what was found out about it:
 * much to tell, a neighbor tells it; a thing or two, a guide stops once; little,
 * a guide. A place with a great deal of its own may be guided however much
 * there is to tell. Of the ways that fit, the one its city's films use least.
 * A neighbor walks in at the gate, so a community no picture shows has a guide.
 */
export function tellingForCommunity(of: {
  /** Checked facts about the community itself that are history, people or what happens there. */
  stories: number;
  /** Things of its own the film shows: the pool, the lake, the courts. */
  own: number;
  /** No picture of the community itself: the film is of what is around it. */
  unseen?: boolean;
  /** Films of the same city by telling. */
  used: Readonly<Record<string, number>>;
}): { key: Telling; why: string } {
  const fits: Telling[] =
    of.stories >= 4 && !of.unseen
      ? ['neighbor', 'one-story', ...(of.own >= 6 ? (['guide'] as const) : [])]
      : of.stories >= 1
        ? ['one-story', 'guide']
        : ['guide'];
  return {
    key: fewest(fits, of.used),
    why: `${of.stories} thing(s) to tell of the community itself, ${of.unseen ? 'no picture of it' : `${of.own} of its own on screen`}${usedSay(fits, of.used)}`,
  };
}
