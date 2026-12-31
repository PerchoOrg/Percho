import type { TourOwnLine } from '@/lib/ai/community-tour-prompt';
import { FACT_TIERS } from '@percho/shared/community-profile';
import { usSpelling } from './us-spelling';

/**
 * What a community has that its neighbours do not, and what an owner lives
 * with — its "Facts" (phase1201; the page's block and the comparison's tab
 * since phase1210).
 *
 * Here is how they are asked for (`buildFactsPrompt`; `facts-ask.ts`), and the rules a line is held to before it is
 * printed (`cleanOwnLines`). What is found is kept in `community_facts` and
 * put in plain words (`plain-facts.ts`, `facts-store.ts`).
 *
 * Nothing from the listing feed goes into a request: no price, size, year or
 * fee. The page prints those from its own figures.
 */

export interface OwnLines {
  good: TourOwnLine[];
  watch: TourOwnLine[];
}

/**
 * As long as a line is ASKED for: two rows of half a phone's width. 34 until
 * phase1276: a label fitted, a sentence did not.
 */
export const OWN_LINE_MAX = 44;
/**
 * As long as a line may be and still be printed (phase1351): three rows of
 * half the narrowest phone, about. Until now a line was refused at its 45th
 * character, and of the first 842 facts of version 1 seven were off their
 * pages for one or two characters, BridgeMill's "Pool, golf and even the
 * playground cost extra" among them. The 44 was a limit of mine. Owner
 * 2026-12-27, asked whose it was: 「好 你来给一个长度限制」. The ask is not
 * changed: a writer still aims at two rows.
 */
export const OWN_LINE_PRINTED_MAX = 56;
export const OWN_WHY_MAX = 160;
/**
 * A side as the asks speak of it: a city's and an area's ask for this many,
 * and a community's ask still says the phone prints this many — which it no
 * longer does (`OWN_LINES_PRINTED`); the sentence is owed to its next version.
 * Three until phase1287 (owner 2026-12-25: 「做」): seven communities of ten had
 * filled the three.
 */
export const OWN_LINES_MAX = 5;
/**
 * A community's side as it is asked for (owner 2026-12-27: 「做 不要漏掉」). With
 * five asked, Big Canoe's answer had the mail one fetches and the trash one
 * carries, and no longer the fee at the purchase: both are worth a line.
 */
export const OWN_LINES_ASKED = 8;
/**
 * A side as a page prints it: every fact kept (phase1354). It printed the
 * first five of the eight until a film was to tell two trade-offs at most and
 * leave the others to the page, and two of Big Canoe's were then nowhere.
 * Owner 2026-12-27: 「全部显示」.
 */
export const OWN_LINES_PRINTED = OWN_LINES_ASKED;

/** How a fact is worded (phase1276; `plain-facts.ts`). */
export const PLAIN_FACT_RULES = `- "line": what it means for the person living there, in everyday words, as you would say it to a friend who has never
  bought a home here. ${OWN_LINE_MAX} characters at most, no full stop. Say what they can do, cannot do, pay, or live next to.
  "Walk to Emory through a tunnel", not "Pedestrian tunnel to Emory". "You can't rent it out for the first year", not
  "Leasing restrictions". "Pool and golf cost extra", not "Separate club membership".
- No word a first-time buyer has to look up: initiation fee, capital contribution, certificate, transfer fee, phase,
  frontage, covenant, corridor, moorings. "HOA" and "HOA dues" are understood. A park, road or building by name only
  with what it is, unless everyone near Atlanta knows it.
- The neighbourhood's own name is a neighbourhood, never a park, lake or road, whatever it sounds like.
- "why": one or two plain sentences, ${OWN_WHY_MAX} characters at most, that add what the line does not: how much, how long,
  who it applies to, or what it is. Never the line again; never "the association describes" or "the page identifies".
- Never who lives there, never "safe" or crime, never a drive in minutes, never a school as "zoned" or "assigned".`;

/**
 * The only two reasons a true fact is left out (owner, 2026-12-25, shown what
 * a wider rule had dropped: 「都同意」). Until then it also went by whether a
 * fact was important, and "Townhomes, Garden homes and Manor homes have
 * different dues" went with the key cards.
 */
