/**
 * What the homes sold in a community say about it (phase740): which kinds of
 * home it has, when they were built, how large they and their lots are, what
 * the association charges and what it shares.
 *
 * Why: the owner asked for the feed's communities to be found the way homes
 * are — 「把fmls sold and active home的数据转化到community层面 比如这个小区的
 * built year 平均大小 hoa」 — and ruled that this is ordinary use of the feed
 * (2026-12-07: 「这只是正常用fmls的数据 全部方案和实现都根据fmls」). Design:
 * `docs/design/community-finder.md`.
 *
 * Counts, medians and shares of stored fields — arithmetic, no model.
 *
 * ── What homes here cost (phase776) ─────────────────────────────────────────
 * Owner, 2026-12-07: 「有成交价用成交价 没有就用挂牌」. The 10th to the 90th
 * closed sale; with nothing sold, the same of what is for sale today, by its
 * list price. A community with neither has no range, and one with only
 * listings gets a row without the other figures (`sales` 0).
 *
 * One sale is enough (phase1574). Until then a place needed five, and one with
 * four showed its city's price as its own. Owner, 2026-12-30, of Crabapple
 * Parc: 「只要有交易 就用真实的数据 4、5个也是真实的」. Schools alone still ask
 * for more: a school is typed by an agent, and one listing is no evidence.
 *
 * ── Whose sales are a community's ───────────────────────────────────────────
 * The feed names a subdivision in free text. As in `build.ts`, a name is
 * normalised and filed with its county; from there, for one Percho community:
 *
 *   1. the group with its own name in its own county, and any name listed for
 *      it in `scripts/admin/data/community-fmls-names.json` (the feed's "Del
 *      Webb Chateau Elan" is Percho's "Del Webb at Chateau Elan");
 *   2. its sections — a group whose name starts with the community's
 *      ("Windward Lake Shore"), centred within `NEAR_KM`, and not one that
 *      file lists as a neighbour of it: Vickery Lake is no part of Vickery,
 *      whose price range and homes for sale it was in (phase1594);
 *   3. only when 1 and 2 found nothing: a group whose name the community's
 *      starts with ("Palisades" for "Palisades at Sawnee Village"), centred
 *      within `NEAR_KM`. Never otherwise — a section must not take the whole
 *      master community's sales. Such figures are the whole's and are said to
 *      be (`wholeOf`, phase1578). Nor from a group named as its city is: the
 *      ten sales an agent filed under "Dunwoody" are not what "Dunwoody
 *      Commons" is part of, and the city's own price stands in instead.
 *
 * Then sale by sale: one that carries a point further than `REACH_KM` from
 * the community is another place of the same name and is left out.
 *
 * ── Bedrooms and what a home has (phase1093) ────────────────────────────────
 * Owner, 2026-12-21, on the Search filters drawn in `/demos/search-saved-v2`
 * — bedrooms, a bedroom on the main level, a basement, a three-car garage,
 * a fitness centre, trails, a dog park and 55+ were shown as waiting on this
 * build: 「需要补数据就补数据」. Bedrooms are a span like the year and the
 * size; the rest are shares of the sales, as the amenities are, and the page
 * builder decides what share makes one the community's.
 *
 * Not 55+: the feed has no field for it (`SeniorCommunityYN` is not among its
 * 295 — `community:facts --fields`), and read off the community features
 * instead, not one of the 235 filmed communities had it named on half its
 * listings, or on a third (2026-12-21). It needs another source.
 */
import { titleCaseName } from '../communities/naming';
import { type PerchoCommunity, countyName, normalizeSubdivision } from './build';

/** The fields asked of the feed — nothing that names a person or an address. */
export const FACTS_SELECT = [
  'ListingKey',
  'SubdivisionName',
  'CountyOrParish',
  'Latitude',
  'Longitude',
  'PropertySubType',
  'YearBuilt',
  'BuildingAreaTotal',
  'LotSizeAcres',
  'ClosePrice',
  'ListPrice',
  'AssociationFee',
  'AssociationFeeFrequency',
  'CommunityFeatures',
  'FMLS_SpecialCircumstances',
  'BedroomsTotal',
  'MainLevelBedrooms',
  'Basement',
  'GarageSpaces',
  'City',
  'StateOrProvince',
  'ElementarySchool',
  'MiddleOrJuniorSchool',
  'HighSchool',
] as const;

