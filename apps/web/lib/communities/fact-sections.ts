/**
 * Which section of a community's Explore page each of its facts goes under
 * (phase1530).
 *
 * Owner 2026-12-30, of the Explore page drawn in seven sections
 * (`/demos/explore-content-v6`): 「facts如果太长有咩有可能每个部分下面放几个？」,
 * then 「分段 跑codex拿到每一条的类别」. The Facts block keeps its first few and
 * the others are printed under the section they are about, so a buyer who
 * never opens "All" still reads them. A fact was kept with a side and a place
 * in its list and nothing that says what it is about; this asks.
 *
 * One run a community, nothing searched, nothing reworded: the answer is a
 * section's name for each fact, or "none" for a fact no section is about
 * (it stays in the Facts block alone). A community's only — a metro area's
 * facts have had their groups since phase1399, a city's page has no sections
 * yet.
 *
 * Relative imports only, so `scripts/admin` can load this without Next's path
 * aliases.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { RESEARCH_CODEX_MODEL, runCodex } from '../insights/codex';
import type { FoundFact, Side, WordedFact } from './plain-facts';

// biome-ignore lint/suspicious/noExplicitAny: written by the web's typed client and the scripts' untyped one
type Db = SupabaseClient<any>;

/** The page's sections, in its order. */
export const FACT_SECTIONS = [
  'price',
  'homes',
  'community',
  'schools',
  'convenience',
  'getting_around',
  'crime',
] as const;
export type FactSection = (typeof FACT_SECTIONS)[number];
/** What is kept for a fact that was asked about: its section, or that it has none. */
export type SectionOrNone = FactSection | 'none';

export interface SectionAsk {
  /** Any name the caller knows the fact by. */
  id: string;
  side: Side;
  /** As the page prints it. */
  line: string;
  why: string;
}

export function sectionPrompt(
  place: { name: string; city: string; state: string },
  facts: readonly SectionAsk[],
): string {
  return `A home buyer's phone shows a page about ${place.name}, a community in ${place.city}, ${place.state}.
The page has seven sections, and under each go the facts that are about its subject.
Say which section each fact below goes under.

SECTIONS
- "price": what it costs to buy or to own a home here. The association's dues and what they rise to, a second
  association's bill, a fee paid on buying, an assessment, a tax, insurance, and what joining the community's own
  club or pool costs.
- "homes": the houses themselves and what an owner may do with one. Size, age, style, the lot, a basement, what is
  kept up for the owner (lawn, paint, a roof), the rules on renting one out, on fences, on changing the outside, and
  homes being built inside the community.
- "community": what is inside the community and how it is used and run. The pool, a lake, a club, courts, trails,
  a clubhouse, events, teams, a gate; who may use what and on what terms (a waiting list, a membership, hours, a
  rule on boats); the association itself.
- "schools": the schools its children go to.
- "convenience": the places outside the community a household uses. Shops, restaurants, a market, a park, a
  library, a hospital, things to do nearby, and what is being built or is closing among them.
- "getting_around": leaving and coming back. Roads, traffic, a commute, a train or a bus, a path or a sidewalk that
  leads somewhere, an airport, parking, and the noise of a road, a railway or planes.
- "crime": crime and policing.

RULES
- One section a fact: the one a buyer would look under to find it. A fact about what living here costs is "price"
  even when it names the pool; a fact about using the pool is "community" even when it mentions a fee. What a place
  outside the community charges at the door is that place's section, not "price".
- "none" when no section is about it: weather, flooding, the history of the place, what the place is like as a
  whole. Never push a fact into a section it does not belong under.
- Go by "line" and "why" together.

Answer with JSON only, one entry for every id:
{"facts":[{"id":"","section":""}]}

FACTS
${JSON.stringify(
  facts.map(({ id, side, line, why }) => ({ id, side, line, why })),
  null,
  1,
)}`;
}

const NAMES: readonly string[] = [...FACT_SECTIONS, 'none'];

/**
 * The section each fact was given, by id. An id that was not asked about, or
 * an answer that is no section's name, is not there: that fact is asked about
 * another time. PURE.
 */
export function sectionsIn(text: string, asked: readonly string[]): Map<string, SectionOrNone> {
  const out = new Map<string, SectionOrNone>();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return out;
  let facts: unknown;
  try {
    facts = (JSON.parse(text.slice(start, end + 1)) as { facts?: unknown }).facts;
  } catch {
    return out;
  }
  const ids = new Set(asked);
  for (const f of Array.isArray(facts) ? facts : []) {
    const { id, section } = (f && typeof f === 'object' ? f : {}) as Record<string, unknown>;
    if (typeof id === 'string' && ids.has(id) && typeof section === 'string') {
      const name = section
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, '_');
      if (NAMES.includes(name)) out.set(id, name as SectionOrNone);
    }
  }
  return out;
}

type Row = FoundFact & WordedFact & { answer: string; section?: SectionOrNone | null };

/** The facts of an answer that its page prints, as they are asked about. PURE. */
export function toSort(rows: readonly Row[]): (SectionAsk & { row: Row })[] {
  return rows
    .filter((r) => r.left_out === null && r.plain_line && r.plain_why)
    .map((row) => ({
      id: `${row.side === 'watch' ? 'w' : 'g'}${row.place}`,
      side: (row.plain_side ?? row.side) as Side,
      line: row.plain_line as string,
      why: row.plain_why as string,
      row,
    }));
}

/** One run on the Codex plan, nothing searched; the ledger names it by the place. */
const askCodex = (place: { id?: string; name: string }) => async (prompt: string) =>
  (
    await runCodex(prompt, {
      model: RESEARCH_CODEX_MODEL,
      reasoning: 'low',
      label: `facts section ${place.id ?? place.name}`,
      place: place.name,
      // One of hundreds: its chat is not kept among the owner's own.
      listed: false,
    })
  ).text;

/**
 * Asks, and writes each answered fact's section on its row, in place. Returns
 * how many were asked about and how many of them were not answered; throws
 * when the ask itself fails.
 */
export async function sortFacts(
  place: {
    id?: string;
    name: string;
    city?: string | null;
    state?: string | null;
  },
  rows: readonly Row[],
  ask: (prompt: string) => Promise<string> = askCodex(place),
): Promise<{ asked: number; unanswered: number }> {
  const facts = toSort(rows);
  if (facts.length === 0) return { asked: 0, unanswered: 0 };
  const answer = await ask(
    sectionPrompt({ name: place.name, city: place.city ?? '', state: place.state ?? '' }, facts),
  );
  const sections = sectionsIn(
    answer,
    facts.map((f) => f.id),
  );
  for (const f of facts) f.row.section = sections.get(f.id) ?? null;
  return { asked: facts.length, unanswered: facts.length - sections.size };
}

/** The sections of a community's rows, written to rows that are kept already. */
export async function keepSections(
  sb: Db,
  communityId: string,
  rows: readonly Row[],
): Promise<void> {
  for (const r of rows) {
    if (!r.section) continue;
    const { error } = await sb
      .from('community_facts')
      .update({ section: r.section })
      .eq('community_id', communityId)
      .eq('answer', r.answer)
      .eq('side', r.side)
      .eq('place', r.place);
    if (error) throw new Error(`community_facts: ${error.message}`);
  }
}
