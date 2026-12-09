/**
 * A city film's DIRECTION, set first by the strongest model (phase850).
 *
 * Owner 2026-12-09, on Roswell's second pipeline film (phase849): 「不是很满意
 * 我们应该用比较好的大模型定下基调 包括叙事的故事线 和主要highlights 然后结合管线
 * 去取对应的内容 对于城市大概90-100秒」. The phase849 film was assembled bottom-up:
 * research listed forty places, the fetch steps photographed them, and the
 * script picked whichever had photos — so the story was whatever survived.
 * This reverses it. One searching call on the strongest model decides what
 * the film is ABOUT — the angle, the storyline beat by beat, the handful of
 * highlights that carry it, and for each the pictures it needs — and the
 * pipeline then goes and gets those pictures.
 *
 * PURE: the prompt and the reading of its answer. The step is
 * `tour-steps/city-story.ts`.
 */
import { CITY_FILM_CHAPTERS, type CityFilmChapter } from '@/lib/zod/city-profile';
import { sectionOf } from './chapters';
import { describesPeople } from './photo-pool';

/** Owner 2026-12-09: 「对于城市大概90-100秒」. */
export const STORY_SECONDS = { min: 90, max: 100 } as const;
/** The narrator's measured pace (`film.ts`), for the words a beat can hold. */
const WORDS_PER_SECOND = 2.3;

/**
 * How much of the film each section may take (phase852). Owner 2026-12-09 on
 * Roswell's first direction, where Life took 33 of 100 s: 「life有点长可以对其他
 * 部分增加比重 你也可以参考sugerhill的视频」. Sugar Hill's film runs Overview 28%,
 * Life 26%, Homes 20%, Commute 18%, Schools 18%.
 */
export const SECTION_SHARE: Record<string, { min: number; max: number }> = {
  Overview: { min: 0.15, max: 0.3 },
  Schools: { min: 0.18, max: 0.3 },
  Homes: { min: 0.17, max: 0.25 },
  Commute: { min: 0.15, max: 0.22 },
  Life: { min: 0.15, max: 0.22 },
};

/** The levels a film's Schools names, when the city has them (owner 2026-12-09). */
export const SCHOOL_LEVELS = ['elementary', 'middle', 'high', 'college'] as const;
export type SchoolLevel = (typeof SCHOOL_LEVELS)[number];

/**
 * The film the owner pointed to as the model of balance and density:
 * 「你也可以参考sugerhill的视频」.
 */
export const REFERENCE_FILM = 'sugar-hill-ga';

/** The strongest model this key can use. Overridden by `GEMINI_STORY_MODEL`. */
export const STORY_MODEL = 'gemini-3.1-pro-preview';

export interface StoryFact {
  text: string;
  url?: string;
  quote?: string;
}

export interface StoryHighlight {
  id: string;
  /** Spelled as Google Maps spells it — the fetch steps look it up. */
  name: string;
  chapter: CityFilmChapter;
  /** A school's level. */
  level?: SchoolLevel;
  /** Why a buyer should care, in a line. */
  why: string;
  facts: StoryFact[];
  /** The pictures it needs, each specific enough to search for. */
  shots: string[];
}

export interface StoryBeat {
  chapter: CityFilmChapter;
  seconds: number;
  /** A draft of the narration — the script step writes the final words. */
  say: string;
  highlights: string[];
  shots: string[];
  /** A figure for the callout, with its source. */
  figure?: { value: string; label: string; source?: string };
}

export interface CityStory {
  angle: string;
  tone: string;
  spine: { name: string; why: string };
  opening: string;
  highlights: StoryHighlight[];
  beats: StoryBeat[];
  /** Places considered and left out, and why. */
  left_out: Array<{ name: string; why: string }>;
}

/** How other cities' films open and run, so this one is not a copy. */
export interface OtherFilm {
  city: string;
  order: string;
  opening: string;
}

