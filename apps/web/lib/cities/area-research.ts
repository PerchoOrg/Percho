/**
 * An AREA's research (phase1262): what someone moving to a metro area weighs
 * before choosing where in it to live. PURE — the prompt and the reading of
 * its answer; `tour-steps/research.ts` asks.
 *
 * An area is the level above a city — "Greater Atlanta", "Greater Seattle" —
 * and its film is not a city's (owner 2026-12-24: 「不要和city完全一样 要说
 * moving的人关心的事情」). His frame, the same day: a family moving to a place it
 * does not know asks which parts suit it, what its budget buys, how long the
 * drive to work is, what living there costs and what it is like — and the
 * product's job is to bring them from a strange city down to a few
 * communities. So the film is the map they start from, in five chapters
 * (`AREA_FILM_SECTIONS`), and the research is asked chapter by chapter.
 *
 * Two things it is never asked for, as on every Percho page: who lives in a
 * place, and whether it is safe (`packages/shared/src/lenses.ts`).
 */
import { AREA_FILM_CHAPTERS } from './chapters';

export type AreaChapter = (typeof AREA_FILM_CHAPTERS)[number];

/**
 * Until phase1303 an area was a row of `cities`, told apart by its geo unit
 * ("area:greater-atlanta-ga"). Areas have their own table now (`metro_areas`)
 * and a run's scope says what it films; this only knows a row LEFT in
 * `cities` from before, so it is kept out of the cities' lists and never
 * filmed or shown as a city. It goes when those rows do. PURE.
 */
export function isAreaUnit(geoUnitId: string | null | undefined): boolean {
  return Boolean(geoUnitId?.startsWith('area:'));
}

export interface AreaFact {
  chapter: AreaChapter;
  /** One sentence a narrator could say, its figure in it. */
  fact: string;
  /** The figure as a card prints it ("32 min"), when there is one. */
  figure?: string;
  source: string;
  url?: string;
  quote?: string;
}

export interface AreaPlace {
  name: string;
  /** The city it stands in — a place is looked up on the map by both. */
  city: string;
  state: string;
  chapter: AreaChapter;
  /** What a photograph of it shows, and what it stands for in the film. */
  shows: string;
  url?: string;
  /** Google's id, once `resolve` has found it. */
  place_id?: string | null;
}

export interface AreaPart {
  name: string;
  cities: string[];
  known_for: string;
}

export interface AreaResearch {
  site: string | null;
  opening: string | null;
  parts: AreaPart[];
  facts: AreaFact[];
  places: AreaPlace[];
}

/** The fewest places an area's research must name for a film to be made from it. */
export const AREA_MIN_PLACES = 24;
/** The fewest facts a chapter needs. */
export const AREA_MIN_FACTS = 3;

const PROMPT = `You are researching the {{AREA}} metropolitan area ({{STATE}}) for a short narrated film.

WHO IT IS FOR
A household that is moving to {{AREA}} from another part of the country and does not know it. They have not chosen where in the area to live. The film is the map they start from: after it they should know how the area divides, roughly which part fits their budget and their drive to work, what living here costs, and what a year here is like. It is about two minutes, narrated over photographs of real places, in five chapters:

1. where — WHERE TO LIVE. How the area divides into parts the way locals name them (by side of the city, by highway, by water), which cities stand for each part, and what each part is known for. How many people live in the area and how few of them in the core city. Where the public schools with the highest published ratings are (name the rating's publisher).
2. budget — BUDGET. What homes cost, part by part: the typical home value or median sale price of named cities (Zillow Home Value Index, Redfin, the regional MLS or Realtors association), at three price levels — the lower, the middle and the upper — and which cities sit at each. What kind of home the money buys (size, age, lot) where a source says.
3. commute — COMMUTE. Where the jobs are: the employment centres and the largest employers' offices, by city. How people get to work (Census ACS: share driving alone, transit share, average trip). Rush-hour drive times between named cities and the main job centres, where a transport agency or a published study gives them. What rail and rapid transit reach, and which counties or cities they do not.
4. costs — COSTS. The state income tax, the sales tax, the property tax a typical owner pays in each main county (Census ACS median real-estate taxes, or the county's rate), the average home insurance premium, how common homeowner association fees are, and any cost particular to this state (a car tax, a toll bridge, a utility).
5. living — LIFE. The weather through the year from NOAA's climate normals (days above 90°F, days of rain, snow, the July and January afternoons). Where people spend weekends: the large parks and trails, the water, the mountains or coast within two hours, the stadiums and venues.

RULES FOR FACTS
- Every fact is one sentence a narrator could say aloud, with its figure in it. Give the latest figure and the source's own year.
- Every fact names its source and gives the page's URL and a short quote from the page that holds the figure. Prefer the primary source: the Census Bureau, NOAA, the state revenue department, the transit agency, the county, the Tax Foundation, Zillow or Redfin research data. Never a figure you cannot find on a page.
- Never an estate agent's or a broker's own page as the source of a figure: a drive time comes from a transport agency, a traffic-data publisher or the Census.
- State what is so. Do not sell the area and do not warn against it; no "best", "top", "vibrant", "booming", and no advice.
- Never say who lives in a place — no race, ethnicity, national origin, religion, age, income class or family type of residents — and nothing about crime or safety. No places of worship.
- At least {{MIN_FACTS}} facts a chapter; six to eight is better. In "where" include one fact for each part of the area.

RULES FOR PLACES
The film shows photographs of real places, and it must look like LIFE there, not like a list of civic buildings. Name 46 to 54, each a place that Google Maps lists as a place under exactly that name (not a neighborhood or a district as a whole — the market hall, the pier, the square inside it), with the city it stands in:
- where (18 to 20): first, three or four places that show the area itself — the famous skyline viewpoints and the sight everyone knows it by. Then, for each part of the area, three places where its people actually spend time, in the cities that stand for that part: the main street of restaurants and shops, the market hall or farmers market, the waterfront or riverfront, the town green where concerts are held, the landmark a resident would take a visitor to. At most one plain park a part.
- budget (7 to 8): places whose photographs show HOMES, and nothing else will do: a master-planned community, a named subdivision or housing development, a townhome or condominium community, a residential tower — each listed on Google Maps under the development's own name, so that its photographs are of its houses. Never a park, a school or a street that merely has houses near it. Spread them over the three price levels, in cities the budget facts name.
- commute (6 to 7): the busiest rail stations and transit centres, a bridge, ferry terminal or named interchange with a public viewpoint, and the employment centres (an office district's plaza, a corporate campus with a public front, the airport).
- costs (3 to 4): a public market, a main shopping street or a grocery hall where money is spent; one county courthouse or city hall at most.
- living (11 to 13): where weekends go — the big parks and trails, the lakes, beaches and ferries, the mountains or coast within two hours, the food halls and markets, the stadiums and concert venues, the festival grounds — the places the Life facts name and the ones every resident knows.
- Not: chain stores, schools, hospitals, places of worship, private clubs, or anything a visitor could not photograph from a public place.
- "shows" says in one sentence what a photograph of the place shows and which fact it would sit under.

ANSWER
Only this JSON, no prose around it:
{
  "site": "the area's or its regional commission's official site, or null",
  "opening": "one sentence: the idea the film could open on — what divides this area, said plainly",
  "parts": [ { "name": "North, along GA-400", "cities": ["…", "…"], "known_for": "one plain sentence" } ],
  "facts": [ { "chapter": "where|budget|commute|costs|living", "fact": "…", "figure": "32 min", "source": "Census Bureau, ACS 2024", "url": "https://…", "quote": "…" } ],
  "places": [ { "name": "…", "city": "…", "state": "{{STATE}}", "chapter": "where|budget|commute|costs|living", "shows": "…", "url": "https://… or null" } ]
}`;

