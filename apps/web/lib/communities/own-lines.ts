import type { TourOwnLine } from '@/lib/ai/community-tour-prompt';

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

/** Two rows of half a phone's width, three at most. 34 until phase1276: a label fitted, a sentence did not. */
export const OWN_LINE_MAX = 44;
export const OWN_WHY_MAX = 160;
/** A side. Three until phase1287 (owner 2026-12-25: 「做」): seven communities of ten had filled the three. */
export const OWN_LINES_MAX = 5;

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
 * What a community's facts are asked by. The list was agreed with the owner on
 * ten communities (phases 1281 and 1286): naming what to look for did not
 * narrow what came back, and an open question took real estate agents' own
 * pages for its sources.
 *
 * The age rule is asked for here since phase1335 (owner 2026-12-26: 「年龄限制也
 * 应该在facts里不要放在research里了」); the research had asked it, and its answer
 * was on no page. How much the dues are, and that they differ from home to
 * home, went out the same day: his first two "不要" on `/demos/facts-review-v1`.
 */
const FACTS_ASK = `Up to ${OWN_LINES_MAX} things the place itself has that its neighbours do not ("good"), and
up to ${OWN_LINES_MAX} an owner lives with ("watch"), the most telling first in each — limits on
renting, fees or memberships that cost extra, an amenity that is not included,
a second association with dues of its own, a road or a rail line at an edge,
one way in and out. Each is a fact about the PLACE in 34 characters or fewer,
no full stop ("Private 200-acre lake", "Pool is a private club"), with one
plain sentence of why (120 characters at most) and the page that says it.
Never who lives there, crime, how good the schools are, a price, how much the
HOA dues are, a home's size or age, a drive time, or the usual amenities (a
pool, a clubhouse, tennis courts). Never call a school "zoned" for or
"assigned" to the place: say how near it is. A listing portal's page (Zillow,
Redfin, Realtor.com, Homes.com, Compass) is not a source. Fewer is fine, none is fine; never guess.
Look for each of these in turn, and write down what the pages say of it:
- whether the community has an age rule (55+, "active adult", housing for older
  persons): how old a resident must be, and for how many in the home or which
  section, where the page says so; what it does not say is not mentioned. It is
  a rule of the place, the one thing about who may live there that is said, and
  it comes first under "watch". Only from the community's, its association's or
  its builder's own page, never from the name or the brand
- whether the community itself limits renting a home out: a cap, a shortest
  lease, a wait before an owner may. Its own rule, not the city's law
- whether homes are still being built, by whom, and what is planned next to it
- what the HOA dues take care of (the lawn, outside walls, the roof, internet),
  and for which homes where it is not all of them. Not how much the dues are,
  nor that some homes pay more than others
- what costs extra: a club, golf, the pool, a boat slip, a fee at the sale
- what neighbours do together all year: a swim team, a tennis league, clubs,
  events
- what is allowed and what is not: pets, fences, parking, boats. That changes
  to a house need approval is so everywhere: leave it out
- what stands at its edges: a road, a rail line, a flight path, a park, water`;

/** In an answer of 2026-12-23: the line rests on what Percho already held, not on a page. */
export const OWN_SOURCE_MATERIAL = 'material';

/**
 * The facts asked for by themselves: no places, no photos — and written in
 * plain words by the ask itself (phase1325). Owner 2026-12-26: 「facts对应的
 * prompt 应该说明白话这一点，一步到位，不要返工」. Until then an answer came back
 * in the pages' own terms and two more calls reworded and checked it; the
 * rules those calls held are in this prompt now (`PLAIN_FACT_RULES`,
 * `NOT_WORTH_A_LINE`). On ten communities asked both ways the one prompt
 * found as many (67 against 72), every line within its length.
 */
export function buildFactsPrompt(ctx: {
  name: string;
  city: string | null;
  state: string | null;
  /** Its own website, where Percho has it. */
  website?: string | null;
}): string {
  const place = [ctx.city, ctx.state].filter(Boolean).join(', ');
  return `You are finding what a buyer should know about one neighbourhood before choosing
it over others near Atlanta.

Neighbourhood: ${ctx.name}${place ? `, ${place}` : ''}${ctx.website ? `\nIts website: ${ctx.website}` : ''}

Find its association's, civic group's or management company's own site, its
covenants, FAQ and fee pages, its builder's page if homes are still sold there,
and the city's pages about it, and read them. A place with no association has a
neighbourhood group, a city plan or a parks page. From these:
${FACTS_ASK}

HOW EACH IS WRITTEN — it goes on a home buyer's phone as it comes back from you; nobody rewrites it.
The buyer sees only "line"; "why" opens on a tap. "line" is ${OWN_LINE_MAX} characters at most, "why" ${OWN_WHY_MAX}.
${PLAIN_FACT_RULES}
- Only what the page says. Add no cause, figure or consequence it does not give, and read your "line" alone before
  you keep it: it must not be taken for more than the page says.
- When only part of the neighbourhood is meant, say "some homes" or "one section", and name the section in "why".

Then mark, in "off", a fact that is one of these two and no other; one that is small or dull is neither:
"everywhere" and "means nothing":
${NOT_WORTH_A_LINE}

OUTPUT — JSON only, no fences, no preamble
{"good":[{"line":"","why":"","source":"the page that says it","off":""}],"watch":[{"line":"","why":"","source":"the page that says it","off":""}]}`;
}

/** `homes.com` as a host of its own: a builder's `somethinghomes.com` is not the portal (phase1285). */
const PORTAL = /zillow|redfin|realtor\.com|(?:\/\/|\.)homes\.com|trulia|(?:\/\/|\.)compass\.com/i;
const DRIVE_TIME = /\b\d+\s*(min|mins|minutes?)\b|rush[- ]hour/i;
/** The amenities every swim-and-tennis community lists — said by the page's own figures. */
const USUAL = /\b(pools?|clubhouse|tennis|pickleball|playground)\b/i;
const NOT_SAID =
  /\b(safe|safety|crime|family[- ]friendly|families|retirees|prestigious|coveted|sought[- ]after|top[- ]tier|resort[- ]style)\b/i;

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
  const line = unzoned(text(r.line).replace(/\.$/, ''));
  const why = unzoned(text(r.why));
  const source = text(r.source);
  if (!line || !why) return null;
  if (!anyLength && (line.length > OWN_LINE_MAX || why.length > OWN_WHY_MAX * 1.25)) return null;
  if (source !== OWN_SOURCE_MATERIAL && !/^https?:\/\//.test(source)) return null;
  if (PORTAL.test(source)) return null;
  if (DRIVE_TIME.test(line) || NOT_SAID.test(line) || NOT_SAID.test(why)) return null;
  if (CLAIMS_A_ZONE.test(line) || CLAIMS_A_ZONE.test(why)) return null;
  if (list === 'good' && !inPlainWords && !wider && USUAL.test(line)) return null;
  return { line, why, source };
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
  const watch = listOf('watch').slice(0, OWN_LINES_MAX);
  const held = new Set(watch.map((w) => w.line.toLowerCase()));
  const good = listOf('good')
    .filter((g) => !held.has(g.line.toLowerCase()))
    .slice(0, OWN_LINES_MAX);
  return { good, watch };
}
