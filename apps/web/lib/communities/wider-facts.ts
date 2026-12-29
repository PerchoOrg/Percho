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
 *   · A METRO AREA was asked what a family moving in from another state
 *     learns in its first year, by a list of nine things; he refused that with
 *     the city's (「同样的 需要改进」). Of a first try made from the city's ask
 *     (2026-12-28, `/demos/area-facts-v1`): 「不要模仿city 要重新开始想这个问题 …
 *     你觉得mover会在意什么 什么信息可以帮他做决策？比如对我天气是很重要的因素」.
 *     Its ask since phase1399 starts from the two things a mover decides —
 *     whether to move here, and which side of the area to live on — and has
 *     one test: could the fact change the decision to move, the budget, or
 *     where they look. Its facts are in eight groups, each always answered
 *     (`AREA_FACT_TOPICS`; 「主题分组好」), weather among them (「可以」); what
 *     everyone there knows is not left out, since the reader does not; every
 *     fact stands on its own measure, since we do not know the reader's home
 *     or budget (「假设我们不知道预算」); a fact that is neither good nor a
 *     trade-off is "good" (「中性的放good to know」). One ask an area (「不用单独
 *     问 太慢」), written in plain words by the ask and held against its pages
 *     as a city's. Settled over `/demos/area-facts-v2` and `-v3`.
 *     What homes cost county by county, the yearly tax on one and a district's
 *     public figures are not the ask's: the first two are to be written by
 *     code from the Census Bureau's figures, the third is its city's.
 *
 * Never, at any level: who lives there, crime, a word of ours for how good
 * the schools are, a home's price, a drive in minutes
 * (`packages/shared/src/lenses.ts` has why). A city's schools may be told in
 * the state's or the district's own figures (owner 2026-12-28: 「可以不说好坏
 * 但是可以展示一些公开的数据侧面反映好坏」).
 *
 * What is found is kept (`city_facts`, `metro_area_facts`) and shown on
 * /review. A city's page prints its own (phase1386), and an area's (phase1461).
 *
 * PURE. Change what an ask says and `versions.test.ts` wants a new row for
 * its track (`city.facts`, `area.facts`: the ask and the plain-words pass are
 * one track a level since phase1315).
 */
import {
  NOT_WORTH_A_LINE,
  OWN_LINES_ASKED,
  OWN_LINE_MAX,
  OWN_WHY_MAX,
  PLAIN_FACT_RULES,
} from './own-lines';

/** Whose facts: the three levels of `lib/content/parts.ts`. */
export type FactsLevel = 'community' | 'city' | 'area';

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

/**
 * The groups an area's facts are in, in the order its page shows them: the
 * four that bear on moving here, then the four that bear on which side.
 */
export const AREA_FACT_TOPICS = [
  'weather',
  'costs',
  'work',
  'life',
  'sides',
  'homes',
  'getting-about',
  'schools',
] as const;
export type AreaFactTopic = (typeof AREA_FACT_TOPICS)[number];

/**
 * An area's answer as the two lists every level's facts are kept in, each
 * fact with its group: the ask gives one list, a fact's side on the fact. A
 * fact of no group is not kept. PURE.
 */
export function areaAnswer(raw: unknown): {
  good: Record<string, unknown>[];
  watch: Record<string, unknown>[];
} {
  const facts = listOf((raw as { facts?: unknown } | null)?.facts).filter((f) =>
    (AREA_FACT_TOPICS as readonly string[]).includes(words(f.topic)),
  );
  const inOrder = [...facts].sort(
    (x, y) =>
      AREA_FACT_TOPICS.indexOf(words(x.topic) as AreaFactTopic) -
      AREA_FACT_TOPICS.indexOf(words(y.topic) as AreaFactTopic),
  );
  return {
    good: inOrder.filter((f) => f.side === 'good'),
    watch: inOrder.filter((f) => f.side !== 'good'),
  };
}

