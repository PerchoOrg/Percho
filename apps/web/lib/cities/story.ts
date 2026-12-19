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
import { FILM_READY_PHOTOS, FILM_READY_SCHOOL_PHOTOS } from './highlights';

/**
 * Owner 2026-12-09: first 「对于城市大概90-100秒」, then 「时长在2分钟以内就好」
 * (phase854). The assembly adds about 2.5 s, so a plan ends by 116.
 */
export const STORY_SECONDS = { min: 90, max: 116 } as const;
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

/**
 * The direction's model. Overridden by `GEMINI_STORY_MODEL`. Gemini 4
 * since phase875 (owner: 「neon or carbon should do this」); Carbon by default,
 * Neon beside it on Johns Creek for the owner to choose.
 */
/** A shot asked for that is a picture OF people: a portrait, a pose, a team photo. */
const PICTURE_OF_PEOPLE =
  /\b(portraits?|selfies?|headshots?|posing|posed|poses|team photo|group photo|close-?ups? of (a |the )?(man|woman|child|person|people|family|students?))\b/i;

export const STORY_MODEL = 'gemini-4-carbon';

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
  /** Callouts over its pictures, one or two, each a figure from FIGURES. */
  figures: StoryFigure[];
}

export interface StoryFigure {
  value: string;
  label: string;
  source?: string;
}

export interface CityStory {
  angle: string;
  tone: string;
  spine: { name: string; why: string };
  opening: string;
  /** The one true story people tell about the city, and the highlight it happens at. */
  hook: { story: string; highlight: string };
  /** The chips' name for the `signature` chapter ("Golf", "Mill Town"). */
  signature?: string;
  highlights: StoryHighlight[];
  beats: StoryBeat[];
  /** Places considered and left out, and why. */
  left_out: Array<{ name: string; why: string }>;
}

/** Every number in a text, thousands separators closed up. PURE. */
export const numbersIn = (text: string): string[] =>
  text.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) ?? [];

/**
 * The figures each required section must put on screen, read from the city's
 * checked profile (phase854). Owner 2026-11-17: the four required chapters
 * say the same KIND of thing in every city, so one city's Homes can be
 * watched against another's — and the eight hand-made films do:
 *
 *   Overview  a ranking a named publisher made
 *   Homes     median home value · median rent · household income (each vs Georgia)
 *   Commute   downtown Atlanta's drive · the average trip to work
 *   Schools   a school's standing in the state · the graduation rate, when known
 *
 * Each entry is the numbers that identify the figure; an empty list means the
 * profile does not hold it and nothing is required. PURE.
 */
export interface RequiredFigure {
  section: 'Overview' | 'Homes' | 'Commute' | 'Schools';
  what: string;
  /** Any one of these identifies it. */
  options: string[][];
}
export function requiredFigures(facts: unknown): RequiredFigure[] {
  const f = (facts ?? {}) as {
    rankings?: Array<{ rank?: string; title?: string; scope?: string }>;
    stats?: Array<{ label?: string; value?: string }>;
    compare?: { rows?: Array<{ label?: string; city?: { display?: string } }> };
    gettingAround?: Array<{ label?: string; value?: string }>;
    education?: {
      schools?: Array<{ name?: string; rank?: string; detail?: string }>;
      rows?: Array<{ label?: string; pct?: number }>;
    };
  };
  const row = (re: RegExp) => f.compare?.rows?.find((r) => re.test(r.label ?? ''))?.city?.display;
  const stat = (re: RegExp) => f.stats?.find((s) => re.test(s.label ?? ''))?.value;
  const drive = (re: RegExp) =>
    f.gettingAround?.find((g) => re.test(g.label ?? ''))?.value?.match(/\d+/)?.[0];
  const one = (v: string | undefined) => (v ? [numbersIn(v)] : []);
  const out: RequiredFigure[] = [
    {
      section: 'Overview',
      what: 'a ranking',
      options: (f.rankings ?? []).flatMap((r) => (r.rank ? [numbersIn(r.rank)] : [])),
    },
    { section: 'Homes', what: 'the median home value', options: one(row(/home value/i)) },
    { section: 'Homes', what: 'the median rent', options: one(stat(/rent/i)) },
    {
      section: 'Homes',
      what: 'the median household income',
      options: one(row(/household income/i)),
    },
    {
      section: 'Commute',
      what: "downtown Atlanta's drive in minutes",
      options: one(drive(/^downtown/i)),
    },
    { section: 'Commute', what: 'the average trip to work', options: one(drive(/trip to work/i)) },
    {
      section: 'Schools',
      what: "a school's standing in the state",
      options: (f.education?.schools ?? []).flatMap((s) => {
        const top = s.detail?.match(/Top (\d+)%/)?.[1];
        return [...(s.rank ? [numbersIn(s.rank)] : []), ...(top ? [[top]] : [])];
      }),
    },
    {
      section: 'Schools',
      what: 'the graduation rate',
      options: (f.education?.rows ?? []).flatMap((r) =>
        typeof r.pct === 'number' ? [numbersIn(String(r.pct))] : [],
      ),
    },
  ];
  return out.filter((r) => r.options.some((o) => o.length > 0));
}