export const NOT_WORTH_A_LINE = `- It is so of nearly every neighbourhood: said of most others, the sentence would still be true. Changes to the outside
  of a house need approval, a fence needs a permit, there are dues, a board meets. Unusual strictness is not this: a wait
  of 30 days, a fine for each tree.
- It means nothing for someone living there: they could not say from it what they would do, pay, be kept from or live
  next to. How many units a building has, the day dues are payable, whom the association hires, a gathering held once
  some years ago.`;

/**
 * What a community's facts are asked by: the first ask for production, version
 * 1 of the facts (phase1342; tried as "v6" through phases 1336 to 1340, before
 * the owner said 「这是正式上线的第一版」 and 「把这个facts的prompt 的版本作为v1」).
 * What it finds is then held against its pages (`facts-check.ts`).
 *
 * Owner 2026-12-26, having read the facts kept so far on
 * `/demos/facts-review-v1`: 「facts整体给我的感受太单调 不够生动 buyer没有通过
 * facts知道体验和生活是怎样的」. What they are for, in his words: 「如果我真的搬到
 * 这里，有什么事情是我可能住了半年才会发现的？」. His design is what is asked here:
 *   · the kind of place decides what is looked for first (a lake community's
 *     water, a condo's parking, a new neighbourhood's unbuilt sections) — one
 *     list of seven things had been asked of every place alike;
 *   · four questions before the rest: is what the place shows off the buyer's
 *     to use, what an ordinary day runs into, what will have changed in three
 *     years, what one can do here and nowhere near;
 *   · a fact is written only if a buyer would call it a surprise, a delight, a
 *     dealbreaker, something daily or something that costs — named in "test".
 *     Until now a true fact was left out for two reasons only
 *     (`NOT_WORTH_A_LINE`), and small or dull ones stayed;
 *   · what the app says elsewhere is not a fact: prices, how much the dues
 *     are, school grades, drives, the ordinary pool.
 *
 * Before it: a list agreed on ten communities (phases 1281 and 1286) — naming
 * what to look for did not narrow what came back, and an open question took
 * real estate agents' own pages for its sources; the age rule moved here from
 * the research in phase1335.
 */
const FACT_KINDS = `- "subdivision", a suburban neighbourhood with an HOA: what the HOA does and
  forbids, how one drives in and out, parking, renting, sections still to be
  built, whether one can walk out of it to anything
- "golf", built around a golf or country club: whether a home comes with a
  membership or must buy one, what joining costs, a waiting list, who may play
- "lake", on a lake or with lakes of its own: who may use the water, swimming,
  docks, which boats, who pays for the dam and the dredging
- "condo", a condo building or a high-rise: parking spaces and where guests
  park, the lifts, pets, bills for big repairs shared among the owners, how
  many homes may be rented
- "townhomes": who looks after the roof, the outside walls, the yard and the
  shared ground, each by itself
- "historic", an old neighbourhood or a historic district: what the district
  covers and what an owner may not change without leave, street parking, shops
  and events on its streets
- "in-town", a city neighbourhood of streets, not a subdivision: the walk to
  things and where it breaks, transit, places open late, big events, what is to
  be built
- "new", a builder still builds or sells there: what is still to be built and
  when, when the pool or the clubhouse is due, when the builder hands the HOA
  to the owners, fees that are for now
- "rural", in the mountains or the country: private roads and who keeps them,
  steep ground, where the water comes from, septic tanks, internet
- "55+", age-restricted: who may live there, how long younger guests may stay,
  what the dues include, what it takes to use the activities and the amenities`;

const FACT_QUESTIONS = `1. IS IT MINE TO USE? Take each thing the neighbourhood shows off — a lake, a
   golf course, a pool, a gate, trails, a clubhouse — and find out what buying
   a home there gets you. "Fish and paddle on two private lakes", and "You
   can't swim in either lake". A golf course, and a membership bought
   separately. A pool that is a swim club with a waiting list; a gate that
   closes one section only; a lake that only lakefront owners may use. The
   thing goes under "good" and its catch under "watch"; where there is no
   catch, say what one may do there.
2. WHAT DOES AN ORDINARY DAY RUN INTO? The one way out, the left turn with no
   light, the right turn and U-turn to go the other way, the gate only
   residents may use, the shops across a road with no crossing, the parkway
   that can be crossed at a few places only, the sidewalk that ends at the
   entrance, the streets closed on festival weekends, the
   swim meets that fill a street with cars. And the good of the same kind: the
   back gate one walks through to the grocery store, the path to the
   elementary school.
3. WILL IT BE LIKE THIS IN THREE YEARS? The woods behind that are approved for
   homes, the sections still to be built, what the builder has promised and
   not yet built (a pool, a dog park, a clubhouse — even where the page gives
   no date), the shops planned nearby, the road to be widened, the greenway
   that will reach it. Say which of four it is — proposed, approved, being
   built, finished — and when, by the page's own date. A proposal over two
   years old is looked up again: say what became of it, or leave it out.
4. WHAT CAN YOU DO HERE THAT YOU CANNOT DO NEXT DOOR? Pick up vegetables at the
   neighbourhood's own farm, ride a bike down the greenway into town, drive a
   golf cart to the shops, keep a horse, paddle across the lake to a
   restaurant, swim for the neighbourhood's team, hear a band on every porch
   one day a year. These are why someone saves a place they had not thought of.`;

