/**
 * The big chains, by name (phase721, moved here in phase762). Nothing in a
 * place's Google record says "chain", so the ones a buyer meets in every
 * suburb are named. Longer since phase1065, when a community's film stopped
 * showing them: the chains its plans held then are in. Nurseries and tutors
 * too since phase1192: Google files them with the schools. A franchise under its
 * owner's name ("Morgan's Ace Hardware") is found anywhere in the name.
 */
export const CHAIN_NAMES =
  /^(chick-fil-a|mcdonald'?s|starbucks|dunkin'?|chipotle|panera|subway|wendy'?s|taco bell|burger king|zaxby'?s|waffle house|cracker barrel|olive garden|cheesecake factory|cooper'?s hawk|main event|dave & buster'?s|publix|kroger|aldi|lidl|costco|sam'?s club|walmart|target|whole foods|trader joe'?s|sprouts|(the )?home depot|lowe'?s|macy'?s|dillard'?s|nordstrom|marshalls|tj maxx|t\.j\. maxx|ross|kohl'?s|dollar tree|dollar general|best buy|planet fitness|la fitness|life time|lifetime|orangetheory|amc\b|regal\b|cvs|walgreens|ingles|(the )?fresh market|food lion|home ?goods|barnes & noble|bass pro|belk\b|tractor supply|academy sports|petsmart|petco\b|hobby lobby|five below|(the )?ups store|fedex|united states postal service|snap fitness|crunch fitness|anytime fitness|workout anytime|burn boot camp|stretchlab|movie tavern|ncg cinemas?|dd'?s discounts|five guys|dairy queen|cava\b|mellow mushroom|golden krust|huey magoo'?s|playa bowls|eggs up grill|firebirds|pappadeaux|fogo de ch[aã]o|bb\.q chicken|popeyes|kfc\b|arby'?s|sonic drive-in|culver'?s|jersey mike'?s|jimmy john'?s|firehouse subs|wingstop|domino'?s|pizza hut|papa john'?s|little caesars|panda express|ihop\b|applebee'?s|chili'?s\b|longhorn steakhouse|outback steakhouse|texas roadhouse|red lobster|krispy kreme|shake shack|whataburger|cook out\b|raising cane'?s|moe'?s southwest|tropical smoothie|smoothie king|crumbl|freddy'?s frozen custard|(the )?goddard school|primrose school|kids '?r'? kids|kindercare|la petite academy|bright horizons|(the )?learning experience|(the )?sunshine house|(the )?cr[eè]me (de la cr[eè]me|school)|mathnasium|kumon)|\bace hardware\b/i;

/** `CHAIN_NAMES` anywhere in a text, as a whole word. */
const CHAIN_IN_TEXT = (() => {
  const m = /^\^\((.*)\)\|(.*)$/s.exec(CHAIN_NAMES.source);
  if (!m) throw new Error('CHAIN_NAMES changed shape');
  return new RegExp(`\\b(?:${m[1]})(?![\\w-])|${m[2]}`, 'gi');
})();
/** Where a description's subject ends: what follows says where it is or what is near. */
const SUBJECT_END =
  /\s(?:at|in|inside|within|with|featuring|showing|near|beside|behind|next to|located|under|during|surrounded|overlooking|along|on|from|for)\s|,/i;

/**
 * The chain a photo shows as its subject, when its place is not that chain
 * (phase1066). PURE.
 *
 * `withoutChains` keeps a chain out of a film by its place's NAME; a shopping
 * centre is no chain, and its Google photos are of the Target or the Publix in
 * it — Parkview Estates' board played "Storefront entrance of a Target store"
 * as Camp Creek Marketplace, Avignon's "Storefront of a Publix" as Cumming 400
 * Shopping Center. A chain is said, not shown (owner, phase1065). Read from
 * the description's subject only — the words before "at", "with",
 * "featuring" … — so Ponce City Market "with a CVS pharmacy at the base"
 * stays, and the Big Chicken "landmark sign at a KFC restaurant" too. A brand
 * written lower case is a word, not the brand ("subway tiles", "home goods").
 */
export function showsAChain(description: string | undefined, placeName = ''): string | null {
  const subject = (description ?? '').replace(/’/g, "'").split(SUBJECT_END)[0] ?? '';
  for (const m of subject.matchAll(CHAIN_IN_TEXT)) {
    const brand = m[0];
    if (!/^[A-Z0-9]/.test(brand)) continue;
    const after = subject.slice((m.index ?? 0) + brand.length);
    if (/^\s+(station|tiles?)\b/i.test(after)) continue;
    if (placeName.replace(/’/g, "'").toLowerCase().includes(brand.toLowerCase())) continue;
    return brand;
  }
  return null;
}

/**
 * The chains worth saying, by the errand each is for, the weekly shop first.
 * A chain of no kind here — a restaurant, a cinema, a department store, the
 * post office, a parcel shop — is not shown and not said either: "Publix, Ace, and USPS" told a
 * buyer nothing (phase1065.2).
 */
const ERRANDS: ReadonlyArray<RegExp> = [
  /^(publix|kroger|aldi|lidl|costco|samsclub|walmart|target|wholefoods|traderjoes|sprouts|ingles|freshmarket|foodlion)$/,
  /^(homedepot|lowes|acehardware|tractorsupply)$/,
  /^(cvs|walgreens)$/,
  /^(starbucks|dunkin)$/,
  /^(planetfitness|lafitness|lifetime|orangetheory|crunchfitness|anytimefitness|snapfitness|workoutanytime|burnbootcamp)$/,
  /^(kohls|tjmaxx|marshalls|ross|homegoods|bestbuy|dollartree|dollargeneral|fivebelow|petsmart|petco|hobbylobby|academysports|barnes&noble)$/,
];

/** Whether a place is one of the chains the weekly shop is done at. */
export function isGrocer(name: string): boolean {
  const chain = chainOf(name);
  return chain !== null && (ERRANDS[0]?.test(chain) ?? false);
}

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
 * One chain of each kind of errand (`ERRANDS`) — its nearest store within
 * `withinM` — the grocer first, since the weekly shop is what a buyer asks
 * about, then the other kinds nearest first, `max` in all: "Publix, The Home
 * Depot, Starbucks", not three supermarkets. Each under its brand, not its
 * branch.
 */
export function chainsToSay(
  places: ReadonlyArray<{ name: string; distance_m: number | null }>,
  withinM: number,
  max = 3,
): Array<{ name: string; miles: number }> {
  const nearest = new Map<number, { name: string; distance_m: number }>();
  for (const p of places) {
    const chain = chainOf(p.name);
    const brand = chainBrand(p.name);
    if (!chain || !brand || p.distance_m == null || p.distance_m > withinM) continue;
    const kind = ERRANDS.findIndex((re) => re.test(chain));
    if (kind < 0) continue;
    const held = nearest.get(kind);
    if (!held || p.distance_m < held.distance_m) {
      nearest.set(kind, { name: brand, distance_m: p.distance_m });
    }
  }
  const grocer = nearest.get(0);
  const rest = [...nearest.entries()]
    .filter(([kind]) => kind !== 0)
    .map(([, p]) => p)
    .sort((a, b) => a.distance_m - b.distance_m);
  return [...(grocer ? [grocer] : []), ...rest]
    .slice(0, max)
    .map((p) => ({ name: p.name, miles: p.distance_m / 1609 }));
}