/** Words that praise instead of saying something. */
const PRAISE =
  /\b(vibrant|charming|thriving|nestled|boasts?|massive|beloved|bustling|picturesque|iconic|stunning|quaint|hidden gem|affluent|world-class|premier|idyllic)\b/i;

/**
 * A place of the city's research as the direction is offered it (phase875):
 * the direction chooses among these by id and says nothing they do not.
 */
export interface ResearchPlace {
  /** "R1", "R2" … — short, so the model copies it exactly. */
  id: string;
  name: string;
  kind: string;
  fact: string;
  url?: string;
  quote?: string;
  priority?: string;
  hook?: string;
  why?: string;
  /** Usable photos the pipeline holds of it (phase892): fetched before the direction. */
  photos?: number;
}

/** The research's places, numbered for the direction. PURE. */
export function researchPlaces(
  highlights: ReadonlyArray<{
    name: string;
    kind: string;
    fact: string;
    url?: string;
    quote?: string;
    film_priority?: string;
    visual_hook?: string;
    buyer_relevance?: string;
    photos?: number;
  }>,
): ResearchPlace[] {
  return highlights.map((h, i) => ({
    id: `R${i + 1}`,
    name: h.name,
    kind: h.kind,
    fact: h.fact,
    ...(h.url ? { url: h.url } : {}),
    ...(h.quote ? { quote: h.quote } : {}),
    ...(h.film_priority ? { priority: h.film_priority } : {}),
    ...(h.visual_hook ? { hook: h.visual_hook } : {}),
    ...(h.buyer_relevance ? { why: h.buyer_relevance } : {}),
    ...(h.photos !== undefined ? { photos: h.photos } : {}),
  }));
}

/**
 * The usable photos a place needs before the direction may choose it
 * (phase892): what the film needs to show it. A school is shown with what
 * it has.
 */
export const photosNeeded = (kind: string) =>
  kind === 'schools' ? FILM_READY_SCHOOL_PHOTOS : FILM_READY_PHOTOS;

/**
 * The direction with each highlight as research has it: research's spelling
 * (the fetch steps look it up) and research's fact, with its page — the
 * direction's own wording of a fact is not one anybody checked. A highlight
 * research does not hold is left as it is; `storyProblems` refuses it. PURE.
 */
