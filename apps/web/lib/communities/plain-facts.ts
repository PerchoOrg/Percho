import { createHash } from 'node:crypto';
import type { FactTier } from '@percho/shared/community-profile';
import type { TourOwnLine } from '../ai/community-tour-prompt';
import { OWN_LINES_PRINTED, OWN_LINE_MAX, type OwnLines, cleanOwnLines } from './own-lines';
import { AREA_FACT_TOPICS, type AreaFactTopic, FACTS_WORDS, type FactsLevel } from './wider-facts';

/**
 * A community's researched facts: every one kept, and put in the words a
 * buyer reads (phases 1276, 1289, 1294).
 *
 * Owner, 2026-12-25: 「codex上次加的facts我咋有点看不懂呢？」. A line was a label
 * ("Rentals capped at 15 lots"), said it in an association's words
 * ("initiation fee", "design review"), or was there to fill three places
 * ("Extra access cards cost money"). On ten communities rewritten this way
 * (`/demos/facts-plain-v1`): 「太棒了 facts就按这个新标准来」.
 *
 * Two runs. The first rewords each fact; the second holds each against the
 * line it came from — without it the first took Adair Park, the
 * neighbourhood, for a park. Neither searches: nothing may be said that the
 * stored line and its sentence do not say.
 *
 * Nothing is dropped: 「先存最完整的版本 怎么删除和过滤是后话」. A fact that is
 * true of nearly every place, or means nothing to someone living there, is
 * reworded like the rest and carries why it is off the page. The rows are
 * `community_facts`; `community:profile` writes them and builds a page from
 * them (`pageFacts`).
 *
 * A city's and a metro area's facts are worded by the same two runs
 * (phase1307): one module, the level an argument. What differs is said in
 * `wider-facts.ts` (`FACTS_WORDS`) — the examples, and what "true of nearly
 * every…" is held against: every city near it, every large metro area. A
 * community's prompts are word for word what they were.
 */

export type Side = 'good' | 'watch';
export type LeftOut = 'everywhere' | 'means nothing' | 'unclear' | 'rule';

/** One fact as an answer had it. */
export interface FoundFact extends Pick<TourOwnLine, 'line' | 'why' | 'source'> {
  side: Side;
  /** Its place in that list, the most telling first. */
  place: number;
  /** A metro area's only: the group it is in (`AREA_FACT_TOPICS`). */
  topic?: AreaFactTopic | null;
}

/** The words written for it; `left_out` is why it is off the page. */
export interface WordedFact {
  plain_side: Side | null;
  plain_line: string | null;
  plain_why: string | null;
  left_out: LeftOut | null;
  /** The head it is drawn under and its place there; null until it is sorted (`fact-tiers.ts`). */
  tier?: FactTier | null;
  tier_rank?: number | null;
}

/** A row's head as its page carries it; nothing for a fact not sorted yet. PURE. */
export const headOf = (r: Pick<WordedFact, 'tier' | 'tier_rank'>) =>
  r.tier ? { tier: r.tier, ...(typeof r.tier_rank === 'number' ? { rank: r.tier_rank } : {}) } : {};

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** Every fact of an answer that says something and names its page. PURE. */
export function foundFacts(raw: { good?: unknown; watch?: unknown }): FoundFact[] {
  return (['good', 'watch'] as const).flatMap((side) => {
    const list = Array.isArray(raw[side]) ? (raw[side] as unknown[]) : [];
    return list
      .map((item) => {
        const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const topic = AREA_FACT_TOPICS.find((t) => t === r.topic);
        return {
          line: text(r.line),
          why: text(r.why),
          source: text(r.source),
          ...(topic ? { topic } : {}),
        };
      })
      .filter((f) => f.line && f.why && f.source)
      .map((f, place) => ({ side, place, ...f }));
  });
}

/** Stands for an answer, whatever run holds a copy of it and in whatever order its keys came back. */
export function answerId(facts: readonly FoundFact[]): string {
  return createHash('sha256')
    .update(JSON.stringify(facts.map((f) => [f.side, f.line, f.why, f.source])))
    .digest('hex')
    .slice(0, 16);
}

/** A fact as the rules of `own-lines.ts` print it, or null when they do not. */
const printable = (
  f: Pick<TourOwnLine, 'line' | 'why' | 'source'> & { side: Side },
  wider: boolean,
): TourOwnLine | null =>
  cleanOwnLines({ [f.side]: [f] }, { inPlainWords: true, wider })[f.side][0] ?? null;