export interface FactsRow {
  ListingKey: string;
  SubdivisionName: string | null;
  CountyOrParish: string | null;
  Latitude: number | null;
  Longitude: number | null;
  PropertySubType: string | null;
  YearBuilt: number | null;
  /** Finished basements included; the feed has no above-grade area on a third of its rows. */
  BuildingAreaTotal: number | null;
  LotSizeAcres: number | null;
  /** Closed rows only. */
  ClosePrice?: number | null;
  ListPrice?: number | null;
  AssociationFee: number | null;
  AssociationFeeFrequency: string | null;
  CommunityFeatures: string[] | string | null;
  /** "Active Adult Community" among the seller's circumstances; the rest is not read. */
  FMLS_SpecialCircumstances?: string[] | string | null;
  /** Absent on a row read before phase1093's fields were asked for. */
  BedroomsTotal?: number | null;
  MainLevelBedrooms?: number | null;
  /** What the basement is, as the feed lists it; "None" and a crawl space are no basement. */
  Basement?: string[] | string | null;
  GarageSpaces?: number | null;
  /** The address's city — the post office's, as the app's cities are (phase1101). */
  City?: string | null;
  StateOrProvince?: string | null;
  /** As the listing's agent typed them. */
  ElementarySchool?: string | null;
  MiddleOrJuniorSchool?: string | null;
  HighSchool?: string | null;
}

export type HomeKind = 'house' | 'townhome' | 'condo';

/** What an association shares, as the feed's agents name it. */
export const AMENITIES = {
  pool: /pool/i,
  clubhouse: /clubhouse/i,
  tennis: /tennis/i,
  playground: /playground/i,
  pickleball: /pickleball/i,
  gated: /gated/i,
  golf: /golf/i,
  lake: /lake/i,
  fitness: /fitness|\bgym\b/i,
  trails: /trail|greenway/i,
  dogpark: /dog park/i,
  /** For buyers 55 and over (phase1651). */
  adult: /^active adult/i,
} as const;
export type Amenity = keyof typeof AMENITIES;

/**
 * What a home has, each a share of the sales: a bedroom on the main level
 * (any bedroom — the feed counts them by level and does not say which is the
 * owner's), a basement, a garage for three cars.
 */
export const HOME_FEATURES = ['mainBedroom', 'basement', 'garage3'] as const;
export type HomeFeature = (typeof HOME_FEATURES)[number];

/** A basement the feed names: anything but "None", a slab or a crawl space. */
export const NO_BASEMENT = /^(none|slab|slab\/none|crawl ?space)$/i;
function basement(row: FactsRow): boolean {
  const b = row.Basement;
  const named = Array.isArray(b) ? b : b ? [b] : [];
  return named.some((v) => v.trim() !== '' && !NO_BASEMENT.test(v.trim()));
}

const FEATURE: Record<HomeFeature, (row: FactsRow) => boolean> = {
  mainBedroom: (r) => typeof r.MainLevelBedrooms === 'number' && r.MainLevelBedrooms >= 1,
  basement,
  garage3: (r) => typeof r.GarageSpaces === 'number' && r.GarageSpaces >= 3,
};

/** The tenth, middle and ninetieth sale: what most homes here are, not all. */
export interface Span {
  lo: number;
  mid: number;
  hi: number;
}

/** What homes here cost: sold where any sold, else asking. */
export interface PriceRange extends Span {
  basis: 'sold' | 'asking';
  /** The sales or listings it is read from. */
  count: number;
}

export type SchoolLevel = 'elementary' | 'middle' | 'high';

/** One school a community's listings name, and how many of them do. */
export interface NamedSchool {
  /** The feed's commonest spelling: "Puckett's Mill". */
  name: string;
  listings: number;
}

/** The schools named at each level, most-named first; a level no listing names is absent. */
export type NamedSchools = Partial<Record<SchoolLevel, NamedSchool[]>>;