export function withResearch(story: CityStory, places: readonly ResearchPlace[]): CityStory {
  const byId = new Map(places.map((p) => [p.id, p]));
  return {
    ...story,
    highlights: story.highlights.map((h) => {
      const p = byId.get(h.id);
      if (!p) return h;
      return {
        ...h,
        name: p.name,
        facts: [
          {
            text: p.fact,
            ...(p.url ? { url: p.url } : {}),
            ...(p.quote ? { quote: p.quote } : {}),
          },
        ],
      };
    }),
  };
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
  /** What to change in the kept direction, in words (phase860). */
  notes?: string;
  others: readonly OtherFilm[];
  /**
   * The city's checked profile (phase854): the only figures the film may state.
   * The film's own research fetched numbers it could not stand behind.
   */
  facts?: unknown;
  /** A finished film the owner likes, line by line with its seconds. */
  reference?: {
    city: string;
    lines: ReadonlyArray<{ chapter: string; seconds: number; say: string }>;
  };
  /**
   * The city's research (phase875 — owner: research is 「全部管线的基础」):
   * the places the direction chooses from, and how the city differs from its
   * neighbours. Given it, the direction does not search.
   */
  research?: { places: readonly ResearchPlace[]; context?: unknown };
}): string {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const shares = Object.entries(SECTION_SHARE)
    .map(([label, s]) => `${label} ${pct(s.min)}–${pct(s.max)}`)
    .join(', ');
  const words = (s: number) => Math.round(s * WORDS_PER_SECOND);
  return `You are the director and writer of a short documentary film about ${ctx.name}, ${ctx.state}, for a family deciding whether to buy a home there. It plays on a phone, vertical, ${STORY_SECONDS.min} to ${STORY_SECONDS.max} seconds, narrated over photographs of real places (still photos given gentle camera moves). ${
    ctx.research
      ? 'Everything you may tell about the city is in RESEARCH below — its places, each with a fact read on its page, and how it differs from the cities around it. Do not search, and add no place or fact of your own.'
      : "Search the web and read what you cite: the city's own site, its visitors' bureau, the historical society, the school district, local news, Wikipedia."
  }

${
  ctx.base
    ? `THE OWNER HAS SEEN A DIRECTION FOR THIS FILM AND KEPT ITS STORY. Revise it — keep its angle, spine, opening and the order of its story wherever the rules below allow, and change what the rules require (the share of each section, the schools at every level, pictures without people). Write it out whole.
${JSON.stringify(ctx.base)}
${ctx.notes ? `\nCHANGE THIS IN IT — the owner's notes, which come before everything else:\n${ctx.notes}\n` : ''}
`
    : ''
}Your job is to SET THE DIRECTION before anything is filmed: what this film is about, the story it tells beat by beat, the few highlights that carry it, and exactly which pictures each beat needs. A crew will then go and get those pictures, so name them precisely.

WHAT MAKES IT GOOD
- An angle that is true of ${ctx.name} and of no town next to it. If your angle would fit the next suburb, keep looking.
- THE HOOK: the one true story people tell about this city — how it got its name, who lived or married there, what it made, what happened there. Find it, put it in the film, and say where it happened.
- A STORY, not a list: each beat leads to the next; the viewer should feel what living here is like and come away knowing the basics.
- Every beat carries something concrete and checkable — a year, a figure, a name. No praise words (vibrant, charming, thriving, nestled, boasts, massive, bustling, affluent, picturesque); say the fact instead of the adjective.
- Few places, told well: 7 to 10 highlights carry the whole film. A highlight is a real place you can photograph. Each highlight belongs to ONE beat — the script tells a place once — and within its beat it may be shown two or three ways.${
    ctx.research
      ? ' Choose them from RESEARCH: a highlight\'s "id" is its RESEARCH id (R1, R2 …), and its facts are RESEARCH\'s — leave "facts" empty. Research marks the places it thinks carry the film ("priority": hero, supporting) and what the camera should show ("hook"). "photos" is how many usable photos the pipeline already holds of a place: choose only places with 3 or more (a school 1 or more) — a place with fewer cannot be shown, whatever research says of it.'
      : ''
  }
- Every beat is spoken over pictures of what it says — never a related picture, never a single shop or restaurant, never people, never one house, never traffic.

FIGURES — the only numbers the film may print or say, all checked. A callout ("figures" on a beat, one or two) is one of these, exactly as written here, with its source. In the narration a figure is said rounded in words; a year in digits.
${JSON.stringify(ctx.facts ?? {})}

${
  ctx.research
    ? `RESEARCH — the city's places and how it differs from its neighbours. Its "tradeoffs" are for you to weigh: say one only where it is a plain fact a buyer should hear in that section (the Commute's "no rail station"), never as a judgement.
${JSON.stringify({ places: ctx.research.places, ...((ctx.research.context as object | undefined) ?? {}) })}

