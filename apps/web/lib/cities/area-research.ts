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
 * Since phase1407 (owner 2026-12-28, on `/demos/area-research-v1`: 「好」) the
 * PARTS of the area are its spine. "Where to live" had been the thinnest
 * chapter: a part was one sentence, and a fact with its figure for each part
 * brought a park's acres and a marina's slips. Each part is now asked for what
 * a mover weighs side against side: its cities, what homes cost there, its job
 * centres, what rail reaches it, its miles from the core, its school
 * districts. With it:
 *   · schools are told in two things (「学校肯定是要讲的」): how they are run,
 *     and ONE same measure of the state's for the large districts beside the
 *     state's own figure (`schools`) — no publisher's rank or grade;
 *   · weather stays in "Life" (「留在life里」) and weighs more: five facts at
 *     least, with what the normals do not say;
 *   · work comes first in the commute chapter (「就业有写到吗？」): how many
 *     jobs and their change, the industries, the largest employers by number;
 *   · the rules for sources are held: a page for one home or a site that
 *     scores places is no source (`notASource`, by code), and every fact is
 *     held against its page before a script is written from it
 *     (`buildAreaResearchCheckPrompt`). The ask of before had taken an estate
 *     agent's page for Atlanta's drives, single sales for "what the money
 *     buys" and Niche for the schools.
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
  /** The typical home value of its lowest and highest city: "$640K–$700K". */
  homes?: string;
  /** Its job centres and the largest employers' sites in it, by name. */
  jobs?: string[];
  /** What rail or rapid transit reaches it, or that none does. */
  rail?: string;
  /** Road miles from its main city's centre to the core city's. */
  miles?: number;
  /** The public school districts its cities are in. */
  districts?: string[];
}

/** One figure of the schools' measure: the state's, or a district's. */
export interface AreaSchoolFigure {
  figure: string;
  url?: string;
  quote?: string;
}

export interface AreaSchoolDistrict extends AreaSchoolFigure {
  name: string;
  /** The part of the area it serves, by the part's name. */
  part?: string;
}

/** The public schools: how they are run, and one same measure for the large districts. */
export interface AreaSchools {
  run: string;
  /** What is measured, with its year: "SAT average, class of 2026". */
  measure: string;
  state?: AreaSchoolFigure;
  districts: AreaSchoolDistrict[];
}

export interface AreaResearch {
  site: string | null;
  opening: string | null;
  parts: AreaPart[];
  /** Absent in a research made before phase1407. */
  schools?: AreaSchools;
  facts: AreaFact[];
  places: AreaPlace[];
}

/** The most districts a research keeps: the ask says six to eight and the city districts. */
export const AREA_MAX_DISTRICTS = 12;

/**
 * A page that is no source for an area's fact, whatever it says: a page for
 * one home on a portal (a listing, a recorded sale — one home is not a fact
 * about a city), or a site that scores places by itself. A portal's own data
 * on a city's home values is a source and is not this. An estate agent's own
 * page has no pattern to be known by: the check reads for it. PURE.
 */
export function notASource(url: string | undefined): boolean {
  if (!url) return false;
  return (
    /redfin\.com\/[A-Z]{2}\/[^/]+\/[^/]+\/home\/|homes\.com\/property\/|zillow\.com\/homedetails\/|realtor\.com\/realestateandhomes-detail\//i.test(
      url,
    ) || /(?:\/\/|\.)(?:niche|greatschools|areavibes|bestplaces)\.(?:com|org|net)\b/i.test(url)
  );
}

/** The fewest places an area's research must name for a film to be made from it. */
export const AREA_MIN_PLACES = 24;
/** The fewest facts a chapter needs. */
export const AREA_MIN_FACTS = 3;