const FACT_REST = `- an age rule (55+, "active adult", housing for older persons): how old a
  resident must be, and for how many in the home or which section, where the
  page says so; what it does not say is not mentioned. It is a rule of the
  place, the one thing about who may live there that is said, and it comes
  first under "watch". Only from the community's, its association's or its
  builder's own page, never from the name or the brand
- costs nobody mentions: a second association with dues of its own, a fee paid
  once at the purchase, a club, a pool or a boat slip that costs extra. The
  amount, where the page gives it
- what the HOA dues save an owner from doing: the lawn, the roof, the outside
  walls, internet — and for which homes, where it is not all of them
- renting the home out: a cap, a shortest lease, a wait before an owner may, a
  waiting list today. The community's own rule, not the city's law
- what the land around does to the homes: a rail line, a flight path, a highway
  some homes back onto, a plant, a landfill
- what is not allowed that many people do: parking on the street overnight,
  keeping an RV or a boat at home, a third pet, a fence
- upkeep that lands on the owners: private roads, a septic tank, a dam or a
  lake the owners pay for together
- how much goes on: a swim team, a tennis league, a market each week, a
  festival each year`;

const FACT_TESTS = `- "surprise": I did not know that, and would not have guessed it
- "delight": that makes me want to live here
- "dealbreaker": knowing that, I might cross this place off
- "daily": that would touch most of my days here
- "money": that changes what owning here costs me`;

/** In an answer of 2026-12-23: the line rests on what Percho already held, not on a page. */
export const OWN_SOURCE_MATERIAL = 'material';

/**
 * The facts asked for by themselves: no places, no photos — and written in
 * plain words by the ask itself (phase1325). Owner 2026-12-26: 「facts对应的
 * prompt 应该说明白话这一点，一步到位，不要返工」. Until then an answer came back
 * in the pages' own terms and two more calls reworded and checked it; the
 * rules those calls held are in this prompt now (`PLAIN_FACT_RULES`).
 *
 * An answer also says what kind of place it took the neighbourhood for
 * ("kind") and which test each fact passed ("test"): both are there to make
 * the ask choose, and neither is kept.
 */