export interface HomeFacts {
  communityId: string;
  /**
   * The feed's names the sales and the homes for sale were found under,
   * normalised. The for-sale names too (phase1063.15): the `listings` step
   * finds a community's galleries by these, and a place with nothing sold in
   * the window had none — its one home for sale was counted and never found.
   */
  fmlsNames: string[];
  sales: number;
  /** Homes for sale today under the same names. */
  active: number;
  /** Shares of the sales, 0–1, two decimals. */
  kindShare: Record<HomeKind, number>;
  built: Span | null;
  sqft: Span | null;
  lotAcres: Span | null;
  /** Dues by the month, whatever period they are billed in. */
  duesMonthly: (Span & { sales: number }) | null;
  /** Share of the sales whose listing named it, 0–1, two decimals. */
  amenityShare: Record<Amenity, number>;
  /** Bedrooms — the 10th, middle and 90th sale; null with nothing sold. */
  beds: Span | null;
  /** Share of the sales that have each, 0–1, two decimals; null with nothing sold. */
  featureShare: Record<HomeFeature, number> | null;
  price: PriceRange | null;
  /** The schools its listings name, sold and for sale; null when too few name any. */
  schools: NamedSchools | null;
}

/** Fewer listings naming a school than this say nothing dependable. */
const MIN_NAMING = 5;
/** A school fewer listings than this name, or a smaller share of them, is one agent's slip. */
const MIN_SCHOOL_LISTINGS = 2;
const MIN_SCHOOL_SHARE = 0.2;
/** A group of another spelling counts when it is centred this near. */
const NEAR_KM = 2.5;
/** A sale further than this from the community is a namesake's. */
const REACH_KM = 3;
/** Names shorter than this match too much by their first letters. */
const MIN_PREFIX = 6;
/** Under this a price is a lot, a parking space or a typo — as in `build.ts`. */
export const MIN_PRICE = 20_000;

/** FMLS's `PropertySubType` → what a buyer calls it. */
export const KIND: Record<string, HomeKind> = {
  'Single Family Residence': 'house',
  Townhouse: 'townhome',
  Condominium: 'condo',
};

function km(aLat: number, aLng: number, bLat: number, bLng: number): number {
  // Flat-earth is exact enough at 34°N over a few kilometres.
  return Math.hypot((aLat - bLat) * 111, (aLng - bLng) * 92);
}

function sorted(values: number[]): number[] {
  return [...values].sort((a, b) => a - b);
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = sorted(values);
  const mid = s.length >> 1;
  const hi = s[mid] ?? 0;
  return s.length % 2 ? hi : ((s[mid - 1] ?? hi) + hi) / 2;
}

function round(value: number, digits: number): number {
  const k = 10 ** digits;
  return Math.round(value * k) / k;
}

function span(values: number[], digits: number): Span | null {
  const mid = median(values);
  if (mid === null) return null;
  const s = sorted(values);
  const at = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? mid;
  return { lo: round(at(0.1), digits), mid: round(mid, digits), hi: round(at(0.9), digits) };
}

/** A fee by the month; null when the feed does not say how often it is paid. */
export function monthlyDues(fee: number | null, frequency: string | null): number | null {
  if (typeof fee !== 'number' || !(fee > 0)) return null;
  const f = (frequency ?? '').toLowerCase();
  if (f.startsWith('month')) return fee;
  if (f.startsWith('bi-month')) return fee / 2;
  if (f.startsWith('quarter')) return fee / 3;
  if (f.startsWith('semi')) return fee / 6;
  if (f.startsWith('annual')) return fee / 12;
  return null;
}

function features(row: FactsRow): string[] {
  return [row.CommunityFeatures, row.FMLS_SpecialCircumstances].flatMap((f) => f ?? []);
}

/** As much of a row as says whose it is. */
export type PlacedRow = Pick<
  FactsRow,
  'SubdivisionName' | 'CountyOrParish' | 'Latitude' | 'Longitude'
>;

interface Group<R extends PlacedRow = FactsRow> {
  name: string;
  rows: R[];
  lat: number | null;
  lng: number | null;
}

