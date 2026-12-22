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

interface Shot {
  photo_id: string;
  poi_id?: string | null;
}

/**
 * The cut in the telling's order, a place at a time.
 *
 * A day and a month end where they began: when the first place has a second
 * picture, its latest one (a park at night) closes the film. A walk does not —
 * it ends at its farthest place.
 */
export function arrangeTelling<T extends Shot>(
  shots: readonly T[],
  telling: Telling,
  of: {
    metres: (poiId: string) => number | null;
    /** 0 dawn … 100 night, the Curator's reading of the picture. */
    time: (photoId: string) => number | null;
  },
): T[] {
  const time = (s: T) => of.time(s.photo_id) ?? 50;
  const blocks = new Map<string, T[]>();
  for (const s of shots) {
    const key = s.poi_id ?? s.photo_id;
    blocks.set(key, [...(blocks.get(key) ?? []), s]);
  }
  const places = [...blocks.entries()].map(([id, own], i) => ({
    i,
    metres: of.metres(id) ?? Number.POSITIVE_INFINITY,
    shots: [...own].sort((a, b) => time(a) - time(b)),
  }));
  const start = (p: (typeof places)[number]) => time(p.shots[0] as T);
  places.sort((a, b) =>
    telling === 'saturday'
      ? start(a) - start(b) || a.metres - b.metres || a.i - b.i
      : a.metres - b.metres || a.i - b.i,
  );
  if (telling !== 'on-foot' && places.length > 2) {
    // A day opens on the nearest place seen by daylight, not on whichever
    // picture was taken earliest.
    if (telling === 'saturday') {
      const near = [...places]
        .filter((p) => start(p) <= 60)
        .sort((a, b) => a.metres - b.metres || a.i - b.i)[0];
      if (near) places.splice(0, places.length, near, ...places.filter((p) => p !== near));
    }
    const first = places[0];
    if (first && first.shots.length > 1) {
      const last = first.shots.pop() as T;
      return [...places.flatMap((p) => p.shots), last];
    }
  }
  return places.flatMap((p) => p.shots);
}

const SHARED = `A LINE A PLACE. Each section is one place, and its line is about being there —
what you do, what you hear, what is on the table — not about what the place
offers. Short, plain sentences; present tense; "you".
"known for" under a place is what the research found there: use it where it
makes the line particular, and never add to it.
Never say who lives here, and never speak as if someone already does: "you" is
the person watching. A school is named and seen, nothing more.`;

/** What the narrator is told: `ctx.story` of the prompt. */
export function tellingBrief(
  telling: Telling,
  name: string,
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
minutes ARE the story: the rules below that ration distance do not apply. Say
minutes only, never miles, and only these:
${walk.map((w) => `  · ${w.name}: ${w.minutes} min`).join('\n')}
The last line is the farthest place, and what opens up from there.
${SHARED}`;
}
