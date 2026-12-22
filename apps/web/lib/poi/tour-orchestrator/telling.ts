/**
 * How an in-town neighborhood's film is told (phase1138). PURE.
 *
 * Owner 2026-12-22, on a neighborhood with no pool and no clubhouse: 「可以换
 * 一种叙事方式 比如 what a day looks like? what a life experience looks like?」 —
 * the ways were drawn on `/demos/neighborhood-stories-v1`, and each of the
 * first three films takes one. A community with a gate and a pool keeps
 * `story.ts`: its own act first, then what is around it.
 *
 *  - `saturday`     one day, morning to night, by the light in the pictures
 *  - `first-month`  from a stranger's first walk to knowing the way
 *  - `on-foot`      outward from the middle, each place by its minutes on foot
 *
 * Named per film (`pnpm tour <slug> --telling on-foot`), kept on the run as
 * `step_results.telling`. It decides three things: the places come from
 * walking distance only, the order they play in, and what the lines are about
 * — a line a place, not a line a kind of place.
 */

export const TELLINGS = ['saturday', 'first-month', 'on-foot'] as const;
export type Telling = (typeof TELLINGS)[number];

/** The telling named on a run, or null. */
export function namedTelling(stepResults: unknown): Telling | null {
  const key = (stepResults as { telling?: { key?: unknown } } | null)?.telling?.key;
  return TELLINGS.find((t) => t === key) ?? null;
}

/** About half an hour's walk: what a film told on foot may show. */
export const TELLING_REACH_M = 2575;
/** Places such a film is cut from: a line each. */
export const TELLING_PLACES = 11;
/** "The neighborhood itself": three places at least must be this near. */
export const TELLING_NEAR_M = 805;
export const TELLING_MIN_NEAR = 3;

/**
 * Words of a listing's own amenity: a back yard's pool, a condo's lounge. In an
 * in-town neighborhood no gallery's pool is the neighborhood's — Virginia-
 * Highland's first plan said it had one, and a clubhouse (phase1138).
 */
const PRIVATE_AMENITY =
  /\b(pools?|hot tub|spa|club ?house|clubroom|lounge|gym|fitness|sauna|backyards?|patio|rooftop|courtyard|lobby)\b/i;
export const isPrivateAmenity = (description: string | undefined): boolean =>
  PRIVATE_AMENITY.test(description ?? '');

/** An apartment or condo complex that carries the neighborhood's name is not the neighborhood. */
export const isComplex = (types: readonly (string | null | undefined)[]): boolean =>
  types.some((t) => /^(apartment|condominium|housing)_(building|complex)$/.test(t ?? ''));

/** The hour a kind of place belongs to, when its picture is plain daylight. */
const HOUR: Record<string, number> = {
  fitness: 26,
  daily_errands: 34,
  schools: 38,
  outdoor: 42,
  kids: 46,
  civic: 52,
  shopping: 56,
  pets: 60,
  dining: 68,
  nightlife: 95,
};
const MORNING = /\b(coffee|caf[eé]|bakery|farmers market|bread|doughnuts?|bagels?)\b/i;
/** The Curator's reading of a picture that shows no particular hour. */
const PLAIN_DAY = 50;
const DUSK = 75;

const NO_ENDING = new Set(['fitness', 'daily_errands', 'schools', 'healthcare', 'transit']);

/** Shots the neighborhood's own streets open on; one more may close the film. */
const HOME_SHOTS = 3;
const SCHOOL_SHOTS = 1;
const PLACE_SHOTS = 2;

export interface TellingShot {
  photo_id: string;
  poi_id?: string | null;
  poi_name?: string | null;
  bucket?: string | null;
  /** Set here on the neighborhood's own pictures: they share a line. */
  home?: boolean;
}

/**
 * The cut in the telling's order, a place at a time.
 *
 * The neighborhood's own pictures — its streets, its sign, the view over its
 * roofs — are one place, "home", and open the film. A month ends at home
 * again; a day does when home has a picture after dark; a walk ends at its
 * farthest place.
 */