/** As it was found: how long it is does not matter yet. */
const allowed = (f: FoundFact, wider: boolean): TourOwnLine | null =>
  cleanOwnLines({ [f.side]: [f] }, { anyLength: true, wider })[f.side][0] ?? null;

interface Asked extends TourOwnLine {
  id: string;
  neighbourhood: string;
  side: Side;
}

export function rewritePrompt(facts: readonly Asked[], level: FactsLevel = 'community'): string {
  const w = FACTS_WORDS[level];
  return `These are facts about ${w.things}, shown on a home buyer's phone in two short lists:
"good" (Good to know) and "watch" (Trade-off). The buyer sees only "line"; "why" opens on a tap.
Buyers say they cannot understand them. Put every one of them in plain words.

${w.rules}
- Only what "line" and "why" already say. Add no fact, figure, cause or consequence that is not there, and never guess at
  a meaning they do not give.
- A fact on the wrong side changes side.

Then mark, in "off", a fact that is one of these two and no other. A fact that is small, or that you find dull, is neither.
"everywhere" and "means nothing":
${w.notWorth}

Answer with JSON only, one entry for every id, the marked ones worded too:
{"facts":[{"id":"","side":"good","line":"","why":"","off":""}]}

FACTS
${JSON.stringify(
  facts.map(({ id, neighbourhood, side, line, why }) => ({
    id,
    [w.key]: neighbourhood,
    side,
    line,
    why,
  })),
  null,
  1,
)}`;
}

export function checkPrompt(
  pairs: readonly {
    id: string;
    neighbourhood: string;
    source_line: string;
    source_why: string;
    line: string;
    why: string;
  }[],
  level: FactsLevel = 'community',
): string {
  const w = FACTS_WORDS[level];
  return `Each of these facts about ${w.a} was rewritten in plainer words for a home buyer's phone.
Most buyers read "line" and never open "why": read it alone first, as they would, and ask what they would take from it.
"Sidewalks are limited to Campbellton Road" says the only sidewalks are there, where the source says few lead to it;
"Pay yearly to have your home checked" names one thing a membership brings and hides that it is a membership.
Then hold each rewrite against its source and answer one of three things.
- "ok": it is true to the source. Leave it exactly as it is, even if you would word it another way.
- "fix": the line alone would be taken for something else, or it says something the source does not — a cause, a figure,
  one place mistaken for another, every home where the source says some — or a buyer would not know what it means for
  them. Give it again, true, and as natural as a friend would say it: a correction that is stiff or hedged is no better.
  ${w.partial}
- "unclear": it cannot be both true and clear in ${OWN_LINE_MAX} characters. That it is small is no reason.

The rules the rewrite was held to:
${w.rules}

Answer with JSON only, one entry for every id:
{"facts":[{"id":"","verdict":"ok","line":"only for fix","why":"only for fix","wrong":"for fix and unclear: what was wrong, in ten words"}]}

FACTS
${JSON.stringify(
  pairs.map(({ id, neighbourhood, ...rest }) => ({ id, [w.key]: neighbourhood, ...rest })),
  null,
  1,
)}`;
}

/** The answer's entries by id; empty when it is not shaped as asked. */
function entries(text: string): Map<string, Record<string, unknown>> {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return new Map();
  let facts: unknown;
  try {
    facts = (JSON.parse(text.slice(start, end + 1)) as { facts?: unknown }).facts;
  } catch {
    return new Map();
  }
  return new Map(
    (Array.isArray(facts) ? facts : []).flatMap((f) =>
      f && typeof f === 'object' && typeof (f as { id?: unknown }).id === 'string'
        ? [[(f as { id: string }).id, f as Record<string, unknown>] as const]
        : [],
    ),
  );
}

/**
 * An answer written in plain words by its own ask (`buildFactsPrompt`,
 * phase1325): each row's plain words are its words as found, marked off the
 * page where the ask marked it or the rules refuse it. In place. PURE.
 */
export function wordedAsFound<T extends FoundFact & WordedFact>(
  rows: T[],
  raw: { good?: unknown; watch?: unknown },
  at: string,
): T[] {
  const offOf = new Map<string, LeftOut>();
  for (const side of ['good', 'watch'] as const)
    for (const item of Array.isArray(raw[side]) ? (raw[side] as unknown[]) : []) {
      const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const off = text(r.off);
      if (off === 'everywhere' || off === 'means nothing')
        offOf.set(`${side}|${text(r.line)}`, off);
    }
  for (const row of rows) {
    const printed = printable(row, false);
    Object.assign(row, {
      plain_side: row.side,
      plain_line: printed?.line ?? row.line,
      plain_why: printed?.why ?? row.why,
      left_out: offOf.get(`${row.side}|${row.line}`) ?? (printed ? null : 'rule'),
      worded_at: at,
    });
  }
  return rows;
}