const PROMPT = `You are researching the {{AREA}} metropolitan area ({{STATE}}) for a short narrated film.{{CENSUS}}

WHO IT IS FOR
A household that is moving to {{AREA}} from another part of the country and does not know it. They have not chosen where in the area to live. The film is the map they start from: after it they should know how the area divides, roughly which part fits their budget and their drive to work, what living here costs, and what a year here is like. It is about two minutes, narrated over photographs of real places, in five chapters.

FIRST, THE PARTS OF THE AREA — the film's spine
Divide the area into four to seven parts the way locals name them (by side of the core city, by highway, by water). Everything a mover weighs is weighed part against part, so for each part find:
- its name as people there say it, and the four to eight cities that stand for it: the ones a mover would look for a home in. Every side of the core city belongs to a part;
- what kind of place it is, in one plain sentence;
- what homes cost there: the typical home value of the lowest and the highest of those cities (the same source as the budget facts);
- its job centres and the largest employers' sites in it, by name, or that it has none of size;
- what rail or rapid transit reaches it, or none;
- how many miles by road its main city's centre is from the core city's centre;
- the public school district or districts its cities are in.

THE FIVE CHAPTERS
1. where — WHERE TO LIVE. How many people live in the area and how few of them in the core city. How locals speak of its divides (a ring road, a lake, a river) and what looks near on a map and is not. Then the public schools, in two things:
   - how they are run: how many school districts the area has, whether they follow the counties or the cities, and which cities run their own;
   - ONE same measure that the state's education department publishes for every district — the SAT or ACT average where the state publishes it by district, else the share of pupils meeting the state's standard, else the four-year graduation rate — for the area's six to eight largest districts and its city districts, twelve at most, each with its year, and the state's own figure for the same measure and year, from the state education department's pages or the district's own. Give these in "schools", not in "facts". The figure speaks: no ranking, no publisher's grade or score (not Niche, GreatSchools or U.S. News), never a word for how good a district is, never a figure of who the pupils are, never which address attends which school.
2. budget — BUDGET. What homes cost, part by part: the typical home value or median sale price of named cities (Zillow Home Value Index, Redfin, the regional MLS or Realtors association), at three price levels — the lower, the middle and the upper — and which cities sit at each. What a typical home is, from the Census Bureau's survey, for the area's three or four largest counties and no more: the median year built and the share of homes that are detached houses, a county a fact. Never one sale or one listing: a single home is not a fact about a city.
3. commute — WORK AND THE COMMUTE. First the work, in at least four facts: how many jobs the area holds and how that changed in a year (the Bureau of Labor Statistics); the industries the jobs are in and which is the largest; the five or six largest employers by name, with how many each employs here (the regional chamber's or the economic development office's list); a large employer that is arriving, leaving or cutting, with its date. Where the jobs are: the employment centres, by city. Then the commute. How people get to work (Census ACS: share driving alone, transit share, average trip). Rush-hour drive times between named cities and the main job centres, where a transport agency or a published study gives them. What rail and rapid transit reach, and which counties or cities they do not.
4. costs — COSTS. The state income tax, the sales tax, the property tax a typical owner pays in a year, in dollars, in each main county (the Census Bureau's median real-estate taxes; a county's rate alone is not that), the average home insurance premium, how common homeowner association fees are, and any cost particular to this state (a car tax, a toll bridge, a utility).
5. living — LIFE. First what a year here is like to live through, in at least five facts. From NOAA's climate normals: the days above 90°F and the months they fall in, how warm the July nights stay, the days of rain, the snow, the January afternoons. And what the averages do not say, each with its figure, from the National Weather Service or a state agency: how damp the summer air is, pollen, wildfire smoke or days of bad air, the cloudy days and how early it is dark in December, the kind of storm that comes most years and what it does. Long-run figures — normals, a count over several years, a record with its date — never one month's or one day's reading out of a monthly report; for the dark, the hour the sun sets on the shortest day. Then where people spend weekends: the large parks and trails, the water, the mountains or coast within two hours, the stadiums and venues.

RULES FOR FACTS
- Every fact is one sentence a narrator could say aloud, with its figure in it. Give the latest figure and the source's own year.
- Every fact names its source and gives the page's URL and a short quote from the page that holds the figure. Prefer the primary source: the Census Bureau, NOAA, the state revenue department, the transit agency, the county, the Tax Foundation, Zillow or Redfin research data. Never a figure you cannot find on a page.
- Never an estate agent's or a broker's own page as the source of a figure: a drive time comes from a transport agency, a traffic-data publisher or the Census. Never a listing or a recorded sale on a portal (Zillow's and Redfin's own research data on home values are sources; a page for one home is not). Never a site that scores places by itself. A figure of the Census Bureau, of the state or of a school district is cited to their own page (for the Census: census.gov, data.census.gov or censusreporter.org), never to another site's copy of it.
- State what is so. Do not sell the area and do not warn against it; no "best", "top", "vibrant", "booming", and no advice.
- Never say who lives in a place — no race, ethnicity, national origin, religion, age, income class or family type of residents — and nothing about crime or safety. No places of worship.
- At least {{MIN_FACTS}} facts a chapter; six to eight is better. A part of the area needs no fact of its own: what is asked of each part goes in "parts".

RULES FOR PLACES
The film shows photographs of real places, and it must look like LIFE there, not like a list of civic buildings. Name 45 to 52, each a place that Google Maps lists as a place under exactly that name (not a neighborhood or a district as a whole — the market hall, the pier, the square inside it), with the city it stands in:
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
  "parts": [ { "name": "North, along GA-400", "cities": ["…", "…"], "known_for": "one plain sentence", "homes": "$640K–$700K", "jobs": ["…"], "rail": "what reaches it, or none", "miles": 22, "districts": ["…"] } ],
  "schools": { "run": "one sentence: how many districts, by county or by city, which cities run their own", "run_url": "https://…", "measure": "SAT average, class of 2026", "state": { "figure": "1,030", "url": "https://…", "quote": "…" }, "districts": [ { "name": "…", "part": "the part's name", "figure": "1,180", "url": "https://…", "quote": "…" } ] },
  "facts": [ { "chapter": "where|budget|commute|costs|living", "fact": "…", "figure": "32 min", "source": "Census Bureau, ACS 2024", "url": "https://…", "quote": "…" } ],
  "places": [ { "name": "…", "city": "…", "state": "{{STATE}}", "chapter": "where|budget|commute|costs|living", "shows": "…", "url": "https://… or null" } ]
}`;

