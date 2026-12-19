/**
 * The big chains, by name (phase721, moved here in phase762). Nothing in a
 * place's Google record says "chain", so the ones a buyer meets in every
 * suburb are named. Longer since phase1065, when a community's film stopped
 * showing them: the chains its plans held then are in. A franchise under its
 * owner's name ("Morgan's Ace Hardware") is found anywhere in the name.
 */
export const CHAIN_NAMES =
  /^(chick-fil-a|mcdonald'?s|starbucks|dunkin'?|chipotle|panera|subway|wendy'?s|taco bell|burger king|zaxby'?s|waffle house|cracker barrel|olive garden|cheesecake factory|cooper'?s hawk|main event|dave & buster'?s|publix|kroger|aldi|lidl|costco|sam'?s club|walmart|target|whole foods|trader joe'?s|sprouts|(the )?home depot|lowe'?s|macy'?s|dillard'?s|nordstrom|marshalls|tj maxx|t\.j\. maxx|ross|kohl'?s|dollar tree|dollar general|best buy|planet fitness|la fitness|life time|lifetime|orangetheory|amc\b|regal\b|cvs|walgreens|ingles|(the )?fresh market|food lion|home ?goods|barnes & noble|bass pro|belk\b|tractor supply|academy sports|petsmart|petco\b|hobby lobby|five below|(the )?ups store|fedex|united states postal service|snap fitness|crunch fitness|anytime fitness|workout anytime|burn boot camp|stretchlab|movie tavern|ncg cinemas?|dd'?s discounts|five guys|dairy queen|cava\b|mellow mushroom|golden krust|huey magoo'?s|playa bowls|eggs up grill|firebirds|pappadeaux|fogo de ch[aã]o|bb\.q chicken|popeyes|kfc\b|arby'?s|sonic drive-in|culver'?s|jersey mike'?s|jimmy john'?s|firehouse subs|wingstop|domino'?s|pizza hut|papa john'?s|little caesars|panda express|ihop\b|applebee'?s|chili'?s\b|longhorn steakhouse|outback steakhouse|texas roadhouse|red lobster|krispy kreme|shake shack|whataburger|cook out\b|raising cane'?s|moe'?s southwest|tropical smoothie|smoothie king|crumbl)|\bace hardware\b/i;

/** The chains where the weekly shop is done — the first a film says. */
const GROCERS =
  /^(publix|kroger|aldi|lidl|costco|samsclub|walmart|target|wholefoods|traderjoes|sprouts|ingles|freshmarket|foodlion)$/;

/**
 * The chain's name as the place writes it — "Publix" for "Publix Super Market
 * at Shakerag Shopping Center", "Ace Hardware" for "Morgan's Ace Hardware" —
 * or null when it is not one of `CHAIN_NAMES`.
 */
export function chainBrand(name: string): string | null {
  const hit = CHAIN_NAMES.exec(name.trim().replace(/’/g, "'"));
  return hit ? hit[0] : null;
}

/**
 * The chain a place belongs to — "publix" for "Publix Super Market at
 * Shakerag Shopping Center" — or null when it is not one of `CHAIN_NAMES`.
 */
export function chainOf(name: string): string | null {
  const brand = chainBrand(name);
  if (!brand) return null;
  return brand
    .toLowerCase()
    .replace(/^the /, '')
    .replace(/[^a-z0-9&]/g, '');
}

/**
 * The chains a film says instead of showing (phase1065). PURE.
 *
 * The nearest store of each chain within `withinM`, a grocer first — the
 * weekly shop is what a buyer asks about — then the nearest of the rest, `max`
 * in all. Each under its brand, not its branch.
 */
export function chainsToSay(
  places: ReadonlyArray<{ name: string; distance_m: number | null }>,
  withinM: number,
  max = 3,
): Array<{ name: string; miles: number }> {
  const nearest = new Map<string, { name: string; distance_m: number }>();
  for (const p of places) {
    const chain = chainOf(p.name);
    const brand = chainBrand(p.name);
    if (!chain || !brand || p.distance_m == null || p.distance_m > withinM) continue;
    const held = nearest.get(chain);
    if (!held || p.distance_m < held.distance_m) {
      nearest.set(chain, { name: brand, distance_m: p.distance_m });
    }
  }
  const byDistance = [...nearest.entries()].sort((a, b) => a[1].distance_m - b[1].distance_m);
  const grocer = byDistance.find(([chain]) => GROCERS.test(chain));
  const order = grocer ? [grocer, ...byDistance.filter((e) => e !== grocer)] : byDistance;
  return order.slice(0, max).map(([, p]) => ({ name: p.name, miles: p.distance_m / 1609 }));
}