export function buildCityStoryPrompt(ctx: {
  name: string;
  state: string;
  /**
   * A direction the owner kept: revise it to the rules, keep its story
   * (owner 2026-12-09 on Roswell's first: 「叙事还可以」).
   */
  base?: unknown;
  others: readonly OtherFilm[];
  /** A finished film the owner likes, line by line with its seconds. */
  reference?: {
    city: string;
    lines: ReadonlyArray<{ chapter: string; seconds: number; say: string }>;
  };
}): string {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const shares = Object.entries(SECTION_SHARE)
    .map(([label, s]) => `${label} ${pct(s.min)}–${pct(s.max)}`)
    .join(', ');
  const words = (s: number) => Math.round(s * WORDS_PER_SECOND);
  return `You are the director and writer of a short documentary film about ${ctx.name}, ${ctx.state}, for a family deciding whether to buy a home there. It plays on a phone, vertical, ${STORY_SECONDS.min} to ${STORY_SECONDS.max} seconds, narrated over photographs of real places (still photos given gentle camera moves). Search the web and read what you cite: the city's own site, its visitors' bureau, the historical society, the school district, local news, Wikipedia.

${
  ctx.base
    ? `THE OWNER HAS SEEN A DIRECTION FOR THIS FILM AND KEPT ITS STORY. Revise it — keep its angle, spine, opening and the order of its story wherever the rules below allow, and change what the rules require (the share of each section, the schools at every level, pictures without people). Write it out whole.
${JSON.stringify(ctx.base)}

`
    : ''
}Your job is to SET THE DIRECTION before anything is filmed: what this film is about, the story it tells beat by beat, the few highlights that carry it, and exactly which pictures each beat needs. A crew will then go and get those pictures, so name them precisely.

WHAT MAKES IT GOOD
- An angle that is true of ${ctx.name} and of no town next to it. If your angle would fit the next suburb, keep looking.
- A STORY, not a list: each beat leads to the next; the viewer should feel what living here is like and come away knowing the basics.
- Few places, told well: 6 to 9 highlights carry the whole film. A highlight is a real place you can photograph. Better one place shown three ways than three places shown once.
- Every beat is spoken over pictures of what it says — never a related picture, never a picture of a single shop or restaurant, never people as the subject.
- Figures are few and land on the picture they belong to (one callout per beat at most): a ranking, a home value, a drive time.

THE SHAPE (fixed — the app's chapter bar depends on it)
- Five sections, each one unbroken run of beats, each taking its share of the film: ${shares}. Life is the easiest to fill and the least a buyer decides on — keep it short and give the time to Schools, Homes and Commute.
    Overview — chapters: overview (always first), signature, history, growth, future
    Schools  — chapter: schools — name the schools at EVERY level the city has: an elementary, a middle and a high school that serve it, and a college or university inside it if there is one. Each is a highlight with its "level". Two beats at least, with a ranking or a graduation rate where one can be found
    Homes    — chapter: homes — what living here costs and what the neighbourhoods are like (show streets and neighbourhoods from the air or the street, never one house)
    Commute  — chapter: commute — downtown Atlanta and the city's own way to work
    Life     — chapters: daily, outdoor, downtown, events
- The film OPENS on the Overview. The order of the other four is yours, chosen for this city's story.${
    ctx.others.length
      ? ` It must not repeat an order already used:\n${ctx.others.map((o) => `    ${o.order}   (${o.city})`).join('\n')}`
      : ''
  }
- 7 to 10 beats. A beat is 9 to 16 seconds: its draft narration holds about ${words(9)} to ${words(16)} words. Total ${STORY_SECONDS.min}–${STORY_SECONDS.max} seconds.
- History: one beat at most, unless history IS the reason to live here.
- Never: crime or safety, who lives here (race, religion, income of residents), places of worship.

${
  ctx.reference
    ? `A FILM THE OWNER LIKES — ${ctx.reference.city}. Match its balance and density: every beat carries one concrete, checkable thing (a year, a figure, a name), Homes and Commute say real numbers, Schools names schools at each level. Do NOT copy its story, opening or order.
${ctx.reference.lines.map((l) => `  ${l.seconds}s [${l.chapter}] ${l.say}`).join('\n')}

`
    : ''
}HOW OTHER CITIES' FILMS OPEN — do not open the same way:
${ctx.others.map((o) => `  ${o.city}: ${o.opening}`).join('\n') || '  (none yet)'}

OUTPUT — JSON only, no fences, no preamble
{
  "angle": "one sentence: what this city is, that no neighbour is",
  "tone": "one sentence: how the film should feel — pace, voice, light",
  "spine": { "name": "two to four words", "why": "why this organising idea suits this city" },
  "opening": "the first image and the first line, and why they open the film",
  "highlights": [{
    "id": "H1",
    "name": "exact Google Maps name",
    "chapter": "one of: ${CITY_FILM_CHAPTERS.join(', ')}",
    "level": "schools only: ${SCHOOL_LEVELS.join('|')}",
    "why": "why a buyer cares — one line",
    "facts": [{ "text": "one checkable fact", "url": "the page that says it", "quote": "10 to 25 words copied exactly from that page" }],
    "shots": ["a specific picture to get, e.g. 'the waterfall over the mill dam on Vickery Creek, from the covered bridge'", "…"]
  }],
  "beats": [{
    "chapter": "…",
    "seconds": 12,
    "say": "draft narration, spoken aloud, plain words",
    "highlights": ["H1"],
    "shots": ["the pictures this beat plays over, in order — 2 to 4"],
    "figure": { "value": "$567,100", "label": "median home value", "source": "U.S. Census Bureau, ACS 2020–2024" }
  }],
  "left_out": [{ "name": "a place a lazier film would use", "why": "why it is not in this one" }]
}`;
}