/**
 * A metro area's facts asked for by themselves: version 1 of the track, the
 * first for production (phase1399). The answer names the area's sides
 * ("sides") and, for each fact, which of the three things it could change
 * ("changes"): both are there to make the ask choose, and neither is kept.
 * The facts come back in plain words and are then held against their pages
 * (`facts-check.ts`).
 */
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
  /** Its regional planning commission's site, where Percho has it. */
  website?: string | null;
}): string {
  const core = [ctx.coreCity, ctx.state].filter(Boolean).join(', ');
  const census = ctx.censusName
    ? `; the Census Bureau's "${ctx.censusName}" metropolitan area`
    : '';
  const counties = ctx.counties
    ? `, ${ctx.counties} ${ctx.counties === 1 ? 'county' : 'counties'}`
    : '';
  const more = (ctx.states ?? []).filter((s) => s !== ctx.state);
  const reach = more.length > 0 ? `; it reaches into ${more.join(', ')}` : '';
  const site = ctx.website ? `\nIts regional planning commission: ${ctx.website}` : '';
  return `Someone in another state is deciding two things: whether to move to ${ctx.name},
and if they do, which side of it to live on. They have watched a film of it
and liked it. They have never lived there. We do not know where they come
from, what they earn or what they can spend.

Write the Facts of the area's page for them.

Area: ${ctx.name}${core ? ` (${core})` : ''}${census}${counties}${reach}${site}

THE ONE TEST
A fact is written only if it could change one of three things for this
reader: whether they move here ("move"), what they must budget ("budget"), or
where in the area they look for a home ("where"). Name which, in "changes". A
fact that could change none of the three is not written, however true or
curious.

WHAT THIS READER DOES NOT KNOW
What everyone who lives here knows is exactly what this reader does not. Never
leave a thing out because it is well known here: how hot the summer is and
for how long, that nothing can be done without a car, that the area is sixty
miles across. And since we do not know their home, every fact stands on its
own measure — how many, how much, how far in miles, in which months — so that
they can hold it against home; where the same page gives the country's figure
or another large area's, put it in "why".

EIGHT GROUPS — every group is answered, with two to four facts each; weather may
have five
In each group the fact that would most change the reader's mind comes first.
Something that is coming — a rail line, a tax voted, an employer arriving —
goes in the group it belongs to, said as proposed, approved, being built or
finished, with the page's own date.

Whether to move here

"weather" — WHAT IS A YEAR HERE LIKE TO LIVE THROUGH?
  The hot season: how many days reach 90°F, or 100°F, in which months, and
  whether the nights cool off; how damp the air is. The cold season: snow and
  ice, how often, and what the area does when it comes. Sun and grey: clear
  days and cloudy ones, days with rain, how early it is dark in December.
  Pollen, smoke, days of bad air. The storms and disasters that come most
  years — hurricanes, tornadoes, ice, wildfire, flood, earthquake — and what
  they do: power out, roads shut. What all this asks of a home and a
  household: air conditioning or none, the summer power bill, the months
  spent outdoors and the months spent in. From the National Weather Service,
  NOAA's climate normals and the state's own pages, each figure with its
  years; the weather station's name goes in "why", never in the line. The
  averages alone do not fill the group: what the area is known for — damp
  heat, pollen, smoke, dark winters, a kind of storm — has a fact of its
  own, with its figure.

"costs" — WHAT DOES LIVING HERE COST, BEYOND THE PRICE OF A HOME?
  The page prints the yearly tax on a typical home, county by county, from
  the Census Bureau: that figure is not written here. First what insuring a
  home costs here and why. Then a state income tax, or none, and what the
  state takes instead; the sales tax; the break for living in the home you
  own and whether it must be applied for, and what is spared at an age; a
  tax on a car brought in, or on a car every year; tolls; power, gas and
  water. Wherever a page gives a rate, turn it into a sum a household would
  pay, on a plain example the reader can scale: "on a $30,000 car, $900".

"work" — COULD I, AND MY PARTNER, FIND WORK HERE?
  The industries the jobs are in and which is the largest. The largest
  employers by name, with how many each employs here. How many jobs the area
  holds, and how that changed in a year. The job centres by name, and on
  which side of the area each stands. Who is arriving, who is leaving or
  cutting. Every figure with its year.

"life" — WHAT WOULD I DO HERE THAT IS WORTH MOVING FOR?
  Mountains, a coast, lakes, a national park: how many miles away. Trails and
  water inside the area. What people here do on a weekend, and in which
  months. Teams, music, food where a figure or a name carries it. The
  airport: how many places it flies to without a stop, and which.

Which side to live on

"sides" — HOW IS THE AREA LAID OUT, AND WHAT DIFFERS FROM SIDE TO SIDE?
  The reader cannot tell one county or suburb from another. Name the area's
  sides as people there name them — inside and outside a ring road, east and
  west of a lake, north and south of a river, the names of its quarters — and
  say what living on each means: which job centres are on it, whether trains
  reach it, what kind of place it is (towers, old streets with sidewalks,
  subdivisions with a pool, lake shore, horse country). The lines between
  them, and what changes when one is crossed. What looks near on a map and is
  not: a bridge, a ferry, a toll, a river with few crossings, a county the
  trains do not enter. How many miles across the area is, and from each side
  to the airport and to the largest job centres. Never who lives on a side.
  Each fact sets two sides against each other, or one side against the rest
  — "Inside the ring road, …; outside it, …" — and never describes one town
  by itself: that belongs to the town's own page.
  This group matters most: four facts where the pages give them.

"homes" — WHAT IS A HOME HERE, FROM SIDE TO SIDE?
  The page prints what a typical home is worth and when it was built, county
  by county, from the Census Bureau: those figures are not written here.
  Write what they do not say. Where the houses with yards are, and where the
  condos and townhomes. How homes here are built and run: basements or
  slabs, an owners' association with a pool as the usual form or a rarity,
  septic tanks outside the cities, air conditioning or none, what the ground
  and the weather do to a house. The reader is buying: never a rent, never
  one listing, never a listing portal's figure.

"getting-about" — HOW WOULD I GET AROUND, DAY TO DAY?
  Whether a household needs a car for each adult, and where it does not. How
  far the trains reach and which counties have none. Which way the rush runs,
  and the roads and crossings where it stands still. Toll lanes: what they
  cost and the pass they need. The airport: on which side it is, and whether
  a train reaches it. Distances in miles, never in minutes.

"schools" — HOW DO SCHOOLS WORK HERE?
  How many school districts the area has, whether they follow the counties or
  the cities, and what an address therefore decides. Transfers, charter and
  magnet schools, a lottery. What the state pays for that others do not: a
  year of school before kindergarten, college credit in high school, college
  tuition. A district's own results are on its city's page: none here.
  Never a word of yours for how good a school or a district is, never a
  figure of who the pupils are, never which address goes to which school.

WHERE TO LOOK
The National Weather Service and NOAA. The state's own pages: revenue,
insurance, education, transportation, labour. The Census Bureau and the
Bureau of Labor Statistics. The regional planning commission and the transit
agencies. The counties' tax offices. The airport. The regional chamber's list
of the largest employers. The area's main newspaper and its public radio
station, for how the sides are spoken of and what residents complain of.
A source is a page that opens and can be read as it stands. For a Census
figure give the county's profile page on censusreporter.org, not a table tool
or a QuickFacts table; where the same thing is on a web page and in a PDF,
give the web page.
A listing portal (Zillow, Redfin, Realtor.com, Homes.com, Compass) is not a
source, nor is an agent's or a broker's page, a moving company's page or a
relocation guide ("moving to…", "things to know before…"), nor a site that
scores places by itself (Niche, AreaVibes and the like).

NEVER
Who lives there, or on which side. How safe it is; crime. The chores of moving
in, the paperwork, routine rules. A ranking or a "best places" list. A page's
praise: booming, vibrant, family-friendly, world-class. A guess: only what a
page says, and never what a page does not say.

GOOD OR TRADE-OFF
Each fact is "good" (Good to know: the reader is glad of it) or "watch"
(Trade-off: a resident lives with it). A plain fact that is neither — how the
area is laid out, how many school districts it has — is "good". A group may
hold both, or only one.

HOW EACH IS WRITTEN — it goes on the reader's phone as it comes back from you; nobody rewrites it.
The reader sees only "line"; "why" opens on a tap.
- "line": what it means for the person living there, in everyday words, as you would say it to a friend moving in
  from another state. ${OWN_LINE_MAX} characters at most, no full stop. Something they can picture or count: what they would do,
  see, pay or run into, with the thing's own name or number. "Trains reach only two of the counties", not "Limited
  heavy rail coverage". "The toll lanes need a pass on the windscreen", not "Transponder required for managed lanes".
- No word a newcomer has to look up: ad valorem, millage, homestead, unincorporated, deregulated, managed lanes,
  MSA. Say what it is: "a yearly tax break for living in the home you own", "outside any city". A road, a pass, an
  agency or a district by name only with what it is, unless everyone in the country knows it.
- The area's own name is the whole metro area, never its core city alone.
- "why": one or two plain sentences, ${OWN_WHY_MAX} characters at most, that add what the line does not: how much, how long,
  in which months, who it applies to, what it is, the country's figure beside it. Never the line again; never "the
  department states".
- A line that only says something "depends" or "varies" tells nothing: find what is so and say that.
- Only what the page says. A sum worked from the page's own rate on a plain example is allowed and must be right;
  add no other figure, cause or consequence the page does not give.
- When only one side or some counties are meant, say so in the line, and name them in "why".
- What can go out of date carries its date in "why": the year of a rate, the month and year of a vote or a plan.
- How far is said in miles, never in minutes. "Households" or "parents", not "families".
- "source": the full web address of the page that says it.

OUTPUT — JSON only, no fences, no preamble
{"sides":["the area's sides, as named"],"facts":[{"topic":"weather","side":"watch","line":"","why":"","source":"https://","changes":"move"}]}
"topic" is one of: ${AREA_FACT_TOPICS.join(', ')}.`;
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