export function buildAreaResearchPrompt(area: {
  name: string;
  state: string | null;
  /** The Census Bureau's name for it: "Atlanta-Sandy Springs-Roswell, GA". */
  censusName?: string | null;
  /** How many counties it has by that count. */
  counties?: number | null;
}): string {
  // Tried without it, one run counted Atlanta by its planning agency's eleven
  // counties (5.3 million) and the next by the Census Bureau's 29 (6.5 million).
  const census = area.censusName
    ? `\nThe area is the Census Bureau's "${area.censusName}" metropolitan area${area.counties ? `, ${area.counties} ${area.counties === 1 ? 'county' : 'counties'}` : ''}: a figure given for the whole area is a figure for that, not for a planning agency's smaller region.`
    : '';
  return PROMPT.replace('{{CENSUS}}', census)
    .replaceAll('{{AREA}}', area.name)
    .replaceAll('{{STATE}}', area.state ?? 'GA')
    .replaceAll('{{MIN_FACTS}}', String(AREA_MIN_FACTS));
}

/**
 * The parts alone, for the page of an area with no film (phase1682): what its
 * "Where to live" prints of each — its name, its cities and one sentence. The
 * research above asks for the same parts and everything a film weighs them by.
 * Owner, 2027-01-01, on which of the page's sections a model may write: 「靠 AI
 * 的这三块没有必要换 …… Where to live？这些用 AI 来做就好了」. PURE.
 */