export function buildAreaResearchPrompt(area: { name: string; state: string | null }): string {
  return PROMPT.replaceAll('{{AREA}}', area.name)
    .replaceAll('{{STATE}}', area.state ?? 'GA')
    .replaceAll('{{MIN_FACTS}}', String(AREA_MIN_FACTS));
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const chapterOf = (v: unknown): AreaChapter | null =>
  (AREA_FILM_CHAPTERS as readonly string[]).includes(text(v)) ? (text(v) as AreaChapter) : null;
const link = (v: unknown): string | undefined =>
  /^https?:\/\//.test(text(v)) ? text(v) : undefined;

/**
 * The answer as the steps read it: a fact without a sentence, a source or a
 * known chapter is left out, and so is a place without a name, a city or a
 * known chapter. PURE.
 */
export function parseAreaResearch(value: unknown): AreaResearch {
  const raw = (value ?? {}) as Record<string, unknown>;
  const list = (v: unknown): Record<string, unknown>[] =>
    Array.isArray(v)
      ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
      : [];
  const facts = list(raw.facts).flatMap((f): AreaFact[] => {
    const chapter = chapterOf(f.chapter);
    if (!chapter || !text(f.fact) || !text(f.source)) return [];
    const url = link(f.url);
    return [
      {
        chapter,
        fact: text(f.fact),
        ...(text(f.figure) ? { figure: text(f.figure) } : {}),
        source: text(f.source),
        ...(url ? { url } : {}),
        ...(text(f.quote) ? { quote: text(f.quote) } : {}),
      },
    ];
  });
  const seen = new Set<string>();
  const places = list(raw.places).flatMap((p): AreaPlace[] => {
    const chapter = chapterOf(p.chapter);
    const key = `${text(p.name).toLowerCase()}|${text(p.city).toLowerCase()}`;
    if (!chapter || !text(p.name) || !text(p.city) || seen.has(key)) return [];
    seen.add(key);
    const url = link(p.url);
    return [
      {
        name: text(p.name),
        city: text(p.city),
        state: text(p.state),
        chapter,
        shows: text(p.shows),
        ...(url ? { url } : {}),
      },
    ];
  });
  const parts = list(raw.parts).flatMap((p): AreaPart[] =>
    text(p.name)
      ? [
          {
            name: text(p.name),
            cities: Array.isArray(p.cities) ? p.cities.map(text).filter(Boolean) : [],
            known_for: text(p.known_for),
          },
        ]
      : [],
  );
  return {
    site: link(raw.site) ?? null,
    opening: text(raw.opening) || null,
    parts,
    facts,
    places,
  };
}

/** Why a film cannot be made from this research, or null when it can. PURE. */
export function areaResearchGap(research: AreaResearch): string | null {
  if (research.places.length < AREA_MIN_PLACES) {
    return `only ${research.places.length} place(s) named — an area film needs ${AREA_MIN_PLACES}`;
  }
  const thin = AREA_FILM_CHAPTERS.filter(
    (c) => research.facts.filter((f) => f.chapter === c).length < AREA_MIN_FACTS,
  );
  return thin.length
    ? `too few facts for ${thin.join(', ')} — each chapter needs ${AREA_MIN_FACTS}`
    : null;
}