export function buildFactsPrompt(ctx: {
  name: string;
  city: string | null;
  state: string | null;
  /** Its own website, where Percho has it. */
  website?: string | null;
}): string {
  const place = [ctx.city, ctx.state].filter(Boolean).join(', ');
  return `A home buyer has just watched a film of one neighbourhood near Atlanta and
liked it. Find what they would otherwise learn only after living there for six
months.

Neighbourhood: ${ctx.name}${place ? `, ${place}` : ''}${ctx.website ? `\nIts website: ${ctx.website}` : ''}

WHERE TO LOOK
Its association's, civic group's or management company's own site: the rules
and covenants, the FAQ and fee pages, the newsletters, the minutes. The pages
of its club, its lake, its swim team. Its builder's page, if homes are still
sold there. And what the city and the county have written of it and of the
land around it: rezoning and site-plan cases, planning agendas, road, sidewalk
and trail projects. A place with no association has a neighbourhood group, a
city plan or a parks page.
A listing portal (Zillow, Redfin, Realtor.com, Homes.com, Compass) is not a
source, nor is an agent's or a broker's page.

WHAT KIND OF PLACE IT IS
Decide first; it may be two or three of these. Each kind has its own things a
buyer learns late, and those are looked for first:
${FACT_KINDS}

FOUR QUESTIONS, OF ANY KIND OF PLACE — most facts are answers to these
${FACT_QUESTIONS}

AND WHAT THE PAGES SAY OF THESE
${FACT_REST}

WHAT EARNS A LINE
A buyer reading it would say one of these. Name which, in "test"; a fact that
earns none is not written, however true:
${FACT_TESTS}
So: that a road runs along the neighbourhood, or which road its entrance is on,
is nothing by itself — what it does to a day is. That there are dues, that
changes to a house need approval, that a fence needs a permit, is so
everywhere. The small print of a rule (which stain, which shingle) is nothing;
a rule that stops what many people do is something. That a builder still sells
homes is nothing; how much is still to be built, and until when, is. And what a
buyer would shrug at earns none: a card that costs a few dollars, the pool's
hours on two days a year, what a builder throws in with a sale.

NOT FACTS — the buyer has these elsewhere, or they tell nothing
A price; a home's size, age or bedrooms. How much the HOA dues are, or that
some homes pay more. How good the schools are; and never a school as "zoned"
for or "assigned" to the place. A drive in minutes. How many shops are near.
An ordinary pool, tennis courts, gym or clubhouse that comes with the home —
one that does not come with it is question 1. Who lives there; how safe it is.
A page's praise: beautiful, quiet, family-friendly, resort-style.

TWO LISTS
"good" (Good to know): up to ${OWN_LINES_ASKED} a buyer is glad of. "watch" (Trade-off): up to ${OWN_LINES_ASKED} an
owner lives with. In each, the one that would most change a buyer's mind comes
first: the phone prints the first ${OWN_LINES_MAX}, and only the first two before a tap, so those
two are the ones a buyer most needs, and not two of one kind. A cost, a limit on renting, the way
in and out, a change that is coming or a rail line goes before a rule about
fences or pets. Where the pages give them, "watch" holds a catch from question
1, an answer to question 2 and an answer to question 3, and "good" an answer to
question 4: a rule about pets or guests does not crowd these out. Fewer is
fine, none is fine: only what a page says, never a
guess, and never what a page does not say.

HOW EACH IS WRITTEN — it goes on the buyer's phone as it comes back from you; nobody rewrites it.
The buyer sees only "line"; "why" opens on a tap. "line" is ${OWN_LINE_MAX} characters at most, "why" ${OWN_WHY_MAX}.
${PLAIN_FACT_RULES}
- A line the buyer can picture: what they would do, see or run into, with the thing's own name or number where the
  page gives one. "Paddle across the lake to dinner", not "Lake access". "Turn right, then U-turn, to head south", not
  "Limited access". "No swimming in either lake", not "Lake restrictions".
- A line that only says something "depends" or "varies" tells nothing: find what is so and say that ("Golf takes a
  separate club membership").
- Only what the page says. Add no cause, figure or consequence it does not give, and read your "line" alone before
  you keep it: it must not be taken for more than the page says.
- When only part of the neighbourhood is meant, say "some homes" or "one section", and name the section in "why".
- What can go out of date carries its date in "why": the month and year of a vote or a plan, the year of a set of
  rules or a list of fees.
- How far is said in miles, blocks or feet, never in minutes. "Households" or "parents", not "families".
- "source": the full web address of the page that says it.

OUTPUT — JSON only, no fences, no preamble
{"kind":["subdivision"],"good":[{"line":"","why":"","source":"https://","test":"delight"}],"watch":[{"line":"","why":"","source":"https://","test":"daily"}]}`;
}

/** `homes.com` as a host of its own: a builder's `somethinghomes.com` is not the portal (phase1285). */
const PORTAL = /zillow|redfin|realtor\.com|(?:\/\/|\.)homes\.com|trulia|(?:\/\/|\.)compass\.com/i;
/**
 * A drive, a walk or a ride told in minutes, which the page's own figures say:
 * "12 min to I-85", "77 minutes downtown", "a 20-minute drive". Not how often
 * a bus comes ("every 15 minutes", "40 minutes apart"), not that a road is slow
 * at rush hour, and not minutes of anything else ("30 minutes of repair work
 * each month"): until phase1351 every one of these was read as a drive, and
 * facts were off their pages for it.
 */
