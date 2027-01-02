/**
 * What a community's explore page says (phase339) — the document stored in
 * `communities.profile`, and the `profile` field of the mobile community
 * detail (`GET /api/mobile/community/<slug>`).
 *
 * Types only. Stored shape and limits are the zod schema in
 * `apps/web/lib/zod/community-profile.ts`, which checks at compile time that
 * what it accepts still fits this.
 *
 * The page it feeds is ONE screen (owner 2026-11-15, on the eight-section
 * draft: "太长了 没人会看这么多"): six verdict lines and a handful of tiles.
 * Each tile is a finding — a figure or a word, one small chart, one line — and
 * the full chart is a tap away. So every block here carries two things: what
 * the tile prints, and what the sheet draws.
 *
 * Every block is optional but the verdict: a community is researched one block
 * at a time, and a tile with nothing behind it is not drawn.
 *
 * NO INCOME OR CRIME FIELD — the rule `communities.avg_income` and `city.ts`
 * already follow. Do not add one without the owner.
 *
 * `safety` (phase370) is not an exception to that. Owner 2026-11-22, asked
 * what the page's safety direction should carry: facts about the PLACE — how
 * far the nearest emergency room and fire station are, the FEMA flood zone —
 * and crime figures only as a link out to the agencies' own map. A crime
 * count, rate or grade still does not go in this document (`lenses.ts`
 * records why).
 */

export interface CommunityProfileSource {
  name: string;
  url?: string;
}

/** One position among peers: a dot on the line of everyone ranked. */
export interface CommunityRank {
  /** Rows are drawn under their group: "Schools", "Homes", "People". */
  group: string;
  /** "Elementary" */
  label: string;
  /** "two zones", "$747K" */
  note?: string;
  /** "#3 · #6" */
  rank: string;
  /** "of 1,220 in GA" */
  of: string;
  /** Share of peers ranked below, 0–100. Where the dot sits. */
  percentile: number;
  /** A second dot, when the row is two things (two school zones). */
  percentile2?: number;
  /** Set on the rows the page's tile shows (it takes the first four): the rank as the tile prints it, "#3–6". */
  tile?: string;
  /** A school row: how far the school is, straight-line, "0.4 mi". */
  distance?: string;
}

export const HOME_KINDS = ['house', 'townhome', 'condo'] as const;
export type HomeKind = (typeof HOME_KINDS)[number];
export const HOME_AMENITIES = [
  'pool',
  'clubhouse',
  'tennis',
  'playground',
  'pickleball',
  'gated',
  'golf',
  'lake',
  // Since phase1093. A build from before it leaves a word it does not know out.
  'fitness',
  'trails',
  'dogpark',
] as const;
export type HomeAmenity = (typeof HOME_AMENITIES)[number];
/**
 * What most homes in a community have (phase1093): a bedroom on the main
 * level, a basement, a garage for three cars.
 */
export const HOME_FEATURES = ['mainBedroom', 'basement', 'garage3'] as const;
export type HomeFeature = (typeof HOME_FEATURES)[number];
/**
 * What one home for sale is asked for in Filters, beside its numbers and its
 * kind (phase1651), as `homeTraits` in the web app's `listings/home-details.ts`
 * reads it off the listing. In this order: a home's are kept as bits.
 */
export const HOME_TRAITS = [
  'mainBedroom',
  'oneLevel',
  'basement',
  'garage3',
  'ownPool',
  'new',
  'gated',
] as const;
export type HomeTrait = (typeof HOME_TRAITS)[number];
/**
 * What Filters find a community by (phase1651), in the order they list them:
 * looser than what its page prints (`fmls-stats/search-amenities.ts`). A
 * clubhouse goes with a pool and half of all places are near a trail: neither
 * tells places apart.
 */
export const SEARCH_AMENITIES = [
  'gated',
  'pool',
  'tennis',
  'pickleball',
  'playground',
  'golf',
  'lake',
  'fitness',
  'dogpark',
  'adult',
] as const;
export type SearchAmenity = (typeof SEARCH_AMENITIES)[number];
/**
 * The places of work Search's "Close to work" offers (phase1095) — the four
 * every city's page is measured to (`ANCHORS` in the web app's
 * `tour-steps/city-profile.ts`). Owner, 2026-12-21, on the drive to a
 * highway: 「我在意的是堵不堵车 上班时长」.
 */
