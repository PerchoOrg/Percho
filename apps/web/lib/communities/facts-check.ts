/**
 * A community's facts held against their pages before they are kept
 * (phase1342, facts v6) — and a city's, by the same check (phase1384), and a
 * metro area's (phase1399). An area's check has two clauses of its own: its
 * ask may work a sum from a page's rate ("on a $30,000 car, $900"), which is
 * no fault where the sum is right; and a correction that would turn a fact
 * round drops it — a count of jobs published every month had read "lost
 * 2,700" under Trade-off and come back "gained 4,400" on the same list, three
 * trials running.
 *
 * Owner 2026-12-27, of a second run that opens each fact's page: 「复查实际有
 * 帮助吗？」 — and, shown what it had changed on ten communities, 「留下」. Of 294
 * facts it had changed 36: 11 that a buyer would act on (a plan said further
 * on than its page has it, a figure, a fact that is another place's), 23 small
 * or neither better nor worse, and 2 it made worse, by putting a plain
 * sentence in doubtful words. So it may change three things and no others;
 * what a page does not say at all is not kept; everything else stands as the
 * ask wrote it. On ten communities drawn at random it then changed 2 facts of
 * 65, both rightly.
 *
 * PURE. The ask sends the prompt (`facts-ask.ts`), with a search: the check
 * reads the pages.
 */
import { OWN_LINE_MAX, OWN_WHY_MAX, cleanOwnLines } from './own-lines';
import type { FoundFact, WordedFact } from './plain-facts';

/** A fact as the check is shown it. */
export interface FactToCheck {
  id: string;
  side: 'good' | 'watch';
  line: string;
  why: string;
  source: string;
}

export function buildFactsCheckPrompt(
  place: { name: string; city?: string | null; state?: string | null },
  facts: readonly FactToCheck[],
  /** What the place is: a community's check says "neighbourhood", word for word as it was. */
  level: 'community' | 'city' | 'area' = 'community',
): string {
  const a = level === 'city' ? 'city' : level === 'area' ? 'area' : 'neighbourhood';
  const where = (level === 'community' ? [place.city, place.state] : [place.state])
    .filter(Boolean)
    .join(', ');
  // An area is told by its core city where the caller has it: "the metro area around Atlanta, GA".
  const around = [place.city, place.state].filter(Boolean).join(', ');
  const what =
    level === 'area'
      ? around
        ? `, the metro area around ${around},`
        : ''
      : where
        ? `, a ${a} in ${where},`
        : '';
  const worked =
    level === 'area'
      ? " (a sum worked rightly from the page's own rate on a plain example is no fault)"
      : '';
  const turned =
    level === 'area'
      ? ' Or putting it right would turn it round: a gain where it says a loss, a rise where it says a fall.'
      : '';
  return `Each of these facts about ${place.name}${what} is to go on a home buyer's phone: the buyer reads "line", and "why" on a tap. Open the page given as each one's source, read it, and hold the fact against it.

Answer one of four for each:
- "ok": the page says it. Leave it exactly as it is. Other words than the page's are no fault, nor is a small thing the page leaves unsaid.
- "fix": for three faults only, and only where a buyer would act on the difference:
    · a plan is further on in the fact than on the page — "begun" or "under way" where the page says planned, expected or proposed;
    · a figure or a date is not the page's${worked};
    · the fact is said of the whole ${a}, or of everyone, where the page means a part of it or some people.
  Change only the words that are wrong and keep the rest as it was. "line" is ${OWN_LINE_MAX} characters at most, "why" ${OWN_WHY_MAX}.
- "drop": the page does not say it, or is about another place and nothing on it ties the fact to this ${a}.${turned}
- "closed": the page would not open, or cannot be read.

JSON only, one entry for every id:
{"facts":[{"id":"f1","verdict":"ok"},{"id":"f2","verdict":"fix","line":"","why":"","wrong":"what was wrong, in ten words"},{"id":"f3","verdict":"drop","wrong":"why, in ten words"}]}

FACTS
${JSON.stringify(
  facts.map(({ id, side, line, why, source }) => ({ id, side, line, why, source })),
  null,
  1,
)}`;
}

/** The facts of an answer that the check is asked about: the ones a page may print, by a name of their own. PURE. */
export function factsToCheck<T extends FoundFact & WordedFact>(
  rows: readonly T[],
): { id: string; row: T }[] {
  return rows
    .filter((row) => row.left_out === null && row.plain_side && row.plain_line && row.plain_why)
    .map((row, i) => ({ id: `f${i + 1}`, row }));
}

export interface FactsChecked<T> {
  /** What is kept: the answer's rows without the ones their page does not say. */
  rows: T[];
  fixed: number;
  dropped: number;
  /** Pages that would not open: those facts stand unread. */
  closed: number;
}

/**
 * The check's answer applied to the rows it was asked about, in place: a fact
 * put right takes the check's words as a buyer's (as it was found stays in
 * `line`), one its page does not say leaves the rows, and every other stands.
 * A correction that does not fit a row of the phone is not taken. Throws when
 * the answer holds no verdict at all, so that an ask is not kept unchecked.
 * PURE.
 */
export function checkedFacts<T extends FoundFact & WordedFact>(
  rows: readonly T[],
  asked: readonly { id: string; row: T }[],
  answer: string,
): FactsChecked<T> {
  const said = new Map<string, Record<string, unknown>>();
  const start = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  if (start >= 0 && end > start) {
    let facts: unknown;
    try {
      facts = (JSON.parse(answer.slice(start, end + 1)) as { facts?: unknown }).facts;
    } catch {
      facts = null;
    }
    for (const f of Array.isArray(facts) ? facts : [])
      if (f && typeof f === 'object' && typeof (f as { id?: unknown }).id === 'string')
        said.set((f as { id: string }).id, f as Record<string, unknown>);
  }
  if (asked.length > 0 && !asked.some(({ id }) => said.has(id)))
    throw new Error('the check of the facts gave no verdict');
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const gone = new Set<T>();
  let fixed = 0;
  let closed = 0;
  for (const { id, row } of asked) {
    const a = said.get(id);
    const verdict = text(a?.verdict);
    if (verdict === 'drop') gone.add(row);
    else if (verdict === 'closed') closed += 1;
    else if (verdict === 'fix' && row.plain_side) {
      const side = row.plain_side;
      const fits = cleanOwnLines(
        { [side]: [{ line: text(a?.line), why: text(a?.why), source: row.source }] },
        { inPlainWords: true },
      )[side][0];
      if (!fits) continue;
      row.plain_line = fits.line;
      row.plain_why = fits.why;
      fixed += 1;
    }
  }
  return { rows: rows.filter((r) => !gone.has(r)), fixed, dropped: gone.size, closed };
}
