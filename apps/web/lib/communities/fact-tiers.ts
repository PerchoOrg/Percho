/**
 * Which of three heads each of a place's facts is drawn under (phase1564):
 * Perks, Good to know, Heads up — a community's, a city's and a metro area's
 * alike.
 *
 * Owner 2026-12-30, of the two heads there were: 「good to know and tradeoff
 * 听着有点吓人 比如什么路要在2027年关闭 这是一个信息 但是不会过于影响生活 我们
 * 可以分成三个档位 明显好的 不好不坏的 需要注意的」, and of the thirteen places
 * tried (`/demos/fact-tiers-v1`) 「看着不错」, 「做」. The ask fills two lists and
 * has no place for a plain fact, so whatever was not good news stood under
 * Trade-off: of 61 such lines tried, 14 are something to weigh.
 *
 * One run a place, nothing searched and no fact reworded: the answer is the
 * three lists of ids, the most telling first. The two lists the facts were
 * found in are not told to it, and stay as they are — the films read them,
 * and so do the apps from before this phase.
 *
 * Relative imports only, so `scripts/admin` can load this without Next's path
 * aliases.
 */
import { FACT_TIERS, type FactTier } from '@percho/shared/community-profile';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stamp } from '../content/stamps';
import { RESEARCH_CODEX_MODEL, runCodex } from '../insights/codex';
import { type AnyFactRow, FACTS_AT } from './facts-store';
import type { FactsLevel } from './wider-facts';

// biome-ignore lint/suspicious/noExplicitAny: written by the web's typed client and the scripts' untyped one
type Db = SupabaseClient<any>;

export interface TierPlace {
  id: string;
  name: string;
  city?: string | null;
  state?: string | null;
}

export interface TierAsk {
  id: string;
  /** As the page prints it. */
  line: string;
  why: string;
}

const WHO: Record<FactsLevel, string> = {
  community: "home buyer's phone shows short facts about",
  city: "home buyer's phone shows short facts about",
  area: 'phone of a person thinking of moving there shows short facts about',
};
const WHAT: Record<FactsLevel, string> = {
  community: 'a community',
  city: 'a city',
  area: 'a metro area',
};

export function tierPrompt(
  level: FactsLevel,
  place: Omit<TierPlace, 'id'>,
  facts: readonly TierAsk[],
): string {
  const where = [place.city ? ` in ${place.city}` : '', place.state ? `, ${place.state}` : ''];
  return `A ${WHO[level]} ${place.name}, ${WHAT[level]}${where.join('')}.
Put every fact below under one of three heads. The facts were written before, and are not to be reworded.

"perk" (Perks): the reader is glad of it. Something they would enjoy, use, save, or be spared by living there.

"heads_up" (Heads up): the reader should weigh it before deciding. BOTH must hold:
1. It lasts. It will still be so two years from now: a rule, a road, a railway, a cost that comes with the home, or
   something approved that will stay once it is built. The building work itself does not last: closures, detours,
   lane shifts and dust that end are not a heads up, however long the list of streets.
2. It weighs, for a household that lives there. It could change whether they choose the place, or costs them about
   $1,000 or more (at once or in a year), or stops them from doing with the home what many owners do, or is there every
   day with no way round it: the only way out, tracks or a highway alongside, land that floods. What only people who
   live elsewhere pay or may not do is not theirs.

"know" (Good to know): everything else. Neither good nor bad, or bad but small, short or easily avoided: work with
an end date, a small fee, a booking, an ordinary rule, how often a bus comes, a missing sidewalk on one road, a traffic
jam at one junction, who the large employers are, a plan that is only being studied.

RULES
- A fact that could go either way goes under "know". An empty "heads_up" is a good answer: never fill it.
- A school's or a district's score, high or low, is "know": a figure, not a verdict.
- Judge by "line" and "why" together, and by what is so, not by how the line is worded: "Expect", "only" and "no" do
  not make a heads up, and an inviting verb does not make a perk.
- In each list, the fact that would matter most to the reader comes first.

Answer with JSON only, every id once:
{"perk":["f1"],"know":[],"heads_up":[]}

FACTS
${JSON.stringify(
  facts.map(({ id, line, why }) => ({ id, line, why })),
  null,
  1,
)}`;
}

export interface Tiered {
  tier: FactTier;
  rank: number;
}

/**
 * The head and the place under it each fact was given, by id: the first an id
 * is named under. An id that was not asked about is passed over; one that was
 * not answered is not there. PURE.
 */
