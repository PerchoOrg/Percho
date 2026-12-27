/**
 * A community's Facts as the writer of its film is given them (phase1347,
 * tried on three communities; not on main). PURE.
 *
 * Owner 2026-12-27: 「我的直觉是facts要生动的融入现有的台词并且占有重要比例 言之
 * 有物 可以track」. Until now a film never saw them: `plan` asked the web about
 * the community a second time, by another question (`aboutPlace`: what the
 * land was, who built it, what its name comes from), and a film told how a
 * school got its name while the page said the lake may not be swum in.
 *
 * What a page prints in a row of 44 characters a film says in a sentence, so
 * a fact too long for its row is still a fact here. What is still to come is
 * not given at all (owner: 「同意 给多一点确定性比较好」): a film plays for a year
 * or more, and a plan is not a place.
 */

export interface OwnFact {
  side: 'good' | 'watch';
  line: string;
  why: string;
  source: string;
}

/** As a line names it: `c1`, `c2`, in the order given. */
export const ownId = (i: number): string => `c${i + 1}`;

/**
 * Still to come, or under way: approved, planned, being built. A rule that
 * "permits" a thing or needs "approval" is a rule, and stays.
 */
const TO_COME =
  /\b(planned|proposed|approved|got the ok|under ?way|under construction|being built|(still )?to be built|will (be|open|start|begin|add|bring|get|have)|(is|are) due|expects? (construction|to)|could (grow|become|be|get)|coming soon|slated|scheduled to)\b/i;
export const isToCome = (f: Pick<OwnFact, 'line' | 'why'>): boolean =>
  TO_COME.test(f.line) || TO_COME.test(f.why);

/** The facts a film may tell, the page's order kept: a buyer's "good" first. */
export const factsForFilm = (facts: readonly OwnFact[]): OwnFact[] =>
  facts.filter((f) => !isToCome(f));

/** For the prompt: `[c1] + line. why`. */
export const renderOwnFacts = (facts: readonly OwnFact[]): string =>
  facts
    .map((f, i) => `  [${ownId(i)}] ${f.side === 'good' ? '+' : '−'} ${f.line}. ${f.why}`)
    .join('\n');

/** For whom a fact is so, where it is not so for every home. */
const REACH: ReadonlyArray<{ of: RegExp; kept: RegExp; say: string }> = [
  {
    // Not "join": "take the ramp to join the trail" was sent back as a club's, and
    // the line came back "if you're a club member, take your bike to Delmar".
    of: /\bmembers?(hip)?\b/i,
    kept: /\bmembers?(hip)?\b|\bjoin|\bclub\b|\bextra\b|\bseparate/i,
    say: 'its members, as the fact says',
  },
  {
    of: /\b(some|certain|most) (homes|lots|owners|buyers)\b|\bone section\b|\blakefront (owners|homes|lots)\b/i,
    kept: /\b(some|certain|most|one section|lakefront|not every|not all)\b/i,
    say: 'some homes, not all',
  },
];

/**
 * Whom a fact is so for, when a line that tells it says it of everyone: "Swim
 * for the Barracudas", of a team the club's members alone may join. Null when
 * the line keeps the fact's reach, or it has none.
 */
export function widened(text: string, fact: OwnFact): string | null {
  const said = `${fact.line} ${fact.why}`;
  for (const r of REACH) if (r.of.test(said) && !r.kept.test(text)) return r.say;
  return null;
}