`
    : ''
}THE SHAPE (fixed — the app's chapter bar depends on it)
- Five sections, each one unbroken run of beats, each taking its share of the film: ${shares}.
- The film OPENS on the Overview. The order of the other four is yours, chosen for this city's story.${
    ctx.others.length
      ? ` It must not repeat an order already used:\n${ctx.others.map((o) => `    ${o.order}   (${o.city})`).join('\n')}`
      : ''
  }
- 9 to 12 beats. A beat is 8 to 14 seconds: its draft narration holds about ${words(8)} to ${words(14)} words. Total ${STORY_SECONDS.min}–${STORY_SECONDS.max} seconds.
- History: one beat at most, unless history IS the reason to live here (then the hook and the history may share the Overview).
- Never: crime or safety, who lives here (race, religion, income of residents as people), places of worship.

THE FOUR SECTIONS A BUYER COMPARES — every city says the same KIND of thing in them, so one city's Schools can be watched against another's. Each is told this way, in this city's own words and pictures:
  Overview — chapters overview (first), then any of signature, history, growth, future. The first beat says what ${ctx.name} is and puts a RANKING from FIGURES on screen. A "signature" chapter needs "signature": its name on the chapter bar, at most 14 characters ("Golf", "Mill Town").
  Schools — chapter schools, 2 or 3 beats. Name schools at EVERY level that serves the city: an elementary, a middle and a high school (each a highlight with its "level"), and a college or university only if it grants degrees and stands inside the city — a career or trade school does not count; if there is none, say nothing about college. Callouts: a school's standing in Georgia from FIGURES, and the graduation rate against the district if FIGURES has it.
  Homes — chapter homes, 2 beats. Beat 1: the median home value against Georgia's, and how many homes are owner-occupied. Beat 2: the median rent and household income against Georgia's. Callouts carry the home value, the rent and the income. Pictures: named neighbourhoods from the air or along their streets.
  Commute — chapter commute, 2 beats. Beat 1: downtown Atlanta — its miles and minutes from FIGURES ("~37 min · 55 at rush" is off-peak, then rush hour; "without traffic" is just that: say which) and the road there. Beat 2: the city's own way to work — the average trip to work from FIGURES, and the road, job centre or rail station people use. Pictures: places INSIDE the city that people pass on the way — a named building or square on its main street, a bridge over its river, City Hall, a park-and-ride — never the highway itself (its photos are traffic) and never a place outside the city. A street is found by a named place on it: say which building or square shows it.
  Life — chapters daily, outdoor, downtown, events: the places that make a week here, 2 or 3 beats. A street known for its shops is shown by its historic buildings and its district — never by one shop's front.

${
  ctx.reference
    ? `A FILM THE OWNER LIKES — ${ctx.reference.city}. Match its balance and density: every beat carries one concrete, checkable thing, Homes and Commute say real numbers, Schools names schools at each level. Do NOT copy its story or order.
${ctx.reference.lines.map((l) => `  ${l.seconds}s [${l.chapter}] ${l.say}`).join('\n')}

