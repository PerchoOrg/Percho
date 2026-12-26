/**
 * A city's and a metro area's facts — Good to know, Trade-off — as a
 * community has them (phase1307).
 *
 * Owner 2026-12-25, of the audit's plan: 「facts需要加到所有层级 都会区和city你先
 * 设计prompt」. The two asks below are the ones drafted for him that day. They
 * follow what he settled for a community (`own-lines.ts`): asked alone, by a
 * list of things to look for, five a side with the most telling first, each
 * with the page that says it; then put in plain words by the same pass
 * (`plain-facts.ts`), with the level's own examples and its own "true of
 * nearly every…".
 *
 *   · A CITY is asked what living in it gives or costs that the next city over
 *     does not: its limits against its mailing address, what it bills, who
 *     serves a home, its school district as a district, rules of its own, what
 *     crosses it, getting about without a car, what it puts on. It is told
 *     what the city's page prints already — rankings, history, what is being
 *     built — so that none of it comes back as a fact.
 *   · A METRO AREA is asked what a family moving in from another state learns
 *     in its first year: what the state and the counties take, bringing a car,
 *     how a purchase works, how homes are built, schools as a system, who
 *     sells power and gas, getting about, the year's weather, how the area is
 *     spoken of.
 *
 * Never, at any level: who lives there, crime, how good the schools are, a
 * home price, a drive in minutes (`packages/shared/src/lenses.ts` has why).
 *
 * Nothing here reaches a buyer yet. What is found is kept (`city_facts`,
 * `metro_area_facts`) and shown on /review; a page prints it when the owner
 * has seen what comes back.
 *
 * PURE. Change what an ask says and `versions.test.ts` wants a new row for
 * its track (`city.facts`, `area.facts`: the ask and the plain-words pass are
 * one track a level since phase1315).
 */
import {
  NOT_WORTH_A_LINE,
  OWN_LINES_MAX,
  OWN_LINE_MAX,
  OWN_WHY_MAX,
  PLAIN_FACT_RULES,
} from './own-lines';

/** Whose facts: the three levels of `lib/content/parts.ts`. */
export type FactsLevel = 'community' | 'city' | 'area';

const OUTPUT = `OUTPUT — JSON only, no fences, no preamble
{"good":[{"line":"","why":"","source":"the address of the page that says it"}],"watch":[{"line":"","why":"","source":"the address of the page that says it"}]}`;

/** What a city's page prints already (its `profile` step): a fact may not say it again. */
export interface CityPagePrints {
  rankings: string[];
  history: string[];
  planning: string[];
}

