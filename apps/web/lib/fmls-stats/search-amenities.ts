/**
 * What Search finds a community by (phase1651): the amenities of its Filters,
 * looser than the ones its page prints.
 *
 * Owner, 2027-01-01: 「其他这个 feature 之类的 可以放松一点，不要太严格去错失一些
 * community」. A page names what half the listings of two years name. Here a
 * quarter is enough, or one of the community's own sourced facts: a gate that
 * closes one section, or a pool some homes may join, is on few listings.
 *
 * Made weekly by `scripts/admin/build-community-facts.ts` and kept in
 * `community_home_facts.search_amenities`.
 *
 * Relative imports only: `scripts/admin` loads this outside Next's alias.
 */
import type { SectionAsk } from '../communities/fact-sections';
import { RESEARCH_CODEX_MODEL, runCodex } from '../insights/codex';
import type { Amenity } from './facts';

/** In the order Filters lists them. A clubhouse goes with a pool and half of all places are near a trail: neither tells places apart. */
export const SEARCH_AMENITIES = [
  'gated',
  'pool',
  'tennis',
  'pickleball',
  'playground',
  'golf',
  'lake',
  'fitness',
  'dogpark',
  'adult',
] as const satisfies readonly Amenity[];
export type SearchAmenity = (typeof SEARCH_AMENITIES)[number];

/** Of two years' listings; under `MIN_LISTINGS` one agent's tick would be a quarter of them. */
const SHARE = 0.25;
const MIN_LISTINGS = 4;
/** With fewer listings than that, as its page does: half. */
const SHARE_OF_FEW = 0.5;

const named = (share: number | undefined, sales: number) =>
  (share ?? 0) >= (sales >= MIN_LISTINGS ? SHARE : SHARE_OF_FEW);

/** What a community is found by: what its listings name often enough, and what its facts say it has. PURE. */
export function searchAmenities(
  share: Partial<Record<Amenity, number>>,
  sales: number,
  fromFacts: readonly string[] = [],
): SearchAmenity[] {
  return SEARCH_AMENITIES.filter((a) => named(share[a], sales) || fromFacts.includes(a));
}

/** How each is said, and the words of a fact that may be about it. */
const ASKED: Record<SearchAmenity, { means: string; words: RegExp }> = {
  gated: {
    means: 'a gate closes its streets, or those of one of its sections',
    words: /\bgated\b|\bgates?\b/i,
  },
  pool: { means: 'a swimming pool', words: /\bpools?\b|\bswim/i },
  tennis: { means: 'tennis courts', words: /\btennis\b/i },
  pickleball: { means: 'pickleball courts', words: /\bpickleball\b/i },
  playground: { means: 'a playground', words: /\bplaygrounds?\b/i },
  golf: { means: 'a golf course', words: /\bgolf\b/i },
  lake: {
    means:
      'a lake, or a pond people fish in or walk beside; a pond that only takes stormwater is not one',
    words: /\blakes?\b|\bponds?\b|\blakefront\b/i,
  },
  fitness: { means: 'a gym or a fitness center', words: /\bfitness\b|\bgym\b/i },
  dogpark: { means: 'a dog park', words: /\bdog (park|run)\b/i },
  adult: {
    means: 'it, or one of its sections, is for buyers 55 and over',
    words: /\b55\b|\bactive[- ]adult\b|\bage[- ]restrict/i,
  },
};

/** The amenities its facts speak of and its listings do not name often enough: what is worth asking. PURE. */
export function toAsk(
  share: Partial<Record<Amenity, number>>,
  sales: number,
  facts: readonly Pick<SectionAsk, 'line' | 'why'>[],
): SearchAmenity[] {
  return SEARCH_AMENITIES.filter(
    (a) => !named(share[a], sales) && facts.some((f) => ASKED[a].words.test(`${f.line} ${f.why}`)),
  );
}

export function sharesPrompt(
  place: { name: string; city: string; state: string },
  asked: readonly SearchAmenity[],
  facts: readonly Pick<SectionAsk, 'line' | 'why'>[],
): string {
  return `A home buyer looks for a community by what it has. Below are facts about ${place.name}, a community in
${place.city}, ${place.state}. Say which of these the facts show that ${place.name} has:
${asked.map((a) => `- "${a}": ${ASKED[a].means}`).join('\n')}

RULES
- It has one when the facts show one of its own: inside it or a part of it, run by its association or by the
  neighborhood's own club. It still has one when only some of its homes may use it, or joining costs extra.
- It does not have one when the facts speak only of one somewhere else (a city's or a county's park, a neighboring
  community, a club open to several neighborhoods, a lake, a trail or a course outside it), of one that is planned,
  or of one an owner may build in the yard.
${asked.includes('gated') ? '- "gated" is about the streets: a gate to a court, a pool, a trail, a park or a yard is not it.\n' : ''}- Go by the facts alone. Leave out what they do not show.

Answer with JSON only:
{"has":[]}

FACTS
${JSON.stringify(
  facts.map(({ line, why }) => ({ line, why })),
  null,
  1,
)}`;
}

/** Which of the asked it was said to have; null when the answer cannot be read. PURE. */
export function sharesIn(text: string, asked: readonly SearchAmenity[]): SearchAmenity[] | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const { has } = JSON.parse(text.slice(start, end + 1)) as { has?: unknown };
    return Array.isArray(has) ? asked.filter((a) => has.includes(a)) : null;
  } catch {
    return null;
  }
}

/** What is kept of an ask, `community_page_data` kind 'shares'. */
export interface Shares {
  /** The answer whose facts were read (`community_facts.answer`). */
  answer: string;
  asked: SearchAmenity[];
  has: SearchAmenity[];
}

/** One run on the Codex plan, nothing searched. Throws when it cannot be read. */
export async function askShares(
  place: { id: string; name: string; city: string | null; state: string | null },
  asked: readonly SearchAmenity[],
  facts: readonly Pick<SectionAsk, 'line' | 'why'>[],
): Promise<SearchAmenity[]> {
  const { text } = await runCodex(
    sharesPrompt(
      { name: place.name, city: place.city ?? '', state: place.state ?? '' },
      asked,
      facts,
    ),
    {
      model: RESEARCH_CODEX_MODEL,
      reasoning: 'low',
      search: false,
      label: `shares ${place.id}`,
      place: place.name,
      listed: false,
    },
  );
  const has = sharesIn(text, asked);
  if (!has) throw new Error('the answer is not the JSON asked for');
  return has;
}