`
    : ''
}HOW OTHER CITIES' FILMS OPEN — the same words are fine; the same point is not. Say something none of them says:
${ctx.others.map((o) => `  ${o.city}: ${o.opening}`).join('\n') || '  (none yet)'}

OUTPUT — JSON only, no fences, no preamble
{
  "angle": "one sentence: what this city is, that no neighbour is",
  "tone": "one sentence: how the film should feel — pace, voice, light",
  "spine": { "name": "two to four words", "why": "why this organising idea suits this city" },
  "opening": "the first image and the first line, and why they open the film",
  "hook": { "story": "the one true story people tell about this city, in a sentence", "highlight": "H2" },
  "signature": "the signature chapter's name, if the film has one",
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
    "figures": [{ "value": "$567,100", "label": "median home value · 1.9× Georgia", "source": "U.S. Census Bureau, ACS 2020–2024" }]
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
    const listed = Array.isArray(raw.figures) ? raw.figures : raw.figure ? [raw.figure] : [];
    beats.push({
      chapter: ch,
      seconds: typeof raw.seconds === 'number' ? Math.round(raw.seconds) : 12,
      say,
      highlights: strs(raw.highlights, 4),
      shots: strs(raw.shots, 5),
      figures: (listed as Array<Record<string, unknown>>)
        .map((fig) => ({
          value: str(fig?.value, 24),
          label: str(fig?.label, 80),
          ...(str(fig?.source, 80) ? { source: str(fig?.source, 80) } : {}),
        }))
        .filter((fig) => fig.value)
        .slice(0, 2),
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
    hook: {
      story: str((a.hook as Record<string, unknown> | undefined)?.story),
      highlight: str((a.hook as Record<string, unknown> | undefined)?.highlight, 8),
    },
    ...(str(a.signature, 14) ? { signature: str(a.signature, 14) } : {}),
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
export function storyProblems(
  story: CityStory,
  usedOrders: readonly string[],
  /** The checked profile: what the callouts may print and must print. */
  facts?: unknown,
  /**
   * Research's places, when the direction was set from them: no other place,
   * and none without the photos to show it (phase892).
   */
  research?: readonly ResearchPlace[],
): string[] {
  const problems: string[] = [];
  if (research) {
    const byId = new Map(research.map((p) => [p.id, p]));
    for (const h of story.highlights) {
      const place = byId.get(h.id);
      if (!place) {
        problems.push(
          `${h.id} "${h.name}" is not one of RESEARCH's places — choose by RESEARCH id`,
        );
      } else if (place.photos !== undefined && place.photos < photosNeeded(place.kind)) {
        problems.push(
          `${place.name} (${h.id}) has ${place.photos} usable photo(s) — the film needs ${photosNeeded(place.kind)} to show it; choose a place that has them`,
        );
      }
    }
  }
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
  // Each section a buyer compares holds its beats and its figures.
  const bySection = new Map<string, StoryBeat[]>();
  for (const b of story.beats) {
    const label = sectionOf(b.chapter)?.label ?? b.chapter;
    bySection.set(label, [...(bySection.get(label) ?? []), b]);
  }
  for (const [label, least] of [
    ['Schools', 2],
    ['Homes', 2],
    ['Commute', 2],
  ] as const) {
    const n = bySection.get(label)?.length ?? 0;
    if (n < least) problems.push(`${label} has ${n} beat(s) — it is told in ${least}`);
  }
  if (facts) {
    const known = new Set(numbersIn(JSON.stringify(facts)));
    for (const [i, b] of story.beats.entries()) {
      for (const fig of b.figures) {
        const missing = numbersIn(fig.value).filter((n) => !known.has(n));
        if (missing.length > 0) {
          problems.push(
            `beat ${i + 1}'s callout "${fig.value}" is not in FIGURES — a callout prints a checked figure exactly`,
          );
        }
      }
    }
    for (const req of requiredFigures(facts)) {
      const shown = (bySection.get(req.section) ?? []).flatMap((b) =>
        b.figures.map((fig) => numbersIn(fig.value)),
      );
      const found = req.options.some((opt) =>
        shown.some((nums) => opt.every((n) => nums.includes(n))),
      );
      if (!found) {
        problems.push(
          `the ${req.section} section puts no callout of ${req.what} on screen — every city's does`,
        );
      }
    }
  }
  for (const [i, b] of story.beats.entries()) {
    const praise = b.say.match(PRAISE)?.[0];
    if (praise) problems.push(`beat ${i + 1} says "${praise}" — say the fact instead`);
    const concrete =
      b.figures.length > 0 ||
      /\d/.test(b.say) ||
      b.highlights.some((id) => {
        const name = story.highlights.find((h) => h.id === id)?.name ?? '';
        return name.split(/\s+/).some((w) => w.length > 3 && b.say.includes(w));
      });
    if (!concrete) {
      problems.push(
        `beat ${i + 1} carries nothing concrete — give it a year, a figure or the place's name`,
      );
    }
  }
  if (!story.hook.story) problems.push('no hook — the one true story people tell about the city');
  if (story.beats.some((b) => b.chapter === 'signature') && !story.signature) {
    problems.push('the signature chapter needs "signature": its name on the chapter bar');
  }

  // The pictures asked for: places, not people, and never one house.
  for (const [i, b] of story.beats.entries()) {
    for (const shot of b.shots) {
      // The place in use may be asked for — a market under way, rowers on the
      // river (phase1066); a picture OF people may not.
      if (PICTURE_OF_PEOPLE.test(shot)) {
        problems.push(
          `beat ${i + 1} asks for "${shot}" — a picture of people is not a picture of the place; ask for the place, in use if you like`,
        );
      } else if (
        b.chapter === 'commute' &&
        /\b(highway|interstate|freeway|expressway|on-ramp|ramp|lanes|I-\d+|GA[- ]?\d+|SR[- ]?\d+|US[- ]?\d+|State Route)\b/i.test(
          shot,
        )
      ) {
        problems.push(
          `beat ${i + 1} asks for "${shot}" — a highway's pictures are traffic; ask for a place inside the city people pass on the way`,
        );
      } else if (/\b(traffic|cars|vehicles)\b/i.test(shot)) {
        problems.push(
          `beat ${i + 1} asks for "${shot}" — no traffic; ask for the named road, bridge or station, or the city's streets`,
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
  // The script tells a place once (phase891): a direction that puts one
  // place under three beats asks for a script no draft can write — Johns
  // Creek's put The Boardwalk under beats 1, 3 and 9, and 27 drafts failed.
  const beatsOf = new Map<string, number[]>();
  for (const [i, b] of story.beats.entries()) {
    for (const id of new Set(b.highlights)) beatsOf.set(id, [...(beatsOf.get(id) ?? []), i + 1]);
  }
  for (const [id, beats] of beatsOf) {
    if (beats.length > 1) {
      const name = story.highlights.find((h) => h.id === id)?.name ?? id;
      problems.push(
        `${name} (${id}) is under beats ${beats.join(', ')} — a place is told once; give each of those beats its own place`,
      );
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