const words = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const listOf = (v: unknown): Record<string, unknown>[] =>
  (Array.isArray(v) ? v : []).filter(
    (x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object',
  );

/**
 * The rankings, history and plans of a city's fundamentals, each as a few
 * words: `step_results.profile.fundamentals` of its run, or the city's own
 * `profile`. Anything not shaped as a profile is nothing printed. PURE.
 */
export function printedOnCityPage(fundamentals: unknown): CityPagePrints {
  const f = (fundamentals && typeof fundamentals === 'object' ? fundamentals : {}) as Record<
    string,
    unknown
  >;
  const some = (xs: string[]) => [...new Set(xs.filter(Boolean))].slice(0, 8);
  return {
    rankings: some(
      listOf(f.rankings).map((r) =>
        [words(r.rank), words(r.title), words(r.scope)].filter(Boolean).join(' '),
      ),
    ),
    history: some(
      listOf(f.history).map((h) =>
        [words(h.year), words(h.short) || words(h.text).slice(0, 60)].filter(Boolean).join(' '),
      ),
    ),
    planning: some(listOf(f.planning).map((p) => words(p.title))),
  };
}

function alreadyPrinted(printed: CityPagePrints | undefined): string {
  const said = [
    ['Its rankings', printed?.rankings],
    ['Its history', printed?.history],
    ['Planned or being built', printed?.planning],
  ] as const;
  const lines = said.flatMap(([name, list]) =>
    list && list.length > 0 ? [`- ${name}: ${list.join('; ')}`] : [],
  );
  return lines.length > 0 ? `\n${lines.join('\n')}` : '';
}

/** A city's facts asked for by themselves. */
export function buildCityFactsPrompt(ctx: {
  name: string;
  state: string | null;
  county?: string | null;
  /** The city's own site, where Percho has it. */
  website?: string | null;
  printed?: CityPagePrints;
}): string {
  const county = ctx.county?.trim()
    ? ` (${ctx.county.trim().replace(/\s+county$/i, '')} County)`
    : '';
  return `You are finding what a buyer should know about one city before choosing it
over the cities next to it.

City: ${ctx.name}, ${ctx.state ?? 'GA'}${county}${ctx.website ? `\nIts website: ${ctx.website}` : ''}
Already on its page, do not repeat: its rankings, its history, its population,
home prices, school ratings, drive times, crime, and what is planned or being
built.${alreadyPrinted(ctx.printed)}

Read the city's own pages (code of ordinances, utilities and billing, taxes,
sanitation, parks and recreation, permits), the county tax office's and the
school district's. From these:
Up to ${OWN_LINES_MAX} things living in this city gives that the next city over does not
("good"), and up to ${OWN_LINES_MAX} an owner here pays or lives with ("watch"), the most
telling first in each. Each is a fact about the CITY in a few words, no full
stop ("No city property tax", "Own school district"), with one plain sentence
of why and the page that says it.
Never who lives there, crime, how good the schools are, a home price, a drive
time or a ranking. A listing portal's page (Zillow, Redfin, Realtor.com,
Homes.com, Compass), a real estate agent's page and a site that scores towns
by itself are not sources. Fewer is fine, none is fine; never guess.
Look for each of these in turn, and write down what the pages say of it:
- city limits and the mailing address: whether an address with the city's
  name can lie outside the city, which counties the city lies in, and what
  differs on each side (the tax bill, the schools, who picks up the trash)
- what an owner pays here that the next city's owner does not, or is spared:
  a city property tax or none, a fee on the water bill, an exemption of its
  own at an age. A rate only with its year
- who serves a home: the city's own police, fire, water, sewer and trash
  pickup, the county's, or a company the owner hires; streets on septic tanks
- its schools as a district: the city's own or the county's, and what follows
  (who may enrol, a transfer rule). Never how good they are
- rules of its own the next city does not have: renting a home out by the
  night, golf carts on streets, drinks carried downtown, trees that may not
  be cut, boats and trailers in a driveway
- what stands in it or crosses it: a rail line and its crossings, a flight
  path, a lake or river and who controls its shore, a quarry, a landfill
- getting about without a car: trains or buses that reach it, or none; a
  trail network; a centre one can walk
- what the city puts on for the people who live there: concerts, a market,
  pools and camps at a resident's rate, and what closes roads when it happens

${OUTPUT}`;
}

/** A metro area's facts asked for by themselves. */
export function buildAreaFactsPrompt(ctx: {
  name: string;
  /** Its core city and that city's state. */
  coreCity?: string | null;
  state: string | null;
  /** The Census Bureau's name for it: "Atlanta-Sandy Springs-Roswell, GA". */
  censusName?: string | null;
  /** Every state it lies in. */
  states?: readonly string[];
  /** How many counties it has. */
  counties?: number;
}): string {
  const core = [ctx.coreCity, ctx.state].filter(Boolean).join(', ');
  const census = ctx.censusName
    ? `; the Census Bureau's "${ctx.censusName}" metropolitan area`
    : '';
  const counties = ctx.counties ? `, ${ctx.counties} counties` : '';
  const more = (ctx.states ?? []).filter((s) => s !== ctx.state);
  const reach = more.length > 0 ? `; it reaches into ${more.join(', ')}` : '';
  return `You are finding what a family moving to ${ctx.name} from another state should
know before it chooses where in the area to live: what people who moved here
learned in their first year.

Area: ${ctx.name}${core ? ` (${core})` : ''}${census}${counties}${reach}
Already in its film, do not repeat: home prices, drive times, the names of
its parts and cities, rankings, crime.

Read the state's own pages (revenue, motor vehicles, education, the utility
regulator), the counties' tax offices, the transit agency's, the airport's,
the weather service's, and the state REALTOR association's on how a purchase
works. From these:
Up to ${OWN_LINES_MAX} things the area gives that most large American metro areas do not
("good"), and up to ${OWN_LINES_MAX} a newcomer pays, waits for or lives with ("watch"), the
most telling first in each. Each is a fact about the AREA in a few words, no
full stop ("One-time tax on a car brought in", "Free pre-K by lottery"), and
must be so across the area, or name the counties it is so in; one plain
sentence of why and the page that says it.
Never who lives there, crime, how good the schools are, a home price or a
drive time. A listing portal's page, a real estate agent's page and a site
that scores places by itself are not sources. Fewer is fine, none is fine;
never guess.
Look for each of these in turn, and write down what the pages say of it:
- what the state and the counties take: income tax, sales tax, how a home is
  assessed, which exemption an owner must apply for and by when, what is
  spared at an age. Rates with their year
- bringing a car: the tax or fee when it is registered here, emissions tests
  and where they apply, the deadline for a licence
- how buying a home works differently here: who closes the sale, the days a
  buyer has to back out, what a buyer is usually asked to pay for
- how homes are built here: basements or slabs, septic outside the cities,
  an association with a pool as the usual form, what the ground and the
  climate do to a house
- schools as a system: districts by county or by city, what an address
  decides, what the state pays for. Never how good they are
- power, gas, water, trash and internet: who sells each, whether the buyer
  chooses the seller, what is hired privately outside a city
- getting about: how far trains and buses reach, toll lanes and the pass
  they need, the airport and how it is reached
- the year's weather and what comes with it: the hot months, pollen, storms,
  snow or ice and what the area does when it comes
- how the area is spoken of and governed: the names locals use for its
  parts, land outside any city, a mailing address that is not a city

${OUTPUT}`;
}

// ─── the plain words, by level (`plain-facts.ts`) ──────────────────────────────

const CITY_RULES = `- "line": what it means for the person living there, in everyday words, as you would say it to a friend who has never
  bought a home here. ${OWN_LINE_MAX} characters at most, no full stop. Say what they can do, cannot do, pay, or live next to.
  "No city tax on top of the county's", not "Zero municipal millage". "Trash pickup is yours to hire", not
  "No municipal sanitation service". "An address here may be outside the city", not "Mailing address vs city limits".
- No word a first-time buyer has to look up: millage, homestead, ad valorem, unincorporated, annexation, ordinance,
  franchise fee, stormwater utility. Say what it is: "a yearly tax break for living in the home you own", "outside
  any city". A park, road or building by name only with what it is, unless everyone in the area knows it.
- The city's own name is the city, never a street, a school or the county of that name, whatever it sounds like.
- "why": one or two plain sentences, ${OWN_WHY_MAX} characters at most, that add what the line does not: how much, how long,
  who it applies to, or what it is. Never the line again; never "the city's website states" or "the ordinance provides".
- Never who lives there, never "safe" or crime, never a drive in minutes, never how good the schools are, never a
  school as "zoned" or "assigned".`;

const AREA_RULES = `- "line": what it means for someone who has just moved there, in everyday words, as you would say it to a friend
  moving in from another state. ${OWN_LINE_MAX} characters at most, no full stop. Say what they can do, cannot do, pay, wait for
  or live with. "Bringing a car costs a one-time tax", not "Title ad valorem tax". "You pick your own gas company",
  not "Deregulated natural gas market". "Trains reach only two counties", not "Limited heavy rail coverage".
- No word a newcomer has to look up: ad valorem, millage, homestead, unincorporated, deregulated, marketer, due
  diligence, CBSA. Say what it is. A road, a pass or an agency by name only with what it is, unless everyone in the
  country knows it.
- The area's own name is the whole metro area, never its core city alone.
- "why": one or two plain sentences, ${OWN_WHY_MAX} characters at most, that add what the line does not: how much, how long,
  who it applies to, or what it is. Never the line again; never "the department states" or "state law provides".
- Never who lives there, never "safe" or crime, never a drive in minutes, never how good the schools are, never a
  school as "zoned" or "assigned".`;

const CITY_NOT_WORTH = `- It is so of nearly every city near it: said of the next city over, the sentence would still be true. There is a
  city hall, a police department and parks; a fence needs a permit; a tax bill comes each year. What only this city
  has is not this: no city tax at all, a school district of its own, trash an owner must hire.
- It means nothing for someone living there: they could not say from it what they would do, pay, be kept from or live
  next to. The year the city was chartered, how many sit on its council, an award it won, whom it hires.`;

const AREA_NOT_WORTH = `- It is so of nearly every large metro area in the country: said of most others, the sentence would still be true.
  Roads are slow at rush hour, there is an airport, a home is taxed each year, summers are warm. What someone from
  another state would not expect is not this: a one-time tax on a car brought in, a gas company the buyer chooses.
- It means nothing for someone living there: they could not say from it what they would do, pay, wait for or live
  with. How many counties the area has, its rank by population, a company that has its head office there.`;

/** How a level's facts are spoken of in the wording pass, and the key each is named by in its JSON. */
export const FACTS_WORDS: Record<
  FactsLevel,
  {
    things: string;
    a: string;
    key: string;
    rules: string;
    notWorth: string;
    partial: string;
  }
> = {
  community: {
    things: 'neighbourhoods',
    a: 'a neighbourhood',
    key: 'neighbourhood',
    rules: PLAIN_FACT_RULES,
    notWorth: NOT_WORTH_A_LINE,
    partial:
      'When only part of the neighbourhood is meant, say "some homes" or "one section", and name the section in "why".',
  },
  city: {
    things: 'cities',
    a: 'a city',
    key: 'city',
    rules: CITY_RULES,
    notWorth: CITY_NOT_WORTH,
    partial:
      'When only part of the city is meant, say "parts of the city", and name the part in "why".',
  },
  area: {
    things: 'metro areas',
    a: 'a metro area',
    key: 'area',
    rules: AREA_RULES,
    notWorth: AREA_NOT_WORTH,
    partial:
      'When only some of its counties are meant, say "in some counties", and name them in "why".',
  },
};