export function arrangeTelling<T extends TellingShot>(
  shots: readonly T[],
  telling: Telling,
  of: {
    /** How far out a place is, in any one unit: minutes on foot for a walk. 0 is home. */
    out: (poiId: string) => number | null;
    /** 0 dawn … 100 night, the Curator's reading of the picture. */
    time: (photoId: string) => number | null;
  },
): T[] {
  const time = (s: T) => of.time(s.photo_id) ?? PLAIN_DAY;
  const blocks = new Map<string, T[]>();
  for (const s of shots) {
    const id = s.poi_id ?? s.photo_id;
    const key = of.out(id) === 0 ? 'home' : id;
    blocks.set(key, [...(blocks.get(key) ?? []), s]);
  }
  const all = (blocks.get('home') ?? []).map((s) => ({ ...s, home: true }));
  blocks.delete('home');
  const hour = (s: T) => {
    const t = time(s);
    if (t !== PLAIN_DAY) return t;
    return MORNING.test(s.poi_name ?? '') ? 22 : (HOUR[s.bucket ?? ''] ?? PLAIN_DAY);
  };
  const places = [...blocks.entries()].map(([id, own], i) => ({
    i,
    out: of.out(id) ?? Number.POSITIVE_INFINITY,
    hour: Math.min(...own.map(hour)),
    shots: [...own]
      .sort((a, b) => time(a) - time(b))
      .slice(0, own[0]?.bucket === 'schools' ? SCHOOL_SHOTS : PLACE_SHOTS),
  }));
  places.sort((a, b) =>
    telling === 'saturday'
      ? a.hour - b.hour || a.out - b.out || a.i - b.i
      : a.out - b.out || a.i - b.i,
  );
  // A walk that ends at a gym or a school's gate has no ending.
  if (telling === 'on-foot') {
    while (places.length > 3 && NO_ENDING.has(places.at(-1)?.shots[0]?.bucket ?? '')) places.pop();
  }
  const middle = places.flatMap((p) => p.shots);
  if (all.length < 2 || telling === 'on-foot') return [...all.slice(0, HOME_SHOTS), ...middle];
  const byTime = [...all].sort((a, b) => time(a) - time(b));
  const close =
    telling === 'first-month' || time(byTime.at(-1) as T) >= DUSK ? byTime.at(-1) : undefined;
  return [
    ...all.filter((s) => s !== close).slice(0, HOME_SHOTS),
    ...middle,
    ...(close ? [close] : []),
  ];
}

const SHARED = `A LINE A PLACE. Each section is one place, and its line is about being there —
what you do, what you hear, what is on the table — not about what the place
offers. Short, plain sentences; present tense; "you".
"known for" under a place is what the research found there: use it where it
makes the line particular, and never add to it. Do not describe the picture —
the viewer sees it. No distances, no counts of places, no list of names.
THE VOICE, from another neighborhood's film (never reuse a line):
  "The boxes can wait. Walk down to the park and sit for a minute."
  "You learn the parks. McKoy has the ramp."
  "Somebody says Eddie's Attic. You stay for the second set."
  "Then a neon sign, and a flight of stairs."
Never say who lives here, and never speak as if someone already does: "you" is
the person watching. A school is named and passed, nothing more, and always in
a full sentence, never a bare list: "You pass the high school; the elementary
and the middle are close too."`;

/** What the narrator is told: `ctx.story` of the prompt. */
export function tellingBrief(
  telling: Telling,
  name: string,
  /** For a walk, in the order the film passes them. */
  walk: ReadonlyArray<{ name: string; minutes: number }> = [],
): string {
  if (telling === 'saturday') {
    return `THE STORY IS ONE SATURDAY IN ${name.toUpperCase()}, morning to night, in the order the
pictures come. Let the day move: the light, the hour in words ("by nine",
"mid-afternoon", "after dark") — an hour only when it cannot be wrong; never an
opening time. The first line starts the morning. The last line ends the day,
and if it is back where the film began, say so quietly.
${SHARED}`;
  }
  if (telling === 'first-month') {
    return `THE STORY IS THE FIRST MONTH IN ${name.toUpperCase()}: from the day the boxes arrive to
knowing the way without a map. The lines count forward — day one, day two, the
first Saturday, the second week, by the third week — and the places come in the
order you would find them, the nearest first. You begin as a stranger and end
at home. The first line is day one. The last line is a month in: say what has
changed in one small, true thing, not a conclusion.
${SHARED}`;
  }
  return `THE STORY IS WHAT YOU REACH ON FOOT FROM THE MIDDLE OF ${name.toUpperCase()}. The film walks
outward and the minutes climb. The first line says to leave the car. Give each
place its walking minutes, in words, in as many ways as there are places ("One
minute:", "Seven:", "The next one takes twenty-two"). In this film the
minutes ARE the story: the rules that ration distance do not apply, nor does
"no distances" below. Say minutes only, never miles, and only these:
${walk.map((w) => `  · ${w.name}: ${w.minutes} min`).join('\n')}
Each figure is counted from the start, not from the place before: never
"another twenty-one minutes". Two places with one figure: "Twenty-one again".
The last line is the farthest place. End on being there, not on a summary.
${SHARED}`;
}
