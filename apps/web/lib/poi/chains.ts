/**
 * The big chains, by name (phase721, moved here in phase762). Nothing in a
 * place's Google record says "chain", so the ones a buyer meets in every
 * suburb are named.
 */
export const CHAIN_NAMES =
  /^(chick-fil-a|mcdonald'?s|starbucks|dunkin'?|chipotle|panera|subway|wendy'?s|taco bell|burger king|zaxby'?s|waffle house|cracker barrel|olive garden|cheesecake factory|cooper'?s hawk|main event|dave & buster'?s|publix|kroger|aldi|lidl|costco|sam'?s club|walmart|target|whole foods|trader joe'?s|sprouts|(the )?home depot|lowe'?s|macy'?s|dillard'?s|nordstrom|marshalls|tj maxx|t\.j\. maxx|ross|kohl'?s|dollar tree|dollar general|best buy|planet fitness|la fitness|life time|lifetime|orangetheory|amc\b|regal\b|cvs|walgreens)/i;

/**
 * The chain a place belongs to — "publix" for "Publix Super Market at
 * Shakerag Shopping Center" — or null when it is not one of `CHAIN_NAMES`.
 */
export function chainOf(name: string): string | null {
  const hit = CHAIN_NAMES.exec(name.trim().replace(/’/g, "'"));
  if (!hit) return null;
  return hit[0]
    .toLowerCase()
    .replace(/^the /, '')
    .replace(/[^a-z0-9&]/g, '');
}