const str = (v: unknown, max = 600) =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : '';
const strs = (v: unknown, n: number) =>
  Array.isArray(v)
    ? v
        .map((x) => str(x, 240))
        .filter(Boolean)
        .slice(0, n)
    : [];
const chapter = (v: unknown): CityFilmChapter | null =>
  (CITY_FILM_CHAPTERS as readonly string[]).includes(v as string) ? (v as CityFilmChapter) : null;
const link = (v: unknown) => {
  const s = str(v, 400);
  return /^https?:\/\/\S+$/.test(s) ? s : undefined;
};

/** The story in a model's answer, or the reason it is not one. PURE. */
export function parseCityStory(answer: unknown): CityStory | { error: string } {
  const a = (answer ?? {}) as Record<string, unknown>;
  const highlights: StoryHighlight[] = [];
  for (const raw of (Array.isArray(a.highlights) ? a.highlights : []) as Array<
    Record<string, unknown>
  >) {
    const ch = chapter(raw?.chapter);
    const name = str(raw?.name, 120);
    if (!ch || !name) continue;
    const level = (SCHOOL_LEVELS as readonly string[]).includes(raw.level as string)
      ? (raw.level as SchoolLevel)
      : undefined;
    highlights.push({
      id: str(raw.id, 8) || `H${highlights.length + 1}`,
      name,
      chapter: ch,
      ...(ch === 'schools' && level ? { level } : {}),
      why: str(raw.why, 240),
      facts: (Array.isArray(raw.facts) ? raw.facts : [])
        .map((f: Record<string, unknown>) => {
          const url = link(f?.url);
          const quote = str(f?.quote, 400);
          return { text: str(f?.text, 300), ...(url ? { url } : {}), ...(quote ? { quote } : {}) };
        })
        .filter((f: StoryFact) => f.text)
        .slice(0, 4),
      shots: strs(raw.shots, 6),
    });
  }
  const beats: StoryBeat[] = [];
  for (const raw of (Array.isArray(a.beats) ? a.beats : []) as Array<Record<string, unknown>>) {
    const ch = chapter(raw?.chapter);
    const say = str(raw?.say, 400);
    if (!ch || !say) continue;
    const fig = raw.figure as Record<string, unknown> | undefined;
    const value = str(fig?.value, 24);
    beats.push({
      chapter: ch,
      seconds: typeof raw.seconds === 'number' ? Math.round(raw.seconds) : 12,
      say,
      highlights: strs(raw.highlights, 4),
      shots: strs(raw.shots, 5),
      ...(value
        ? {
            figure: {
              value,
              label: str(fig?.label, 80),
              ...(str(fig?.source, 80) ? { source: str(fig?.source, 80) } : {}),
            },
          }
        : {}),
    });
  }
  if (highlights.length === 0 || beats.length === 0) {
    return {
      error: `the answer held ${highlights.length} highlight(s) and ${beats.length} beat(s)`,
    };
  }
  const spine = (a.spine ?? {}) as Record<string, unknown>;
  return {
    angle: str(a.angle),
    tone: str(a.tone),
    spine: { name: str(spine.name, 60), why: str(spine.why) },
    opening: str(a.opening),
    highlights,
    beats,
    left_out: ((Array.isArray(a.left_out) ? a.left_out : []) as Array<Record<string, unknown>>)
      .map((l) => ({ name: str(l?.name, 120), why: str(l?.why, 240) }))
      .filter((l) => l.name)
      .slice(0, 12),
  };
}

