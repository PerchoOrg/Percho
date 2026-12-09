/**
 * What a photo's subject is, as the vision model sees it (phase863). A city
 * film shows places: Roswell's fourth cut opened its Historic District beat on
 * a shopping centre's clock tower and showed City Hall by its lobby directory
 * board — both of the right town, neither a place to show.
 */
export const NOT_SHOWN_SUBJECTS = ['shopping_centre', 'business', 'interior', 'sign'] as const;
export type Subject = 'place' | (typeof NOT_SHOWN_SUBJECTS)[number] | 'other';

/** The vision model's answer about a photo's place, or "unsure" when it cannot be read. PURE. */
export function parseIdentityAnswer(text: string): {
  verdict: 'yes' | 'no' | 'unsure';
  why: string;
  subject?: Subject;
} {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return { verdict: 'unsure', why: 'no answer' };
  try {
    const a = JSON.parse(m[0]) as { verdict?: unknown; why?: unknown; subject?: unknown };
    const verdict = a.verdict === 'yes' || a.verdict === 'no' ? a.verdict : 'unsure';
    const subject = (['place', 'other', ...NOT_SHOWN_SUBJECTS] as readonly string[]).includes(
      a.subject as string,
    )
      ? (a.subject as Subject)
      : undefined;
    return {
      verdict,
      why: typeof a.why === 'string' ? a.why.slice(0, 200) : '',
      ...(subject ? { subject } : {}),
    };
  } catch {
    return { verdict: 'unsure', why: 'unreadable answer' };
  }
}