/** Rows filed by normalised name and county, each group with its middle point. */
function groupRows<R extends PlacedRow>(rows: readonly R[]): Map<string, Group<R>> {
  const groups = new Map<string, Group<R>>();
  for (const row of rows) {
    const name = normalizeSubdivision(row.SubdivisionName);
    if (!name) continue;
    const key = `${name}|${countyName(row.CountyOrParish)}`;
    let g = groups.get(key);
    if (!g) {
      g = { name, rows: [], lat: null, lng: null };
      groups.set(key, g);
    }
    g.rows.push(row);
  }
  for (const g of groups.values()) {
    const located = g.rows.filter(
      (r) => typeof r.Latitude === 'number' && typeof r.Longitude === 'number',
    );
    g.lat = median(located.map((r) => r.Latitude ?? 0));
    g.lng = median(located.map((r) => r.Longitude ?? 0));
  }
  return groups;
}

/** A community's rows out of `groups`, by the three rules in the header. */
function rowsOf<R extends PlacedRow>(
  community: PerchoCommunity,
  groups: Map<string, Group<R>>,
  byName: Map<string, Group<R>[]>,
  aliases: readonly string[],
  neighbours: readonly string[],
): { rows: R[]; names: string[] } {
  const own = normalizeSubdivision(community.name);
  const county = (community.county ?? '').trim();
  const { lat, lng } = community;
  const near = (g: Group<R>) =>
    lat !== null && lng !== null && g.lat !== null && g.lng !== null
      ? km(g.lat, g.lng, lat, lng) < NEAR_KM
      : false;

  const found = new Set<Group<R>>();
  for (const name of [own, ...aliases]) {
    const exact = name ? groups.get(`${name}|${county}`) : undefined;
    if (exact) found.add(exact);
    // The same name over a county line, when it is the same ground.
    for (const g of byName.get(name) ?? []) if (near(g)) found.add(g);
  }
  if (own.length >= MIN_PREFIX) {
    for (const [name, list] of byName) {
      if (!name.startsWith(`${own} `)) continue;
      if (neighbours.some((n) => name === n || name.startsWith(`${n} `))) continue;
      for (const g of list) if (near(g)) found.add(g);
    }
    if (found.size === 0) {
      const city = normalizeSubdivision(community.city ?? null);
      for (const [name, list] of byName) {
        if (name.length >= MIN_PREFIX && name !== city && own.startsWith(`${name} `)) {
          for (const g of list) if (near(g)) found.add(g);
        }
      }
    }
  }

  const rows = [...found].flatMap((g) =>
    g.rows.filter((r) =>
      typeof r.Latitude === 'number' &&
      typeof r.Longitude === 'number' &&
      lat !== null &&
      lng !== null
        ? km(r.Latitude, r.Longitude, lat, lng) < REACH_KM
        : true,
    ),
  );
  return { rows, names: [...new Set([...found].map((g) => g.name))].sort() };
}

/** What a plat or an agent adds to a name, no part of a place: "the", "U-5", "Ph1", "Rev", "#3". */
const SAME_PLACE =
  /^(the|no|nos|u|unit|ph|phase|pt|part|pb|pd|poa|rev|revis|revised|ext|extension|community|property|subdivision|subdivison|\d)\d*( |$)/;

/**
 * The larger place whose sales a community's figures are, where it has none
 * under its own name (rule 3 above): "Windward" for "Windward - New Port Bay",
 * written as the community's own name has it. Null where they are its own.
 */
export function wholeOf(name: string, fmlsNames: readonly string[]): string | null {
  const own = normalizeSubdivision(name);
  if (fmlsNames.some((n) => n === own || n.startsWith(`${own} `))) return null;
  const whole = fmlsNames
    .filter((n) => own.startsWith(`${n} `))
    .reduce<string>((longest, n) => (n.length > longest.length ? n : longest), '');
  if (!whole || SAME_PLACE.test(own.slice(whole.length + 1))) return null;
  const words = name.trim().split(/\s+/);
  const written = words
    .map((_, i) =>
      words
        .slice(0, i + 1)
        .join(' ')
        .replace(/[^\p{L}\p{N}.)]+$/u, ''),
    )
    .find((said) => normalizeSubdivision(said) === whole);
  return written ?? titleCaseName(whole);
}

