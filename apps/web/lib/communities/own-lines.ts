import type { TourOwnLine } from '@/lib/ai/community-tour-prompt';

/**
 * What a community has that its neighbours do not, and what an owner lives
 * with — the lines under a place in the side-by-side's "In short" (phase1201).
 *
 * A community researched since phase1199 is asked for them in its research.
 * The ones filmed before were not; the owner, 2026-12-23, asked whether to go
 * over those: 「补」. `buildOwnLinesPrompt` is that pass — one Codex call a
 * community, from what Percho already holds on it and the association's own
 * pages — and `cleanOwnLines` is the rule both answers are held to before a
 * line is kept.
 *
 * Nothing from the listing feed goes into the request: no price, size, year
 * or fee. The page prints those from its own figures.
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

/** How a fact is worded (phase1276): for the pass below, and for the rewording in `plain-facts.ts`. */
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

/** In the pass's answer: the line rests on what Percho already held, not on a page. */
export const OWN_SOURCE_MATERIAL = 'material';

export function buildOwnLinesPrompt(ctx: {
  name: string;
  city: string | null;
  state: string | null;
  /** The stored research answer, as it was written. */
  research?: string;
  /** "Convenient (said of 17% of communities nearby); …" */
  words?: string;
  /** What the association's dues cover and what costs extra, where researched. */
  dues?: string;
}): string {
  const place = [ctx.city, ctx.state].filter(Boolean).join(', ');
  return `You are writing two short lists about one neighbourhood for someone choosing
between it and others; the lists are read side by side with other
neighbourhoods' lists.

Neighbourhood: ${ctx.name}${place ? `, ${place}` : ''}

"good"  — what the place itself has that its neighbours do not.
"watch" — what an owner lives with: what a local would tell a friend to think
          twice about before choosing it.

Find its association's or management company's own site, its covenants, FAQ
and fee pages, and the city's pages about it, and read them. Use the material
below too.

RULES, all of them hard
- At most ${OWN_LINES_MAX} lines in each list, the most telling first. Fewer is fine, none is fine. Never pad, never guess.
${PLAIN_FACT_RULES}
- "source": the page that says it — or the word "${OWN_SOURCE_MATERIAL}" when the material below does.
  A listing portal's page (Zillow, Redfin, Realtor.com, Homes.com, Trulia,
  Compass) is not a source: a line that rests on one is left out.
- "watch" is things like: limits on renting, fees or
  memberships that cost extra, an amenity that is not included, a second
  association with dues of its own, a road or a rail line at an edge, one way
  in and out, nothing to walk to.
- Leave a fact out for these two reasons:
${NOT_WORTH_A_LINE}
- Never who lives there (age, families, income, ethnicity, religion, "family
  friendly", "safe"), never crime, never how good the schools are, never a
  price, a home's size or age, never a drive time, never the usual amenities
  on their own (a pool, a clubhouse, tennis courts, a playground), no sales
  words (prestigious, coveted, sought-after, resort-style, top-tier).
- Never call a school "zoned" for or "assigned" to the place: say how near it is.
- One fact goes in one list, not both.

OUTPUT — JSON only, no fences, no preamble
{"good":[{"line":"","why":"","source":""}],"watch":[{"line":"","why":"","source":""}]}

MATERIAL Percho already holds

Research notes (JSON, from an earlier pass; distances approximate):
${ctx.research ? ctx.research.slice(0, 9000) : 'none on file'}

Words residents use for it: ${ctx.words || 'none on file'}
${ctx.dues ?? ''}
`;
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

function lineOf(raw: unknown, list: 'good' | 'watch', inPlainWords: boolean): TourOwnLine | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const line = unzoned(text(r.line).replace(/\.$/, ''));
  const why = unzoned(text(r.why));
  const source = text(r.source);
  if (!line || line.length > OWN_LINE_MAX || !why || why.length > OWN_WHY_MAX * 1.25) return null;
  if (source !== OWN_SOURCE_MATERIAL && !/^https?:\/\//.test(source)) return null;
  if (PORTAL.test(source)) return null;
  if (DRIVE_TIME.test(line) || NOT_SAID.test(line) || NOT_SAID.test(why)) return null;
  if (CLAIMS_A_ZONE.test(line) || CLAIMS_A_ZONE.test(why)) return null;
  if (list === 'good' && !inPlainWords && USUAL.test(line)) return null;
  return { line, why, source };
}

/**
 * The lines of an answer that may be printed — the research's or the pass's.
 * PURE. Anything not shaped as asked, over length, resting on a listing
 * portal, about a drive time or about who lives there is left out; a line in
 * both lists stays under "watch".
 *
 * `inPlainWords`: the lines were held to this once and have been reworded
 * since (`plain-facts.ts`). A park's playground may then stand in a line.
 */
export function cleanOwnLines(raw: unknown, { inPlainWords = false } = {}): OwnLines {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const listOf = (key: 'good' | 'watch'): TourOwnLine[] => {
    const seen = new Set<string>();
    const out: TourOwnLine[] = [];
    for (const item of Array.isArray(r[key]) ? (r[key] as unknown[]) : []) {
      const line = lineOf(item, key, inPlainWords);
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