export function areaPartsPrompt(area: {
  name: string;
  state: string;
  /** The Census Bureau's name for it: "Boston-Cambridge-Newton, MA-NH". */
  censusName?: string | null;
}): string {
  return `A home buyer's phone shows a page about ${area.name}, a metropolitan area${area.censusName ? ` (the Census Bureau's "${area.censusName}")` : ` in ${area.state}`}. Its reader is moving there from another part of the country and does not know it. One section, "Where to live", says how the area divides.

Search the web for how people there divide it: a relocation guide, the regional commission, the local newspaper. Divide the area into four to seven parts the way locals name them (by side of the core city, by highway, by water). Every side of the core city belongs to a part, and the core city itself is in one. For each part give:
- "name": what people there call it, in six words at most ("North, along GA-400");
- "cities": the four to eight cities or towns that stand for it, the ones a mover would look for a home in, each a real place in this metropolitan area by its own name, in one part only;
- "known_for": one plain sentence of at most 20 words: what kind of place it is, what is there.

RULES
- State what is so. No "best", "top", "vibrant", "charming" or "booming", and no advice.
- No prices, no drive times and no rankings: the page has them from other sources.
- Never who lives there: no race, ethnicity, national origin, religion, age, income class or family type. Nothing about crime, safety or how good a school is.

Answer with JSON only:
{"parts":[{"name":"","cities":[""],"known_for":""}]}`;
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
    if (notASource(url)) return [];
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
  const names = (v: unknown): string[] => (Array.isArray(v) ? v.map(text).filter(Boolean) : []);
  const parts = list(raw.parts).flatMap((p): AreaPart[] => {
    if (!text(p.name)) return [];
    const miles = typeof p.miles === 'number' && Number.isFinite(p.miles) ? p.miles : null;
    return [
      {
        name: text(p.name),
        cities: names(p.cities),
        known_for: text(p.known_for),
        ...(text(p.homes) ? { homes: text(p.homes) } : {}),
        ...(names(p.jobs).length ? { jobs: names(p.jobs) } : {}),
        ...(text(p.rail) ? { rail: text(p.rail) } : {}),
        ...(miles === null ? {} : { miles }),
        ...(names(p.districts).length ? { districts: names(p.districts) } : {}),
      },
    ];
  });
  const schools = schoolsOf(raw.schools);
  return {
    site: link(raw.site) ?? null,
    opening: text(raw.opening) || null,
    parts,
    ...(schools ? { schools } : {}),
    facts,
    places,
  };
}

/** A figure with the page that says it; nothing without a figure, or resting on what is no source. */
function schoolFigure(v: unknown): AreaSchoolFigure | null {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const url = link(r.url);
  if (!text(r.figure) || notASource(url)) return null;
  return {
    figure: text(r.figure),
    ...(url ? { url } : {}),
    ...(text(r.quote) ? { quote: text(r.quote) } : {}),
  };
}

/** The schools of an answer: nothing unless it says how they are run or holds a district's figure. */
function schoolsOf(v: unknown): AreaSchools | null {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const districts = (Array.isArray(r.districts) ? r.districts : [])
    .flatMap((d): AreaSchoolDistrict[] => {
      const figure = schoolFigure(d);
      const of = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
      return figure && text(of.name)
        ? [{ name: text(of.name), ...(text(of.part) ? { part: text(of.part) } : {}), ...figure }]
        : [];
    })
    .slice(0, AREA_MAX_DISTRICTS);
  if (!text(r.run) && districts.length === 0) return null;
  const state = schoolFigure(r.state);
  return {
    run: text(r.run),
    measure: text(r.measure),
    ...(state ? { state } : {}),
    districts,
  };
}

/** A figure as a number, whatever is written round it: "1,181", "68.1%", "18.80". */
const amount = (figure: string): number => Number.parseFloat(figure.replace(/[^0-9.]/g, '')) || 0;

/**
 * The schools as facts a script is written from and its figures are held to:
 * how they are run, the state's figure, and each district's — the highest
 * first, which are the ones a film names (owner 2026-12-28: a film does not
 * dwell on what counts against a place, and the page has the Facts). PURE.
 */
export function schoolFacts(schools: AreaSchools | undefined): AreaFact[] {
  if (!schools) return [];
  const source = schools.measure || 'the state education department';
  const figure = (name: string, f: AreaSchoolFigure): AreaFact => ({
    chapter: 'where',
    fact: `${name}: ${f.figure} (${source}).`,
    figure: f.figure,
    source,
    ...(f.url ? { url: f.url } : {}),
    ...(f.quote ? { quote: f.quote } : {}),
  });
  return [
    ...(schools.run ? [{ chapter: 'where' as const, fact: schools.run, source }] : []),
    ...(schools.state ? [figure('The state as a whole', schools.state)] : []),
    ...[...schools.districts]
      .sort((a, b) => amount(b.figure) - amount(a.figure))
      .map((d) => figure(d.part ? `${d.name} (${d.part})` : d.name, d)),
  ];
}

/** A fact or a school figure as the check is shown it, by a name of its own. */
interface ToCheck {
  id: string;
  fact: string;
  figure: string;
  source: string;
  quote: string;
}

/** Everything of a research that rests on a page: facts as f1…, the state's figure as s0, districts as s1…. PURE. */
function toCheck(research: AreaResearch): ToCheck[] {
  const s = research.schools;
  const of = (id: string, name: string, f: AreaSchoolFigure): ToCheck => ({
    id,
    fact: `${name}: ${s?.measure ?? 'the measure'} was ${f.figure}.`,
    figure: f.figure,
    source: f.url ?? '',
    quote: f.quote ?? '',
  });
  return [
    ...research.facts.map((f, i) => ({
      id: `f${i + 1}`,
      fact: f.fact,
      figure: f.figure ?? '',
      source: f.url ?? '',
      quote: f.quote ?? '',
    })),
    ...(s?.state ? [of('s0', 'The state as a whole', s.state)] : []),
    ...(s?.districts ?? []).map((d, i) => of(`s${i + 1}`, d.name, d)),
  ];
}

/**
 * The check of a research against its pages (phase1407): a second run, which
 * reads. A film prints these figures on its pictures, and the ask of before
 * had let through an agent's page and a figure a page did not hold. Zillow's
 * and Redfin's own data on home values are sources by the ask, and the check
 * is told so: tried without it, it dropped every Zillow value of an area as
 * "a brokerage's". PURE.
 */
export function buildAreaResearchCheckPrompt(
  area: { name: string; state: string | null },
  research: AreaResearch,
): string {
  return `Each of these facts about ${area.name}, a metropolitan area${area.state ? ` in ${area.state}` : ''}, is to be said in a short film, its figure printed on screen. Open the page given as each one's source, read it, and hold the fact against it.

Answer one of four for each:
- "ok": the page says it, figure and year. Other words than the page's are no fault.
- "fix": the figure or the date is not the page's. Give the fact again with the page's own, and the figure as a card prints it.
- "drop": the page does not say it; or the page is an estate agent's or a broker's own page for their business, a page for one home (a listing, a recorded sale), or a site that scores or ranks places by itself. Zillow's and Redfin's own data on a city's home values are sources and are not dropped for whose they are.
- "closed": the page would not open, or cannot be read.

JSON only, one entry for every id:
{"facts":[{"id":"f1","verdict":"ok"},{"id":"f2","verdict":"fix","fact":"","figure":"","wrong":"what was wrong, in ten words"},{"id":"f3","verdict":"drop","wrong":"why, in ten words"}]}

FACTS
${JSON.stringify(toCheck(research), null, 1)}`;
}

export interface AreaResearchChecked {
  research: AreaResearch;
  fixed: number;
  dropped: number;
  /** Pages that would not open: those facts stand unread. */
  closed: number;
}

/**
 * The check's answer applied: a fact its page does not say leaves the
 * research, one put right takes the page's figure, every other stands. A
 * district put right takes the figure alone. Throws when the answer holds no
 * verdict at all, so that a research is not kept unchecked. PURE.
 */
export function checkedAreaResearch(research: AreaResearch, answer: string): AreaResearchChecked {
  const said = new Map<string, Record<string, unknown>>();
  const start = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  if (start >= 0 && end > start) {
    let facts: unknown;
    try {
      facts = (JSON.parse(answer.slice(start, end + 1)) as { facts?: unknown }).facts;
    } catch {
      facts = null;
    }
    for (const f of Array.isArray(facts) ? facts : [])
      if (f && typeof f === 'object' && typeof (f as { id?: unknown }).id === 'string')
        said.set((f as { id: string }).id, f as Record<string, unknown>);
  }
  const asked = toCheck(research);
  if (asked.length > 0 && !asked.some(({ id }) => said.has(id)))
    throw new Error('the check of the research gave no verdict');
  let fixed = 0;
  let dropped = 0;
  let closed = 0;
  /** What becomes of one: null when it goes, else the figure to keep and, for a fact, its sentence. */
  const held = (id: string): { fact?: string; figure?: string } | null => {
    const a = said.get(id);
    const verdict = text(a?.verdict);
    if (verdict === 'drop') {
      dropped += 1;
      return null;
    }
    if (verdict === 'closed') closed += 1;
    if (verdict === 'fix' && (text(a?.fact) || text(a?.figure))) {
      fixed += 1;
      return {
        ...(text(a?.fact) ? { fact: text(a?.fact) } : {}),
        ...(text(a?.figure) ? { figure: text(a?.figure) } : {}),
      };
    }
    return {};
  };
  const facts = research.facts.flatMap((f, i): AreaFact[] => {
    const h = held(`f${i + 1}`);
    return h ? [{ ...f, ...h }] : [];
  });
  const s = research.schools;
  const figureOf = <T extends AreaSchoolFigure>(id: string, f: T): T | null => {
    const h = held(id);
    return h ? { ...f, ...(h.figure ? { figure: h.figure } : {}) } : null;
  };
  const state = s?.state ? figureOf('s0', s.state) : null;
  const schools: AreaSchools | undefined = s && {
    run: s.run,
    measure: s.measure,
    ...(state ? { state } : {}),
    districts: s.districts.flatMap((d, i) => figureOf(`s${i + 1}`, d) ?? []),
  };
  return {
    research: { ...research, facts, ...(schools ? { schools } : {}) },
    fixed,
    dropped,
    closed,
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