const MINUTES = '\\d+[\\s-]*(?:min|mins|minutes?)\\b';
const DRIVE_TIME = new RegExp(
  `\\b${MINUTES}[\\s-]*(?:drive|walk|ride|commute|away|to\\b|from\\b|downtown|in traffic|by (?:car|foot|bike))|\\b(?:drive|walk|ride|commute)s? (?:of |is |takes )?(?:about |around |under )?${MINUTES}`,
  'i',
);
/** The amenities every swim-and-tennis community lists — said by the page's own figures. */
const USUAL = /\b(pools?|clubhouse|tennis|pickleball|playground)\b/i;
const NOT_SAID =
  /\b(safe|safety|crime|family[- ]friendly|families|retirees|prestigious|coveted|sought[- ]after|top[- ]tier|resort[- ]style)\b/i;
/**
 * An agency by its own name says nothing of how safe a place is (phase1384):
 * Marietta's largest employers were off their list for "Cobb County Public
 * Safety", the third of them.
 */
const AGENCY_NAMED = /\bPublic Safety\b/g;
const notSaid = (s: string) => NOT_SAID.test(s.replace(AGENCY_NAMED, ''));

/**
 * Percho holds no attendance zones (`profile-build.ts`: a page's schools are
 * the ones its listings name, never "assigned"). A school "zoned" for a place
 * is said as the school it is, near as it is; a line that still claims a zone
 * after that is left out.
 */
const ZONED_SCHOOL = /\bzoned (?=(?:(?:elementary|middle|high|primary|public) )?schools?\b)/gi;
const CLAIMS_A_ZONE = /\bzoned\b|\bassigned (?:school|elementary|middle|high)\b/i;
const unzoned = (s: string) => {
  const out = s.replace(ZONED_SCHOOL, '');
  return out === s ? s : out.charAt(0).toUpperCase() + out.slice(1);
};

interface As {
  /** Held to this once and reworded since (`plain-facts.ts`): a park's playground may then stand in a line. */
  inPlainWords?: boolean;
  /** As it was found, before it is worded to fit a row. */
  anyLength?: boolean;
  /**
   * A city's or a metro area's fact (`wider-facts.ts`, phase1307): a pool there
   * is the city's own, not the amenity every subdivision lists.
   */
  wider?: boolean;
}

function lineOf(
  raw: unknown,
  list: 'good' | 'watch',
  { inPlainWords, anyLength, wider }: As,
): TourOwnLine | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const line = usSpelling(unzoned(text(r.line).replace(/\.$/, '')));
  const why = usSpelling(unzoned(text(r.why)));
  const source = text(r.source);
  if (!line || !why) return null;
  if (!anyLength && (line.length > OWN_LINE_PRINTED_MAX || why.length > OWN_WHY_MAX * 1.25))
    return null;
  if (source !== OWN_SOURCE_MATERIAL && !/^https?:\/\//.test(source)) return null;
  if (PORTAL.test(source)) return null;
  if (DRIVE_TIME.test(line) || notSaid(line) || notSaid(why)) return null;
  if (CLAIMS_A_ZONE.test(line) || CLAIMS_A_ZONE.test(why)) return null;
  if (list === 'good' && !inPlainWords && !wider && USUAL.test(line)) return null;
  const tier = FACT_TIERS.find((t) => t === r.tier);
  const rank = typeof r.rank === 'number' ? { rank: r.rank } : {};
  return { line, why, source, ...(tier ? { tier, ...rank } : {}) };
}

/**
 * The lines of an answer that may be printed — the research's or the pass's.
 * PURE. Anything not shaped as asked, over length, resting on a listing
 * portal, about a drive time or about who lives there is left out; a line in
 * both lists stays under "watch".
 */
export function cleanOwnLines(raw: unknown, as: As = {}): OwnLines {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const listOf = (key: 'good' | 'watch'): TourOwnLine[] => {
    const seen = new Set<string>();
    const out: TourOwnLine[] = [];
    for (const item of Array.isArray(r[key]) ? (r[key] as unknown[]) : []) {
      const line = lineOf(item, key, as);
      if (!line || seen.has(line.line.toLowerCase())) continue;
      seen.add(line.line.toLowerCase());
      out.push(line);
    }
    return out;
  };
  const watch = listOf('watch').slice(0, OWN_LINES_PRINTED);
  const held = new Set(watch.map((w) => w.line.toLowerCase()));
  const good = listOf('good')
    .filter((g) => !held.has(g.line.toLowerCase()))
    .slice(0, OWN_LINES_PRINTED);
  return { good, watch };
}