export function tiersIn(text: string, asked: readonly string[]): Map<string, Tiered> {
  const out = new Map<string, Tiered>();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return out;
  let answer: Record<string, unknown>;
  try {
    answer = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return out;
  }
  const ids = new Set(asked);
  for (const tier of FACT_TIERS) {
    const list = answer[tier];
    let rank = 0;
    for (const id of Array.isArray(list) ? list : [])
      if (typeof id === 'string' && ids.has(id) && !out.has(id))
        out.set(id, { tier, rank: rank++ });
  }
  return out;
}

/**
 * The facts of an answer that its page may print, as they are asked about: in
 * the order of their words, so that nothing says which of the two lists one
 * was found in. An area's fact in no group is on no page. PURE.
 */
export function toTier(
  level: FactsLevel,
  rows: readonly AnyFactRow[],
): (TierAsk & { row: AnyFactRow })[] {
  return rows
    .filter(
      (r) =>
        r.left_out === null &&
        !r.dropped_at &&
        r.plain_line &&
        r.plain_why &&
        (level !== 'area' || r.topic),
    )
    .map((row) => ({ line: row.plain_line as string, why: row.plain_why as string, row }))
    .sort((a, b) => (a.line < b.line ? -1 : a.line > b.line ? 1 : 0))
    .map((f, i) => ({ id: `f${i + 1}`, ...f }));
}

/** One run on the Codex plan, nothing searched; the ledger names it by the place. */
const askCodex = (place: TierPlace) => async (prompt: string) =>
  (
    await runCodex(prompt, {
      model: RESEARCH_CODEX_MODEL,
      reasoning: 'low',
      search: false,
      label: `facts tier ${place.id}`,
      place: place.name,
      // One of hundreds: its chat is not kept among the owner's own.
      listed: false,
    })
  ).text;

/**
 * Asks, and writes each answered fact's head and place on its row. Returns how
 * many were asked about and how many of them were not answered; throws when
 * the ask itself fails.
 */
export async function tierFacts(
  level: FactsLevel,
  place: TierPlace,
  rows: readonly AnyFactRow[],
  ask: (prompt: string) => Promise<string> = askCodex(place),
): Promise<{ asked: number; unanswered: number }> {
  const facts = toTier(level, rows);
  if (facts.length === 0) return { asked: 0, unanswered: 0 };
  const tiers = tiersIn(
    await ask(tierPrompt(level, place, facts)),
    facts.map((f) => f.id),
  );
  for (const f of facts) {
    const said = tiers.get(f.id);
    f.row.tier = said?.tier ?? null;
    f.row.tier_rank = said?.rank ?? null;
  }
  return { asked: facts.length, unanswered: facts.length - tiers.size };
}

/** The heads of a place's rows, written to rows that are kept already. */
export async function keepTiers(
  sb: Db,
  level: FactsLevel,
  placeId: string,
  rows: readonly AnyFactRow[],
): Promise<void> {
  const { table, id } = FACTS_AT[level];
  for (const r of rows) {
    if (!r.tier) continue;
    const { error } = await sb
      .from(table)
      .update({ tier: r.tier, tier_rank: r.tier_rank ?? null })
      .eq(id, placeId)
      .eq('answer', r.answer)
      .eq('side', r.side)
      .eq('place', r.place);
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

/**
 * Sorts a place that prints a fact under no head yet, and keeps it: one whose
 * run failed as its facts were asked, or whose facts were worded after. So
 * nobody has to look for them (owner 2026-12-30: 「要推进管线里 不要每次都人工
 * 干预 新做的facts都要按照这个分类来」). Asks nothing of a place that has them
 * all. A run that fails costs the place nothing but its heads, and the next
 * pass over it asks again.
 */
export async function sortUnsorted(
  sb: Db,
  level: FactsLevel,
  place: TierPlace,
  rows: readonly AnyFactRow[],
  ask?: (prompt: string) => Promise<string>,
): Promise<void> {
  if (toTier(level, rows).every((f) => f.row.tier)) return;
  try {
    const { unanswered } = await tierFacts(level, place, rows, ask);
    await keepTiers(sb, level, place.id, rows);
    if (unanswered === 0)
      await stamp(sb, { level, placeId: place.id, model: RESEARCH_CODEX_MODEL }, ['facts.tier']);
  } catch (err) {
    console.warn(`[facts] ${place.name}: heads not asked:`, (err as Error).message);
  }
}