function index<R extends PlacedRow>(groups: Map<string, Group<R>>): Map<string, Group<R>[]> {
  const byName = new Map<string, Group<R>[]>();
  for (const g of groups.values()) byName.set(g.name, [...(byName.get(g.name) ?? []), g]);
  return byName;
}

export interface FactsInput {
  closed: readonly FactsRow[];
  active: readonly FactsRow[];
  /** The communities to work out — not the whole table: see the script. */
  communities: readonly PerchoCommunity[];
  /** Community id → the feed's other names for it, as written by hand. */
  aliases?: ReadonlyMap<string, readonly string[]>;
  /** Community id → places of their own whose names begin with its name, as written by hand. */
  neighbours?: ReadonlyMap<string, readonly string[]>;
}

/**
 * The feed rows that are each community's, by the rules in the header — for
 * the homes brought in as listings (phase783), so a community's own deck is
 * the homes its "for sale" figures were read from. A row two communities
 * claim (a master community and its section, both asked) goes to the one
 * centred nearer to it; without a point, to the first that claimed it.
 */
export function rowsByCommunity(
  input: Pick<FactsInput, 'communities' | 'aliases' | 'neighbours'> & {
    rows: readonly FactsRow[];
  },
): Map<string, FactsRow[]> {
  const groups = groupRows(input.rows);
  const byName = index(groups);
  const owner = new Map<string, { community: PerchoCommunity; row: FactsRow; away: number }>();
  for (const community of input.communities) {
    const aliases = (input.aliases?.get(community.id) ?? []).map(normalizeSubdivision);
    const neighbours = (input.neighbours?.get(community.id) ?? []).map(normalizeSubdivision);
    for (const row of rowsOf(community, groups, byName, aliases, neighbours).rows) {
      const away =
        typeof row.Latitude === 'number' &&
        typeof row.Longitude === 'number' &&
        community.lat !== null &&
        community.lng !== null
          ? km(row.Latitude, row.Longitude, community.lat, community.lng)
          : Number.POSITIVE_INFINITY;
      const held = owner.get(row.ListingKey);
      if (!held || away < held.away) owner.set(row.ListingKey, { community, row, away });
    }
  }
  const out = new Map<string, FactsRow[]>();
  for (const { community, row } of owner.values()) {
    out.set(community.id, [...(out.get(community.id) ?? []), row]);
  }
  return out;
}

/**
 * The sales each community's own figures are read from — what `buildHomeFacts`
 * counts for it, so a section of a larger place is in the larger one's too. A
 * community whose figures are the larger place's (`wholeOf`) has none here:
 * they are not what sold in it.
 */
export function salesByCommunity<R extends PlacedRow>(
  input: Pick<FactsInput, 'communities' | 'aliases' | 'neighbours'> & { closed: readonly R[] },
): Map<string, R[]> {
  const groups = groupRows(input.closed);
  const byName = index(groups);
  const out = new Map<string, R[]>();
  for (const community of input.communities) {
    const aliases = (input.aliases?.get(community.id) ?? []).map(normalizeSubdivision);
    const neighbours = (input.neighbours?.get(community.id) ?? []).map(normalizeSubdivision);
    const { rows, names } = rowsOf(community, groups, byName, aliases, neighbours);
    if (rows.length > 0 && wholeOf(community.name, names) === null) out.set(community.id, rows);
  }
  return out;
}

const SCHOOL_FIELD: Record<
  SchoolLevel,
  'ElementarySchool' | 'MiddleOrJuniorSchool' | 'HighSchool'
> = {
  elementary: 'ElementarySchool',
  middle: 'MiddleOrJuniorSchool',
  high: 'HighSchool',
};
/** What agents type when they name no school: "Other", "Cobb - Other", "None". */
const NO_SCHOOL = /^(other|none|n ?a|unknown|unassigned|tbd|call\b.*|see remarks)$|\bother$/;

/**
 * A school's name as a key: "Davis - Cobb", "DAVIS ELEMENTARY" and "Davis"
 * are one school; "" when the field names none.
 *
 * The feed's own list disambiguates by county after a dash ("Woodland -
 * Fulton"); initials are written with and without their stops ("E. T. Booth",
 * "E.T. Booth"), so they are dropped.
 */
