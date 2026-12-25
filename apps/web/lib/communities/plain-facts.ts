import { createHash } from 'node:crypto';
import type { TourOwnLine } from '../ai/community-tour-prompt';
import {
  NOT_WORTH_A_LINE,
  OWN_LINE_MAX,
  type OwnLines,
  PLAIN_FACT_RULES,
  cleanOwnLines,
} from './own-lines';

/**
 * A community's researched facts put in the words a buyer reads (phase1276).
 *
 * Owner, 2026-12-25: 「codex上次加的facts我咋有点看不懂呢？」. A line was a label
 * ("Rentals capped at 15 lots"), said it in an association's words
 * ("initiation fee", "design review"), or was there to fill three places
 * ("Extra access cards cost money"). On ten communities rewritten this way
 * (`/demos/facts-plain-v1`): 「太棒了 facts就按这个新标准来」.
 *
 * Two runs. The first rewrites each fact, or drops it; the second holds each
 * against the line it came from — without it the first took Adair Park, the
 * neighbourhood, for a park. Neither searches: nothing may be said that the
 * stored line and its sentence do not say.
 *
 * `community:profile` asks for this as it builds a page, once for each set of
 * lines (`factsKey`), and keeps the answer.
 */

/**
 * Goes up when every community's facts are to be asked for again. Not each
 * time the rules change: the 422 put in plain words before the last change
 * stand (owner 2026-12-25: 「做过的就不重新做」).
 */
const RULES_VERSION = 1;

type Side = 'good' | 'watch';

export interface FactsToPlain {
  slug: string;
  name: string;
  lines: OwnLines;
}

interface Asked extends TourOwnLine {
  id: string;
  slug: string;
  neighbourhood: string;
  side: Side;
}

/** Stands for a community's lines as research left them, under these rules. */
export function factsKey(c: Pick<FactsToPlain, 'name' | 'lines'>): string {
  return createHash('sha256')
    .update(JSON.stringify([RULES_VERSION, c.name, c.lines.good, c.lines.watch]))
    .digest('hex')
    .slice(0, 32);
}

const asked = (all: readonly FactsToPlain[]): Asked[] =>
  all.flatMap(({ slug, name, lines }) =>
    (['good', 'watch'] as const).flatMap((side) =>
      lines[side].map((f, i) => ({
        id: `${slug}/${side}/${i}`,
        slug,
        neighbourhood: name,
        side,
        ...f,
      })),
    ),
  );

export function rewritePrompt(facts: readonly Asked[]): string {
  return `These are facts about neighbourhoods, shown on a home buyer's phone in two short lists:
"good" (Good to know) and "watch" (Trade-off). The buyer sees only "line"; "why" opens on a tap.
Buyers say they cannot understand them. Go over each and answer whether it stays, and in what words.

DROP a fact for one of these two reasons and no other. A fact that is small, or that you find dull, stays.
${NOT_WORTH_A_LINE}
  Never guess at a meaning that "line" and "why" do not give.

REWRITE each fact that stays
${PLAIN_FACT_RULES}
- Only what "line" and "why" already say. Add no fact, figure, cause or consequence that is not there.
- A fact on the wrong side changes side.

Answer with JSON only, one entry for every id:
{"facts":[{"id":"","keep":true,"side":"good","line":"","why":"","reason":"only when dropped: 'everywhere' or 'means nothing'"}]}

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
- "fix": the line alone would be taken for something else, or it says something the source does not — a cause, a figure, one place mistaken for another, every home where the
  source says some — or a buyer would not know what it means for them. Give it again, true, and as natural as a friend
  would say it: a correction that is stiff or hedged is no better. When only part of the neighbourhood is meant, say
  "some homes" or "one section", and name the section in "why".
- "drop": it cannot be both true and clear in ${OWN_LINE_MAX} characters. That it is small is no reason.

The rules the rewrite was held to:
${PLAIN_FACT_RULES}

Answer with JSON only, one entry for every id:
{"facts":[{"id":"","verdict":"ok","line":"only for fix","why":"only for fix","wrong":"for fix and drop: what was wrong, in ten words"}]}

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

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/**
 * The communities' facts in plain words, by slug. One whose facts were not all
 * answered, by both runs, is left out and is asked again another time; one
 * whose facts were all dropped is there, with empty lists.
 */
export async function inPlainWords(
  all: readonly FactsToPlain[],
  ask: (prompt: string) => Promise<string>,
): Promise<Map<string, OwnLines>> {
  const facts = asked(all);
  if (facts.length === 0) return new Map();
  const first = entries(await ask(rewritePrompt(facts)));
  const kept = facts.flatMap((f) => {
    const a = first.get(f.id);
    return a?.keep === true && text(a.line) && text(a.why)
      ? [{ ...f, now: { line: text(a.line), why: text(a.why) }, to: a.side }]
      : [];
  });
  const second =
    kept.length > 0
      ? entries(
          await ask(
            checkPrompt(
              kept.map((f) => ({
                id: f.id,
                neighbourhood: f.neighbourhood,
                source_line: f.line,
                source_why: f.why,
                ...f.now,
              })),
            ),
          ),
        )
      : new Map<string, Record<string, unknown>>();

  const out = new Map<string, OwnLines>();
  for (const { slug } of all) {
    const mine = facts.filter((f) => f.slug === slug);
    const held = kept.filter((f) => f.slug === slug);
    if (mine.some((f) => typeof first.get(f.id)?.keep !== 'boolean')) continue;
    if (held.some((f) => !/^(ok|fix|drop)$/.test(text(second.get(f.id)?.verdict)))) continue;
    const lines: OwnLines = { good: [], watch: [] };
    for (const f of held) {
      const b = second.get(f.id) ?? {};
      if (b.verdict === 'drop') continue;
      const fixed = b.verdict === 'fix' && text(b.line) && text(b.why);
      const side: Side = f.to === 'good' || f.to === 'watch' ? f.to : f.side;
      lines[side].push({
        line: fixed ? text(b.line) : f.now.line,
        why: fixed ? text(b.why) : f.now.why,
        source: f.source,
      });
    }
    out.set(slug, cleanOwnLines(lines, { inPlainWords: true }));
  }
  return out;
}