export const WORK_PLACES = ['downtown', 'buckhead', 'perimeter', 'airport'] as const;
export type WorkPlace = (typeof WORK_PLACES)[number];
/** The tenth, middle and ninetieth of something: what most homes are, not all. */
export interface HomeSpan {
  lo: number;
  mid: number;
  hi: number;
}

/**
 * One researched line about the place itself (phase1210): what it says, the
 * sentence a buyer reads on opening it, and where it comes from — a page, or
 * "material" for what Percho's own research already held.
 */
export interface CommunityFact {
  /** 34 characters at most: "Pool is a private club". */
  line: string;
  why: string;
  source: string;
  /** Which of the three heads it is drawn under (phase1564); none until it is sorted. */
  tier?: FactTier;
  /** Its place under that head, 0 the one that matters most to a reader. */
  rank?: number;
}
/** `CommunityProfile.facts`, for the pages that carry it alone. */
export type CommunityFacts = NonNullable<CommunityProfile['facts']>;

/**
 * The three heads a place's facts are drawn under, at every level (phase1564).
 * Owner 2026-12-30, of the two there were: 「good to know and tradeoff 听着有点
 * 吓人 比如什么路要在2027年关闭 这是一个信息 但是不会过于影响生活」 — "perk" is
 * Perks, "know" is Good to know, "heads_up" is Heads up.
 */
export const FACT_TIERS = ['perk', 'know', 'heads_up'] as const;
export type FactTier = (typeof FACT_TIERS)[number];

/**
 * A place's facts by head, each head's most telling first. They still come as
 * the two lists they were found in, which the films and the apps before
 * phase1564 read; a fact not sorted yet is a perk from "good" and plain from
 * "watch", never a heads up nobody judged it to be. PURE.
 */
export function factTiers<F extends CommunityFact>(facts: {
  good: readonly F[];
  watch: readonly F[];
}): Record<FactTier, F[]> {
  const all = [
    ...facts.good.map((f) => ({ f, tier: f.tier ?? 'perk' })),
    ...facts.watch.map((f) => ({ f, tier: f.tier ?? 'know' })),
  ];
  const of = (tier: FactTier) =>
    all
      .filter((x) => x.tier === tier)
      .sort((a, b) => (a.f.rank ?? all.length) - (b.f.rank ?? all.length))
      .map((x) => x.f);
  return { perk: of('perk'), know: of('know'), heads_up: of('heads_up') };
}
/** The host a fact's page is on: "windwardhomesga.com"; null for Percho's own research. */
export function factHost(source: string): string | null {
  if (!/^https?:\/\//.test(source)) return null;
  return source.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] ?? source;
}
/** The everyday kinds a community's nearest place is named for. */
export const NEAREST_KINDS = ['groceries', 'pharmacy', 'park', 'library'] as const;
export type NearestKind = (typeof NEAREST_KINDS)[number];

/** `CommunityProfile.homeFacts`, for the cards and lists that carry it alone. */
export type CommunityHomeFacts = NonNullable<CommunityProfile['homeFacts']>;
/** `CommunityProfile.commute`, for the cards and rows that carry it alone. */
export type CommunityCommute = NonNullable<CommunityProfile['commute']>;