/**
 * What the story breaks of the film's fixed shape, one line per problem —
 * fed back to the model for a second draft. PURE.
 */
export function storyProblems(story: CityStory, usedOrders: readonly string[]): string[] {
  const problems: string[] = [];
  const total = story.beats.reduce((n, b) => n + b.seconds, 0);
  if (total < STORY_SECONDS.min || total > STORY_SECONDS.max) {
    problems.push(
      `the beats add up to ${total} s — the film is ${STORY_SECONDS.min} to ${STORY_SECONDS.max} s`,
    );
  }
  const order: string[] = [];
  const seconds = new Map<string, number>();
  for (const b of story.beats) {
    const label = sectionOf(b.chapter)?.label ?? b.chapter;
    if (order[order.length - 1] !== label) order.push(label);
    seconds.set(label, (seconds.get(label) ?? 0) + b.seconds);
  }
  for (const label of new Set(order.filter((l, i) => order.indexOf(l) !== i))) {
    problems.push(`the ${label} section is split — its beats must run together`);
  }
  for (const [label, share] of Object.entries(SECTION_SHARE)) {
    const s = seconds.get(label) ?? 0;
    const pct = (n: number) => `${Math.round(n * 100)}%`;
    if (s < total * share.min || s > total * share.max) {
      problems.push(
        `the ${label} section runs ${s} s, ${pct(total ? s / total : 0)} of the film — it takes ${pct(share.min)} to ${pct(share.max)}`,
      );
    }
  }
  // Schools at every level the city has (owner 2026-12-09: 「尽量包括小学和初中
  // 高中还有大学等如果有的话」); a college only where there is one.
  const schools = story.highlights.filter((h) => h.chapter === 'schools');
  const levels = new Set(schools.map((h) => h.level));
  const missing = (['elementary', 'middle', 'high'] as const).filter((l) => !levels.has(l));
  if (missing.length > 0) {
    problems.push(
      `Schools has no ${missing.join(', no ')} school — name one at each level that serves the city, with its "level"`,
    );
  }
  const told = new Set(
    story.beats.filter((b) => b.chapter === 'schools').flatMap((b) => b.highlights),
  );
  for (const h of schools) {
    if (!told.has(h.id)) problems.push(`${h.name} is a school highlight no Schools beat names`);
  }
  if (order[0] !== 'Overview') problems.push('the film opens on the Overview');
  if (usedOrders.includes(order.join(' → '))) {
    problems.push(`the order ${order.join(' → ')} is another city's — choose another`);
  }
  // The pictures asked for: places, not people, and never one house.
  for (const [i, b] of story.beats.entries()) {
    for (const shot of b.shots) {
      if (describesPeople(shot)) {
        problems.push(
          `beat ${i + 1} asks for "${shot}" — people are never the picture; ask for the place itself`,
        );
      } else if (/\b(a|one|single) [a-z -]*(home|house|cottage)\b/i.test(shot)) {
        problems.push(
          `beat ${i + 1} asks for "${shot}" — never one house; ask for a street or a neighbourhood from the air`,
        );
      }
    }
  }
  const ids = new Set(story.highlights.map((h) => h.id));
  for (const [i, b] of story.beats.entries()) {
    for (const id of b.highlights) {
      if (!ids.has(id)) problems.push(`beat ${i + 1} names ${id}, which is not a highlight`);
    }
  }
  return problems;
}

/** The section order a story runs in: "Overview → Life → …". PURE. */
export function storyOrder(story: Pick<CityStory, 'beats'>): string {
  const order: string[] = [];
  for (const b of story.beats) {
    const label = sectionOf(b.chapter)?.label ?? b.chapter;
    if (order[order.length - 1] !== label) order.push(label);
  }
  return order.join(' → ');
}