export interface ToWord {
  /** Any name the caller knows the fact by. */
  id: string;
  /** The place it is a fact of: a neighbourhood, a city or a metro area, by name. */
  neighbourhood: string;
  fact: FoundFact;
}

/**
 * The words for each fact, by id. One not answered by both runs is not there
 * and is asked for another time. One the rules refuse as it was found is not
 * asked for: it is kept, and off the page.
 */
export async function wordFacts(
  all: readonly ToWord[],
  ask: (prompt: string) => Promise<string>,
  level: FactsLevel = 'community',
): Promise<Map<string, WordedFact>> {
  const wider = level !== 'community';
  const out = new Map<string, WordedFact>();
  const facts: (Asked & { of: ToWord })[] = [];
  for (const of of all) {
    const printed = allowed(of.fact, wider);
    if (printed)
      facts.push({
        ...printed,
        id: of.id,
        neighbourhood: of.neighbourhood,
        side: of.fact.side,
        of,
      });
    else out.set(of.id, { plain_side: null, plain_line: null, plain_why: null, left_out: 'rule' });
  }
  if (facts.length === 0) return out;
  const first = entries(await ask(rewritePrompt(facts, level)));
  const worded = facts.flatMap((f) => {
    const a = first.get(f.id);
    const line = text(a?.line);
    const why = text(a?.why);
    if (!a || !line || !why) return [];
    const side: Side = a.side === 'good' || a.side === 'watch' ? a.side : f.side;
    const off: LeftOut | null = a.off === 'everywhere' || a.off === 'means nothing' ? a.off : null;
    return [{ f, side, line, why, off }];
  });
  if (worded.length === 0) return out;
  const second = entries(
    await ask(
      checkPrompt(
        worded.map(({ f, line, why }) => ({
          id: f.id,
          neighbourhood: f.neighbourhood,
          source_line: f.line,
          source_why: f.why,
          line,
          why,
        })),
        level,
      ),
    ),
  );
  for (const w of worded) {
    const b = second.get(w.f.id);
    const verdict = text(b?.verdict);
    if (!/^(ok|fix|unclear)$/.test(verdict)) continue;
    const fixed = verdict === 'fix' && text(b?.line) && text(b?.why);
    const line = fixed ? text(b?.line) : w.line;
    const why = fixed ? text(b?.why) : w.why;
    const printed = printable({ side: w.side, line, why, source: w.f.source }, wider);
    const tooLong =
      !printed && allowed({ side: w.side, place: 0, line, why, source: w.f.source }, wider);
    out.set(w.f.id, {
      plain_side: w.side,
      plain_line: printed?.line ?? line,
      plain_why: printed?.why ?? why,
      left_out: w.off ?? (verdict === 'unclear' || tooLong ? 'unclear' : printed ? null : 'rule'),
    });
  }
  return out;
}

/** What a page prints of an answer's facts: every one not left out, the most telling first. PURE. */
export function pageFacts(rows: readonly (FoundFact & WordedFact)[]): OwnLines {
  const of = (side: Side, among: readonly (FoundFact & WordedFact)[]) =>
    among
      .filter((r) => r.left_out === null && r.plain_side === side && r.plain_line && r.plain_why)
      .sort((a, b) => a.place - b.place)
      .slice(0, OWN_LINES_PRINTED)
      .map((r) => ({
        line: r.plain_line as string,
        why: r.plain_why as string,
        source: r.source,
        ...headOf(r),
      }));
  const lists = (among: readonly (FoundFact & WordedFact)[]) =>
    cleanOwnLines({ good: of('good', among), watch: of('watch', among) }, { inPlainWords: true });
  // A metro area's facts are in groups (phase1399): each group is a list of
  // its own, held to a side's length by itself, and the groups follow one
  // another in their order.
  if (!rows.some((r) => r.topic)) return lists(rows);
  const groups = AREA_FACT_TOPICS.map((topic) => lists(rows.filter((r) => r.topic === topic)));
  return {
    good: groups.flatMap((g) => g.good),
    watch: groups.flatMap((g) => g.watch),
  };
}
