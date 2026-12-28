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
 *   · A CITY was asked what living in it gives or costs that the next city
 *     over does not, by a list of eight things. Owner 2026-12-25, of what came
 *     back: 「太细枝末节 对moving无关痛痒 需要重新做」. Its ask since phase1384
 *     is the one he settled over six rounds on ten cities (2026-12-28,
 *     `/demos/city-facts-v1` to `-v6`): what a mover would learn only after
 *     six months, held against the cities beside it, by nine questions —
 *     where life happens, which part of the city to look in, the lines that
 *     cut it, what owning costs against next door, an ordinary week, what one
 *     can do here only, three years on, the schools in public figures and in
 *     how they work, and where the work is. It writes its facts in plain
 *     words itself, and each is then held against its page, as a community's.
 *     It is told what the city's page prints already — rankings, history,
 *     what is being built — so that none of it comes back as a fact.
 *   · A METRO AREA is asked what a family moving in from another state learns
 *     in its first year: what the state and the counties take, bringing a car,
 *     how a purchase works, how homes are built, schools as a system, who
 *     sells power and gas, getting about, the year's weather, how the area is
 *     spoken of.
 *
 * Never, at any level: who lives there, crime, a word of ours for how good
 * the schools are, a home price, a drive in minutes
 * (`packages/shared/src/lenses.ts` has why). A city's schools may be told in
 * the state's or the district's own figures (owner 2026-12-28: 「可以不说好坏
 * 但是可以展示一些公开的数据侧面反映好坏」).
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
  OWN_LINES_ASKED,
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