export function schoolKey(name: string | null | undefined): string {
  const flat = (name ?? '')
    .toLowerCase()
    .replace(/\s-\s.*$/, '')
    .replace(/\b[a-z]\.\s*/g, ' ')
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/( (elementary|middle|high|junior|school))+$/, '');
  return NO_SCHOOL.test((name ?? '').toLowerCase().trim()) ? '' : flat;
}

/**
 * The schools a community's listings name, level by level.
 *
 * Why (phase1064): a page named the NEAREST school at each level, and for a
 * third of communities that is not the school their own listings name — the
 * nearest can be a charter, a magnet, or over a district line. The school on
 * a listing is typed by its agent, so one listing is not evidence (Hedgerows:
 * 1 of 31 named another high school); a school counts when at least
 * `MIN_SCHOOL_LISTINGS` listings and `MIN_SCHOOL_SHARE` of those naming any
 * name it. A community two schools serve keeps both.
 */
export function schoolsNamed(rows: readonly FactsRow[]): NamedSchools | null {
  const out: NamedSchools = {};
  for (const level of Object.keys(SCHOOL_FIELD) as SchoolLevel[]) {
    const tally = new Map<string, { listings: number; spelled: Map<string, number> }>();
    let naming = 0;
    for (const row of rows) {
      const raw = (row[SCHOOL_FIELD[level]] ?? '').trim();
      const key = schoolKey(raw);
      if (!key) continue;
      naming += 1;
      const at = tally.get(key) ?? { listings: 0, spelled: new Map<string, number>() };
      at.listings += 1;
      const spelling = raw.replace(/\s-\s.*$/, '').trim();
      at.spelled.set(spelling, (at.spelled.get(spelling) ?? 0) + 1);
      tally.set(key, at);
    }
    if (naming < MIN_NAMING) continue;
    const named = [...tally.values()]
      .filter((t) => t.listings >= MIN_SCHOOL_LISTINGS && t.listings / naming >= MIN_SCHOOL_SHARE)
      .map((t) => ({
        name: [...t.spelled.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '',
        listings: t.listings,
      }))
      .filter((t) => t.name)
      .sort((a, b) => b.listings - a.listings || a.name.localeCompare(b.name));
    if (named.length > 0) out[level] = named;
  }
  return Object.keys(out).length > 0 ? out : null;
}

function prices(rows: readonly FactsRow[], field: 'ClosePrice' | 'ListPrice'): number[] {
  return rows
    .map((r) => r[field])
    .filter((v): v is number => typeof v === 'number' && v >= MIN_PRICE);
}

/** Sold where a sale carries a price; else today's list prices; else none. */
export function priceRange(
  sold: readonly FactsRow[],
  forSale: readonly FactsRow[],
): PriceRange | null {
  const closed = prices(sold, 'ClosePrice');
  const asked = prices(forSale, 'ListPrice');
  const [basis, values] =
    closed.length > 0 ? (['sold', closed] as const) : (['asking', asked] as const);
  const s = span(values, 0);
  return s ? { ...s, basis, count: values.length } : null;
}

/**
 * One entry per community with a sale, and one carrying no figure but the
 * price range for a community with only homes for sale.
 */
export function buildHomeFacts(input: FactsInput): HomeFacts[] {
  const closed = groupRows(input.closed);
  const closedByName = index(closed);
  const active = groupRows(input.active);
  const activeByName = index(active);

  const out: HomeFacts[] = [];
  for (const community of input.communities) {
    const aliases = (input.aliases?.get(community.id) ?? []).map(normalizeSubdivision);
    const neighbours = (input.neighbours?.get(community.id) ?? []).map(normalizeSubdivision);
    const sold = rowsOf(community, closed, closedByName, aliases, neighbours);
    const listed = rowsOf(community, active, activeByName, aliases, neighbours);
    const forSale = listed.rows;
    const fmlsNames = [...new Set([...sold.names, ...listed.names])].sort();
    const price = priceRange(sold.rows, forSale);
    const schools = schoolsNamed([...sold.rows, ...forSale]);
    if (sold.rows.length === 0) {
      if (price) {
        out.push({
          communityId: community.id,
          fmlsNames,
          sales: 0,
          active: forSale.length,
          kindShare: { house: 0, townhome: 0, condo: 0 },
          built: null,
          sqft: null,
          lotAcres: null,
          duesMonthly: null,
          amenityShare: Object.fromEntries(
            Object.keys(AMENITIES).map((name) => [name, 0]),
          ) as Record<Amenity, number>,
          beds: null,
          featureShare: null,
          price,
          schools,
        });
      }
      continue;
    }
    const rows = sold.rows;
    const share = (n: number) => round(n / rows.length, 2);

    const kindShare: Record<HomeKind, number> = { house: 0, townhome: 0, condo: 0 };
    for (const kind of Object.values(KIND)) {
      kindShare[kind] = share(rows.filter((r) => KIND[r.PropertySubType ?? ''] === kind).length);
    }
    const amenityShare = Object.fromEntries(
      Object.entries(AMENITIES).map(([name, re]) => [
        name,
        share(rows.filter((r) => features(r).some((f) => re.test(f))).length),
      ]),
    ) as Record<Amenity, number>;
    const dues = rows
      .map((r) => monthlyDues(r.AssociationFee, r.AssociationFeeFrequency))
      .filter((v): v is number => v !== null);
    const duesSpan = span(dues, 0);

    out.push({
      communityId: community.id,
      fmlsNames,
      sales: rows.length,
      active: forSale.length,
      kindShare,
      built: span(
        rows.map((r) => r.YearBuilt).filter((v): v is number => typeof v === 'number' && v > 1800),
        0,
      ),
      sqft: span(
        rows
          .map((r) => r.BuildingAreaTotal)
          .filter((v): v is number => typeof v === 'number' && v > 300),
        0,
      ),
      lotAcres: span(
        rows.map((r) => r.LotSizeAcres).filter((v): v is number => typeof v === 'number' && v > 0),
        2,
      ),
      duesMonthly: duesSpan ? { ...duesSpan, sales: dues.length } : null,
      amenityShare,
      beds: span(
        rows
          .map((r) => r.BedroomsTotal)
          .filter((v): v is number => typeof v === 'number' && v >= 1 && v <= 12),
        0,
      ),
      featureShare: Object.fromEntries(
        HOME_FEATURES.map((name) => [name, share(rows.filter(FEATURE[name]).length)]),
      ) as Record<HomeFeature, number>,
      price,
      schools,
    });
  }
  return out;
}

/** What a city's homes sold for (phase1101): the closed sales under its name in the window. */
export interface CityPrice {
  cityId: string;
  sales: number;
  /** The 10th, middle and 90th sale. */
  price: Span;
}

/**
 * Each city's sale prices, by the city on the sale's address (phase1101).
 *
 * Owner, 2026-12-21, of a city card's "median home value" (a census
 * figure — what owners said their home was worth, 2020–24) beside a
 * community card's "median sale": 「一会儿median sale 一会儿median home price
 * 太乱了」, and 「好」 to one figure on every card, worked out one way — the
 * middle of the homes sold there — and to a community with no sales of its
 * own taking its city's.
 *
 * The address's city, not the city limits: the app files a community under
 * its postal city, and a city's card stands for the communities under it.
 */
export function cityPrices(
  closed: readonly FactsRow[],
  cities: readonly { id: string; name: string; state: string }[],
): CityPrice[] {
  const key = (name: string | null | undefined, state: string | null | undefined) =>
    `${(name ?? '').trim().toLowerCase()}|${(state ?? '').trim().toUpperCase()}`;
  const byCity = new Map<string, number[]>();
  for (const row of closed) {
    const price = row.ClosePrice;
    if (typeof price !== 'number' || price < MIN_PRICE) continue;
    const k = key(row.City, row.StateOrProvince);
    const list = byCity.get(k);
    if (list) list.push(price);
    else byCity.set(k, [price]);
  }
  const out: CityPrice[] = [];
  for (const city of cities) {
    const prices = byCity.get(key(city.name, city.state)) ?? [];
    const s = span(prices, 0);
    if (s) out.push({ cityId: city.id, sales: prices.length, price: s });
  }
  return out;
}