export interface CommunityProfile {
  /** The day the figures were gathered, YYYY-MM-DD. */
  asOf: string;
  /** The page's opening lines: what it is good for, what to think twice about. */
  verdict: { good: string[]; watch: string[] };
  ranks?: {
    rows: CommunityRank[];
    /** The schools ranked, as links. */
    schools?: Array<{ name: string; url: string }>;
    note?: string;
  };
  homeValue?: {
    /** What the series measures: "ZIP 30005". */
    area: string;
    /** "$747K" */
    display: string;
    /** The tile's line: "+60% since 2020". */
    change: string;
    /** The sheet's line: "Up 60% since 2020. Flat since 2024." */
    headline: string;
    /** What it is drawn against: "Metro Atlanta". */
    baseline: string;
    /** USD, one point a year, oldest first. */
    series: Array<{ year: number; value: number; baseline: number }>;
    /** What a month of owning costs before the mortgage. */
    holding?: {
      /** "≈ $940" */
      display: string;
      /** "a month to hold a typical 30005 home, before the mortgage" */
      basis: string;
      rows: Array<{ label: string; usd: number; note?: string }>;
    };
  };
  /**
   * What a home in THIS community is worth, until sold prices arrive with the
   * listing feed (phase404.16). `homeValue` above is its city's or ZIP's; a
   * card for one community must not print its city's figure as its own
   * (owner 2026-11-27: 「应该写的是这个小区的price」, then 「先给一个估值 不要
   * 空着」). An estimate, and worded as one.
   */
  estimate?: {
    /** "$1.2M" */
    display: string;
    /** What the figure is, under it: "est. home value", "new homes from". */
    label: string;
    /** How it was arrived at: "Median county appraisal of 393 homes". */
    basis: string;
  };
  /**
   * The drive to the nearest highway on-ramp (phase404.20) — the third figure
   * over the community's feed card, where the straight-line distance to
   * Atlanta used to be: that was the same on every community of a city.
   */
  /**
   * The school district its own schools belong to (phase1096): "Forsyth
   * County", "Atlanta Public Schools" — the district as the state's school
   * list names it. Search's "School area" finds communities by it.
   */
  schoolDistrict?: string;
  /**
   * Its city's middle sale (phase1101), where the community has too few sales
   * of its own: what its card prints as its "median price".
   */
  cityPrice?: { city: string; mid: number; sales: number };
  /**
   * The drive from the community to each place of work (phase1095), in
   * whole minutes — `scripts/admin/import-community-commute.ts` says how it is
   * worked out. Both figures are the same since phase1682, for installed apps
   * that read the two.
   */
  commute?: {
    /** The day they were worked out, YYYY-MM-DD. */
    asOf: string;
    to: Partial<Record<WorkPlace, { offPeak: number; rush: number }>>;
  };
  highway?: {
    /** "6 min" */
    display: string;
    /** "to I-85" */
    label: string;
    /** "Drive to the nearest I-85 on-ramp, 3.4 mi, without traffic" */
    basis: string;
  };
  /**
   * A figure of the place's own that takes the schools slot on its card, for a
   * place where schools are not what a buyer weighs — a beach island's second
   * homes (Fripp Island, owner 2026-12-01: not a school grade). A fact about
   * the PLACE, never about who should live there. The schools stay on the page.
   */
  feature?: {
    /** "3 mi" */
    display: string;
    /** "of beach" */
    label: string;
    /** Where the figure comes from. */
    basis: string;
  };
  /**
   * An age-restricted community (phase1245): a fact of the place, with the
   * page that says it. On its card "55+" stands where the schools would.
   */
  age?: {
    /** 55: the youngest a resident the rule asks for may be. */
    min: number;
    /** The sentence of the community's own page that says so. */
    rule: string;
    /** That page. */
    source: string;
  };
  dues?: {
    /** "$824" */
    display: string;
    /** "a year" */
    period: string;
    /** "The lake is yours. The pool is a club." */
    headline: string;
    /** The tile's two lines. */
    tile: { included: string; separate: string };
    included: Array<{ title: string; note?: string }>;
    /** What costs extra, each with where to ask. */
    separate: Array<{ title: string; note?: string; url?: string }>;
  };
  /** The words residents use, against how common each is nearby. */
  words?: {
    /** The rarest one — the tile's figure: "Convenient". */
    lead: string;
    /** "1 in 6 communities say it" */
    leadNote: string;
    /** "Alpharetta's 342 communities" */
    scope: string;
    /** Rarest first. `pct` is the share of the scope that says the same word. */
    rows: Array<{ word: string; pct: number }>;
  };
  /** Dated things nearby. The page drops the ones that have passed. */
  events?: Array<{
    /** YYYY-MM-DD */
    date: string;
    /** Last day, for something that runs. */
    until?: string;
    title: string;
    /** "Avalon · 2.9 mi" */
    where: string;
    url?: string;
  }>;
  /**
   * What homes here cost (phase776): the 10th, middle and 90th closed sale
   * from FMLS where five or more sold (`basis` "sold"), otherwise the same of
   * today's list prices ("asking"); `count` is how many. The Search and Saved
   * tiles print `lo`–`hi`. Owner, 2026-12-07: 「有成交价用成交价 没有就用挂牌」.
   */
  priceRange?: HomeSpan & { basis: 'sold' | 'asking'; count: number };
  /**
   * The larger place `priceRange` and `homeFacts` are of, where none sold
   * under the community's own name (phase1578): "Windward". Absent where they
   * are its own. Owner, 2026-12-30, 「好」 to 「没有就标明是大社区的数据」.
   */
  salesOf?: string;
  /** Facts about the place, never about crime (see the header). */
  /**
   * What the homes sold here say about the place (phase740): which kinds it
   * has, when they were built, how large they and their lots are, what the
   * association charges and what it shares. Read from FMLS closed sales —
   * `sales` and `since` are the basis the page prints beside them. Search
   * finds communities by these and the feed's questions are decided by them.
   */
  homeFacts?: {
    /** Closed sales the figures are read from. */
    sales: number;
    /** The first month of the window: "2024-12". */
    since: string;
    /** Kinds that are two fifths or more of the sales, commonest first. */
    kinds: HomeKind[];
    /** Year built — the 10th, middle and 90th sale. */
    built?: HomeSpan;
    /** Finished square feet, finished basements included. */
    sqft?: HomeSpan;
    lotAcres?: HomeSpan;
    /** The association's dues by the month, at the middle sale. */
    duesMonthly?: number;
    /** What the association shares, named on half or more of the listings. */
    amenities: HomeAmenity[];
    /** Bedrooms — the 10th, middle and 90th sale (phase1093). */
    beds?: HomeSpan;
    /** What half or more of the homes sold have (phase1093); absent on a profile stored before it. */
    features?: HomeFeature[];
  };
  /**
   * What research found about the place itself (phase1210): what it has that
   * its neighbours do not, and what an owner lives with — the place page's
   * and the comparison's "Facts". From the community's research since
   * phase1199, and from one pass over the communities filmed before it
   * (`scripts/admin/data/community-own-lines.json`); every line held to
   * `cleanOwnLines`. Never who lives there, never crime.
   */
  facts?: { good: CommunityFact[]; watch: CommunityFact[] };
  /**
   * The nearest place of an everyday kind among the places researched around
   * the community (phase1210), by straight line. The comparison's
   * Convenience rows; the hospital is in `safety`.
   */
  nearest?: Array<{ kind: NearestKind; name: string; miles: number }>;
  safety?: {
    rows: Array<{
      /** "Hospital", "Fire station", "Flood zone" */
      label: string;
      /** "Northside Hospital Forsyth", "Minimal flood hazard" */
      name: string;
      /** "2.4 mi", "Zone X" */
      note?: string;
    }>;
  };
  /**
   * Places to go on from the page. `group` is the heading a link sits under
   * ("Community", "Homes", "Schools", "Safety", "City"); a profile stored
   * before phase370 has none.
   */
  links?: Array<{ label: string; url: string; group?: string }>;
  sources: CommunityProfileSource[];
}

/**
 * What every card's and page's price is called (phase1101). "median home
 * price" until phase1110 — too long for a quarter of the card's row (owner,
 * 2026-12-21: 「median home price太长了」, then 「词1」).
 */
export const PRICE_LABEL = 'median price';

/**
 * A community's price as its card and its page print it (phase1101): the
 * middle of its own FMLS sales, else its city's — both "median price" since
 * phase1110.5 (owner, 2026-12-21: 「全部都用median price」; the city's was
 * "city median price").
 * Null where FMLS has neither — the caller falls back to the estimate.
 * One function, so the card (server) and the page (phone) cannot disagree.
 */
export function communityPrice(
  profile: Pick<CommunityProfile, 'priceRange' | 'cityPrice'>,
): { mid: number; label: string } | null {
  if (profile.priceRange?.basis === 'sold')
    return { mid: profile.priceRange.mid, label: PRICE_LABEL };
  if (profile.cityPrice) return { mid: profile.cityPrice.mid, label: PRICE_LABEL };
  return null;
}
