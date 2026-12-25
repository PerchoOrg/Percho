import { createHash } from 'node:crypto';
import type { TourOwnLine } from '../ai/community-tour-prompt';
import {
  NOT_WORTH_A_LINE,
  OWN_LINES_MAX,
  OWN_LINE_MAX,
  type OwnLines,
  PLAIN_FACT_RULES,
  cleanOwnLines,
} from './own-lines';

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
 */

export type Side = 'good' | 'watch';
export type LeftOut = 'everywhere' | 'means nothing' | 'unclear' | 'rule';

/** One fact as an answer had it. */
export interface FoundFact extends TourOwnLine {
  side: Side;
  /** Its place in that list, the most telling first. */
  place: number;
}

/** The words written for it; `left_out` is why it is off the page. */
export interface WordedFact {
  plain_side: Side | null;
  plain_line: string | null;
  plain_why: string | null;
  left_out: LeftOut | null;
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** Every fact of an answer that says something and names its page. PURE. */
export function foundFacts(raw: { good?: unknown; watch?: unknown }): FoundFact[] {
  return (['good', 'watch'] as const).flatMap((side) => {
    const list = Array.isArray(raw[side]) ? (raw[side] as unknown[]) : [];
    return list
      .map((item) => {
        const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return { line: text(r.line), why: text(r.why), source: text(r.source) };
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
const printable = (f: TourOwnLine & { side: Side }): TourOwnLine | null =>
  cleanOwnLines({ [f.side]: [f] }, { inPlainWords: true })[f.side][0] ?? null;
/** As it was found: how long it is does not matter yet. */
const allowed = (f: FoundFact): TourOwnLine | null =>
  cleanOwnLines({ [f.side]: [f] }, { anyLength: true })[f.side][0] ?? null;

interface Asked extends TourOwnLine {
  id: string;
  neighbourhood: string;
  side: Side;
}

export function rewritePrompt(facts: readonly Asked[]): string {
  return `These are facts about neighbourhoods, shown on a home buyer's phone in two short lists:
"good" (Good to know) and "watch" (Trade-off). The buyer sees only "line"; "why" opens on a tap.
Buyers say they cannot understand them. Put every one of them in plain words.

${PLAIN_FACT_RULES}
- Only what "line" and "why" already say. Add no fact, figure, cause or consequence that is not there, and never guess at
  a meaning they do not give.
- A fact on the wrong side changes side.

Then mark, in "off", a fact that is one of these two and no other. A fact that is small, or that you find dull, is neither.
"everywhere" and "means nothing":
${NOT_WORTH_A_LINE}

Answer with JSON only, one entry for every id, the marked ones worded too:
{"facts":[{"id":"","side":"good","line":"","why":"","off":""}]}

FACTS
${JSON.stringify(
  facts.map(({ id, neighbourhood, side, line, why }) => ({ id, neighbourhood, side, line, why })),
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
): string {
  return `Each of these facts about a neighbourhood was rewritten in plainer words for a home buyer's phone.
Most buyers read "line" and never open "why": read it alone first, as they would, and ask what they would take from it.
"Sidewalks are limited to Campbellton Road" says the only sidewalks are there, where the source says few lead to it;
"Pay yearly to have your home checked" names one thing a membership brings and hides that it is a membership.
Then hold each rewrite against its source and answer one of three things.
- "ok": it is true to the source. Leave it exactly as it is, even if you would word it another way.
- "fix": the line alone would be taken for something else, or it says something the source does not — a cause, a figure,
  one place mistaken for another, every home where the source says some — or a buyer would not know what it means for
  them. Give it again, true, and as natural as a friend would say it: a correction that is stiff or hedged is no better.
  When only part of the neighbourhood is meant, say "some homes" or "one section", and name the section in "why".
- "unclear": it cannot be both true and clear in ${OWN_LINE_MAX} characters. That it is small is no reason.

The rules the rewrite was held to:
${PLAIN_FACT_RULES}

Answer with JSON only, one entry for every id:
{"facts":[{"id":"","verdict":"ok","line":"only for fix","why":"only for fix","wrong":"for fix and unclear: what was wrong, in ten words"}]}

FACTS
${JSON.stringify(pairs, null, 1)}`;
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

export interface ToWord {
  /** Any name the caller knows the fact by. */
  id: string;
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
): Promise<Map<string, WordedFact>> {
  const out = new Map<string, WordedFact>();
  const facts: (Asked & { of: ToWord })[] = [];
  for (const of of all) {
    const printed = allowed(of.fact);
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
  const first = entries(await ask(rewritePrompt(facts)));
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
    const printed = printable({ side: w.side, line, why, source: w.f.source });
    const tooLong = !printed && allowed({ side: w.side, place: 0, line, why, source: w.f.source });
    out.set(w.f.id, {
      plain_side: w.side,
      plain_line: printed?.line ?? line,
      plain_why: printed?.why ?? why,
      left_out: w.off ?? (verdict === 'unclear' || tooLong ? 'unclear' : printed ? null : 'rule'),
    });
  }
  return out;
}

/** What a page prints of an answer's facts: the ones not left out, five a side, the most telling first. PURE. */
export function pageFacts(rows: readonly (FoundFact & WordedFact)[]): OwnLines {
  const of = (side: Side) =>
    rows
      .filter((r) => r.left_out === null && r.plain_side === side && r.plain_line && r.plain_why)
      .sort((a, b) => a.place - b.place)
      .slice(0, OWN_LINES_MAX)
      .map((r) => ({ line: r.plain_line as string, why: r.plain_why as string, source: r.source }));
  return cleanOwnLines({ good: of('good'), watch: of('watch') }, { inPlainWords: true });
}