/**
 * A city's facts asked for by themselves: version 1 of the track, the first
 * for production (phase1384). An answer names the cities it weighed this one
 * against ("beside"), the test each fact passed ("test") and the question it
 * answers ("q"): all three are there to make the ask choose, and none is kept.
 * The facts come back in plain words (`CITY_ASK_IN_PLAIN_WORDS`) and are then
 * held against their pages (`facts-check.ts`).
 */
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
  const printed = alreadyPrinted(ctx.printed);
  const onPage = printed ? `\nOn this city's page already:${printed}` : '';
  return `A home buyer who does not know ${ctx.name} has just watched a film of it and liked
it. They are choosing a city to move to: this one, or one of the cities beside
it. Find what they would otherwise learn only after living there for six
months — what would make them choose ${ctx.name}, and what might make them cross it
off.

City: ${ctx.name}, ${ctx.state ?? 'GA'}${county}${ctx.website ? `\nIts website: ${ctx.website}` : ''}

FIRST, THE CITIES BESIDE IT
Name the two to four cities a mover would weigh against this one: its
neighbours of about its size and kind. Give them in "beside". Everything below
is asked against them.

WHERE TO LOOK
The city's own pages: its comprehensive plan (it records what residents asked
for and what they complain of), its budget and tax pages, utilities, parks and
events, the council's agendas of the last two years. The county tax office.
The school district's own pages on which district covers what. The state road
department's and the transit agency's project pages. The local newspaper, for
what residents argue about. A forum may tell you what to look up; the fact
must rest on one of the pages above.
A listing portal (Zillow, Redfin, Realtor.com, Homes.com, Compass) is not a
source, nor is an agent's or a broker's page, nor a site that scores towns by
itself (Niche, AreaVibes and the like).

NINE QUESTIONS — most facts are answers to these
1. WHERE DOES LIFE HAPPEN HERE? Whether the city has a centre people go to —
   an old square, a main street, a town centre built new — or none, and where
   people go instead. Along which roads the groceries and the restaurants
   are. What one can reach on foot or by bike, and from which part of the
   city: a trail that links homes to the centre, sidewalks that stop.
2. WHICH PART OF IT WOULD I LOOK IN? What choices a buyer really has here:
   where the older houses on big wooded lots are, the townhomes over shops,
   the streets with porches and sidewalks; what kind of home is hard to find
   here. Look for the choice between two parts of town a newcomer would take
   for alike. Give each part the name people there use, so the buyer can find
   it on a map. A part is a side of town or a district that many
   neighbourhoods share, never one subdivision: what a single neighbourhood
   has or charges belongs to that neighbourhood's own page.
3. WHICH SIDE OF WHAT LINE? The lines that cut the city: a county line, the
   city limits against the mailing address, a river, a rail line, an
   interstate. Say what changes for a home on the other side: the tax bill,
   who serves it.
4. WHAT DOES OWNING HERE COST, OR SPARE, THAT IT DOES NOT NEXT DOOR? A city
   tax on top of the county's, or none; a tax break at an age and what it
   takes off the bill; a limit on how fast a home's taxed value may rise; the
   sales tax; power or gas sold by the city itself; a fee the neighbours do
   not charge. A rate with its year, beside the neighbour's where a page
   gives both.
5. WHAT DOES AN ORDINARY WEEK RUN INTO? The one road everyone takes and where
   it backs up; trains that block the crossings or sound their horns at
   night; the few bridges over the river; lanes being built until a given
   year; jets from a base or an airport; the event days of a stadium or an
   amphitheatre; no train or bus at all. What residents bring to the council
   again and again.
6. WHAT CAN YOU DO HERE THAT YOU CANNOT IN THE NEXT CITY? Float down the river
   from a city park, carry a drink around downtown, drive a golf cart to
   dinner, hear a band on the square every week of summer, ride a greenway
   into the next county; pools, camps and tickets at a resident's price, or
   sold to residents first.
7. WHAT WILL HAVE CHANGED IN THREE YEARS, beyond what its page already names?
   A centre to be built where there is none, a vote on transit, a road to be
   widened, land the city is taking in, a hospital or a campus on its way.
   Say which of four it is — proposed, approved, being built, finished — and
   when, by the page's own date. A proposal over two years old is looked up
   again: say what became of it, or leave it out.
8. WHAT ARE THE SCHOOLS LIKE, IN FIGURES AND IN HOW THEY WORK? Public figures
   a buyer can judge by, from the state's education department or the
   district itself: test results, SAT or ACT averages, courses taken for
   college credit, pupils to a teacher, spending per pupil, schools over
   their capacity. Each with its year, beside the state's figure or the next
   district's where the same page gives both. The figure speaks: never a
   word of yours for how good a school is, and never a figure of who the
   pupils are. And how they work: a district of the city's own or the
   county's, transfers, charter and magnet schools, a lottery, who pays
   school tax and who is spared it. Never which part of the city goes to
   which school. A test score — an SAT or ACT average, a share who passed —
   carries its two numbers in "score": the school's or the district's, and
   the state's for the same year. The numbers decide which list it goes
   under, not you.
9. WHERE IS THE WORK? The largest employers in the city by name, with how
   many each employs: the city's yearly financial report lists its ten
   principal employers, and its economic development office the head offices
   there and who is arriving or leaving. The industries the jobs are in —
   health care, technology, manufacturing, logistics, government — and which
   is the largest. How many jobs the city holds in all, beside how many of
   its residents work. Whether most residents work in the city or leave it
   each morning, and for where. The districts where the offices and plants
   stand, by name. Every figure with its year.

WHAT EARNS A LINE
A mover reading it would say one of these. Name which, in "test"; a fact that
earns none is not written, however true:
- "surprise": I did not know that, and would not have guessed it
- "delight": that makes me want to live here
- "dealbreaker": knowing that, I might choose the next city instead
- "daily": that would touch most of my weeks here
- "money": that changes what owning here costs me
Then put the next city's name in the line. If it reads as well there, find the
difference that matters or drop it: that the city has parks, a police force, a
farmers market or a festival is nothing by itself. The small print of a
rule is nothing; a rule that stops what many people do is something. What is
so of the whole metro area or the whole state belongs to the area's page, not
here. And what a mover would shrug at earns none: the chores of setting up
house, small savings, routine rules, one-off disruptions.
Three things are so of nearly every city here, and are written only with what
sets this city apart from those beside it: that most residents work elsewhere
(written with a share or a destination unlike its neighbours'), that sidewalks
stop somewhere (written of a named road or part of the city), and that a city
tax comes on top of the county's (written with the rate beside a neighbour's).

NOT FACTS — the buyer has these on the page already, or they tell nothing
Its population and growth, incomes, home values and rents. The schools'
rankings and graduation rates; and never a school as "zoned" for or
"assigned" to an address. The drive to work or to anywhere, in minutes. Its
rankings and its history.${onPage}
Who lives there; how safe it is; crime: the page has the official count,
and no word of yours is added to it. A page's praise: charming, vibrant,
family-friendly, award-winning.

TWO LISTS
"good" (Good to know): up to ${OWN_LINES_ASKED} a mover is glad of. "watch" (Trade-off): up to
${OWN_LINES_ASKED} a resident lives with. In each, the one that would most change a mover's
mind comes first: the phone shows only the first two before a tap, so those
two are the ones a mover most needs, and not two of one kind. Where the pages
give them, the lists hold a school figure (question 8) and at least two facts
of work (question 9): who the large employers are, and what kind of jobs the
city has and how many. Fewer is fine, none is fine: only what a page says,
never a guess, and never what a page does not say.

HOW EACH IS WRITTEN — it goes on the buyer's phone as it comes back from you; nobody rewrites it.
The buyer sees only "line"; "why" opens on a tap.
- "line": what it means for the person living there, in everyday words, as you would say it to a friend moving in
  from another state. ${OWN_LINE_MAX} characters at most, no full stop. Something they can picture: what they would do, see, pay
  or run into, with the thing's own name or number where the page gives one. "No city tax on top of the county's",
  not "Zero municipal millage". "Freight trains cut through downtown", not "At-grade rail crossings". "An address
  here may be outside the city", not "Mailing address vs city limits".
- No word a first-time buyer has to look up: millage, homestead, ad valorem, unincorporated, annexation, ordinance,
  franchise fee. Say what it is: "a yearly tax break for living in the home you own", "outside any city". A park,
  road or building by name only with what it is, unless everyone in the area knows it.
- "why": one or two plain sentences, ${OWN_WHY_MAX} characters at most, that add what the line does not: how much, how long,
  who it applies to, what it is, or how the next city differs. Never the line again; never "the city's website
  states".
- A line that only says something "depends" or "varies" tells nothing: find what is so and say that.
- Only what the page says. Add no cause, figure or consequence it does not give, and read your "line" alone before
  you keep it: it must not be taken for more than the page says.
- When only part of the city is meant, say "parts of the city", and name the part in "why".
- What can go out of date carries its date in "why": the month and year of a vote or a plan, the year of a rate.
  A count or a share more than five years old is not written.
- How far is said in miles or blocks, never in minutes. "Households" or "parents", not "families".
- "source": the full web address of the page that says it.

OUTPUT — JSON only, no fences, no preamble
{"beside":["",""],"good":[{"line":"","why":"","source":"https://","test":"delight","q":5}],"watch":[{"line":"","why":"","source":"https://","test":"daily","q":4}]}
"q" is the number of the question the fact answers, 0 when it answers none.
A fact that states a test score also has "score":{"here":1181,"state":1029}; "state" is null where no page gives the state's.`;
}

