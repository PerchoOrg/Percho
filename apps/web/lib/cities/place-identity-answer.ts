/** The vision model's answer about a photo's place, or "unsure" when it cannot be read. PURE. */
export function parseIdentityAnswer(text: string): {
  verdict: 'yes' | 'no' | 'unsure';
  why: string;
} {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return { verdict: 'unsure', why: 'no answer' };
  try {
    const a = JSON.parse(m[0]) as { verdict?: unknown; why?: unknown };
    const verdict = a.verdict === 'yes' || a.verdict === 'no' ? a.verdict : 'unsure';
    return { verdict, why: typeof a.why === 'string' ? a.why.slice(0, 200) : '' };
  } catch {
    return { verdict: 'unsure', why: 'unreadable answer' };
  }
}