/**
 * A city's answer with each test score under the list its two numbers put it
 * in (phase1393). Owner 2026-12-28, of fifteen cities whose school score the
 * ask had put under Trade-off by its own choice: the code decides, by the rule
 * he gave the crime line — under the state's figure, Trade-off; at it or over,
 * Good to know. A score with no state figure beside it is Good to know: with
 * nothing to hold it against, no list says it is poor. A fact that moves takes
 * the place it had in its own list. PURE.
 */
export function scoresPlaced<T extends { good?: unknown; watch?: unknown }>(raw: T): T {
  const lists = { good: [] as unknown[], watch: [] as unknown[] };
  const moved: Array<{ to: 'good' | 'watch'; at: number; item: unknown }> = [];
  for (const side of ['good', 'watch'] as const) {
    const items = Array.isArray(raw[side]) ? (raw[side] as unknown[]) : [];
    items.forEach((item, at) => {
      const score = (
        item && typeof item === 'object' ? (item as { score?: unknown }).score : null
      ) as {
        here?: unknown;
        state?: unknown;
      } | null;
      const here = typeof score?.here === 'number' ? score.here : null;
      const state = typeof score?.state === 'number' ? score.state : null;
      const to = here === null ? side : state !== null && here < state ? 'watch' : 'good';
      if (to === side) lists[side].push(item);
      else moved.push({ to, at, item });
    });
  }
  for (const m of moved) lists[m.to].splice(Math.min(m.at, lists[m.to].length), 0, m.item);
  return { ...raw, good: lists.good, watch: lists.watch };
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
