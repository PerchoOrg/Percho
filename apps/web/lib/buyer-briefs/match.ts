/**
 * Which communities answer a buyer's brief (phase1063) — the rules, pure. The
 * read is `scripts/admin/buyer-brief.ts`.
 *
 * Why: what an agent's client asks for is said of a HOME — a named high
 * school, four bedrooms, new or redone, a price — and the Search finder finds
 * communities by what is true of the place as a whole. So the brief is asked
 * of the FMLS feed home by home and the answer is counted by community: how
 * many homes for sale there fit today, and how many that fit were sold there
 * in the last year, which says whether today's count is the place or luck.
 *
 * A community is a normalised subdivision name within a county, as everywhere
 * else the feed is counted (`fmls-stats/build.ts`). Counts and spans only:
 * no row leaves this file.
 */
import type { BuyerBrief } from '@/lib/zod/buyer-brief';
import { cityName, countyName, isNewConstruction, normalizeSubdivision } from '../fmls-stats/build';

/** The fields asked of the feed — nothing that names a person or an address. */
export const BRIEF_SELECT = [
  'ListingKey',
  'SubdivisionName',
  'CountyOrParish',
  'City',
  'Latitude',
  'Longitude',
  'YearBuilt',
  'BedroomsTotal',
  'ListPrice',
  'ClosePrice',
  'PropertyCondition',
  'HighSchool',
  'MiddleOrJuniorSchool',
  'Levels',
  'AssociationYN',
] as const;

export interface BriefRow {
  ListingKey: string;
  SubdivisionName: string | null;
  CountyOrParish: string | null;
  City: string | null;
  Latitude: number | null;
  Longitude: number | null;
  YearBuilt: number | null;
  BedroomsTotal: number | null;
  ListPrice: number | null;
  /** Closed rows only. */
  ClosePrice?: number | null;
  PropertyCondition: string[] | string | null;
  HighSchool: string | null;
  MiddleOrJuniorSchool: string | null;
  Levels?: string[] | string | null;
  AssociationYN?: boolean | null;
}

/** How far a drive of `minutes` can reach, for the box the feed is read in: a generous 72 km/h. */
const KM_A_MINUTE = 1.2;

type Status = 'Active' | 'Closed';

const quoted = (s: string) => s.toLowerCase().replace(/'/g, "''");

function anyOf(field: string, names: readonly string[]): string[] {
  if (names.length === 0) return [];
  return [`(${names.map((n) => `contains(tolower(${field}),'${quoted(n)}')`).join(' or ')})`];
}

/**
 * The feed's filter for a brief: what narrows the read. `fitsBrief` decides —
 * every condition here is checked again there.
 */
export function briefFilter(brief: BuyerBrief, status: Status, closedSince?: string): string {
  const price = status === 'Active' ? 'ListPrice' : 'ClosePrice';
  return [
    "PropertyType eq 'Residential'",
    `StandardStatus eq '${status}'`,
    ...(status === 'Closed' && closedSince ? [`CloseDate ge ${closedSince}`] : []),
    `${price} ge ${brief.price.min}`,
    `${price} le ${brief.price.max}`,
    `BedroomsTotal ge ${brief.bedsMin}`,
    ...anyOf('HighSchool', brief.high),
    ...anyOf('MiddleOrJuniorSchool', brief.middle),
    ...anyOf('City', brief.cities),
    // New by the listing's word has no year yet as often as not: the year narrows only resales.
    ...(brief.builtRequired && brief.builtSince !== undefined && status === 'Closed'
      ? [`YearBuilt ge ${brief.builtSince}`]
      : []),
    ...(brief.anchor ? [anchorBox(brief.anchor)] : []),
  ].join(' and ');
}

/** The box around an anchor that a drive of its minutes could reach. */
function anchorBox(anchor: NonNullable<BuyerBrief['anchor']>): string {
  const km = anchor.minutes * KM_A_MINUTE;
  const lat = km / 111;
  const lng = km / 92;
  const n = (v: number) => v.toFixed(4);
  return [
    `Latitude ge ${n(anchor.lat - lat)}`,
    `Latitude le ${n(anchor.lat + lat)}`,
    `Longitude ge ${n(anchor.lng - lng)}`,
    `Longitude le ${n(anchor.lng + lng)}`,
  ].join(' and ');
}

const named = (value: string | null, names: readonly string[]) =>
  names.length === 0 || names.some((n) => (value ?? '').toLowerCase().includes(n.toLowerCase()));

const priceOf = (row: BriefRow, status: Status) =>
  status === 'Active' ? row.ListPrice : (row.ClosePrice ?? null);

export function fitsBrief(row: BriefRow, brief: BuyerBrief, status: Status): boolean {
  const price = priceOf(row, status);
  const city = cityName(row.City).toLowerCase();
  return (
    price !== null &&
    price >= brief.price.min &&
    price <= brief.price.max &&
    (row.BedroomsTotal ?? 0) >= brief.bedsMin &&
    named(row.HighSchool, brief.high) &&
    named(row.MiddleOrJuniorSchool, brief.middle) &&
    (brief.cities.length === 0 || brief.cities.some((c) => c.toLowerCase() === city)) &&
    !brief.notCities.some((c) => c.toLowerCase() === city) &&
    (!brief.builtRequired || isNew(row, brief))
  );
}

/** One level, by the listing's own word — "One and One Half" is not. */
export function isOneLevel(row: BriefRow): boolean {
  const list = Array.isArray(row.Levels) ? row.Levels : [row.Levels];
  return list.some((l) => typeof l === 'string' && /^one$/i.test(l.trim()));
}

/** No association, by the listing's own word. */
export const hasNoHoa = (row: BriefRow) => row.AssociationYN === false;

/** New: the feed says so, or it was built since the year the brief names. */
export function isNew(row: BriefRow, brief: BuyerBrief): boolean {
  return (
    isNewConstruction(row.PropertyCondition) ||
    (brief.builtSince !== undefined && (row.YearBuilt ?? 0) >= brief.builtSince)
  );
}

/** Redone: the listing agent's own mark, and the only one the feed has. */
export function isRedone(row: BriefRow): boolean {
  const list = Array.isArray(row.PropertyCondition)
    ? row.PropertyCondition
    : [row.PropertyCondition];
  return list.includes('Updated/Remodeled');
}

/** The fields of the second read: every listing of the communities found, whatever its price. */
export const SCHOOL_SELECT = [
  'ListingKey',
  'SubdivisionName',
  'CountyOrParish',
  'HighSchool',
  'MiddleOrJuniorSchool',
] as const;

export type SchoolRow = Pick<
  BriefRow,
  'ListingKey' | 'SubdivisionName' | 'CountyOrParish' | 'HighSchool' | 'MiddleOrJuniorSchool'
>;

/** The feed's filter for every Residential listing of these subdivisions, as the feed spells them. */
export function namesFilter(
  names: readonly string[],
  status: Status,
  closedSince?: string,
): string {
  return [
    "PropertyType eq 'Residential'",
    `StandardStatus eq '${status}'`,
    ...(status === 'Closed' && closedSince ? [`CloseDate ge ${closedSince}`] : []),
    ...anyOf('SubdivisionName', names),
  ].join(' and ');
}

/**
 * Of a community's listings that name a school, how many name the brief's —
 * by community (`key|county`, as `tallyBrief` files them).
 *
 * Why: the school on a listing is typed by its agent, and one slip puts a
 * community on a buyer's page that is zoned elsewhere (Hedgerows: one listing
 * said North Gwinnett, thirty said Seckinger). Nothing Percho holds says which
 * school an address is assigned — a profile's schools are the NEAREST
 * (`communities/profile-build.ts`) — so the agents' own count over every
 * listing there is the evidence, and a district's lookup the proof.
 */
export function schoolShare(
  rows: readonly SchoolRow[],
  brief: Pick<BuyerBrief, 'high' | 'middle'>,
): Map<string, { named: number; of: number }> {
  const out = new Map<string, { named: number; of: number }>();
  const asked = (value: string | null, names: readonly string[]) =>
    names.length === 0 ? null : (value ?? '').trim() === '' ? undefined : named(value, names);
  for (const row of rows) {
    const key = normalizeSubdivision(row.SubdivisionName);
    if (!key) continue;
    const answers = [
      asked(row.HighSchool, brief.high),
      asked(row.MiddleOrJuniorSchool, brief.middle),
    ];
    // A listing that names no school the brief asks about says nothing either way.
    if (answers.every((a) => a === null) || answers.some((a) => a === undefined)) continue;
    const id = `${key}|${countyName(row.CountyOrParish)}`;
    const tally = out.get(id) ?? { named: 0, of: 0 };
    tally.of += 1;
    if (answers.every((a) => a !== false)) tally.named += 1;
    out.set(id, tally);
  }
  return out;
}

export interface BriefCommunity {
  /** The normalised subdivision name; `''` gathers the homes that name none. */
  key: string;
  /** The feed's commonest spelling. */
  name: string;
  county: string;
  city: string;
  lat: number | null;
  lng: number | null;
  /** Homes for sale that fit; of them, the new and the redone. */
  active: number;
  activeNew: number;
  activeRedone: number;
  /** What the fitting homes for sale ask. */
  asking: { from: number; to: number } | null;
  /** Of the fitting homes for sale: on one level, and with no association. */
  activeOneLevel: number;
  activeNoHoa: number;
  /** Fitting homes sold in the window; of them, the new, the one-level and those with no association. */
  sold: number;
  soldNew: number;
  soldOneLevel: number;
  soldNoHoa: number;
  /** Year built across every fitting home, for sale or sold. */
  built: { from: number; to: number } | null;
}

interface Group {
  names: Map<string, number>;
  cities: Map<string, number>;
  county: string;
  lats: number[];
  lngs: number[];
  years: number[];
  asking: number[];
  active: number;
  activeNew: number;
  activeRedone: number;
  sold: number;
  soldNew: number;
  activeOneLevel: number;
  activeNoHoa: number;
  soldOneLevel: number;
  soldNoHoa: number;
}

function commonest(counts: Map<string, number>): string {
  let best = '';
  let n = 0;
  for (const [k, v] of counts) {
    if (v > n) {
      best = k;
      n = v;
    }
  }
  return best;
}

function middle(values: number[]): number | null {
  if (values.length === 0) return null;
  return [...values].sort((a, b) => a - b)[values.length >> 1] ?? null;
}

function span(values: number[]): { from: number; to: number } | null {
  return values.length === 0 ? null : { from: Math.min(...values), to: Math.max(...values) };
}

/**
 * The communities with a fitting home, for sale or sold: most for sale first,
 * then most sold. The homes that name no subdivision come last, as one line.
 */
export function tallyBrief(input: {
  brief: BuyerBrief;
  active: readonly BriefRow[];
  closed: readonly BriefRow[];
}): BriefCommunity[] {
  const groups = new Map<string, Group>();
  const add = (row: BriefRow, status: Status) => {
    if (!fitsBrief(row, input.brief, status)) return;
    const key = normalizeSubdivision(row.SubdivisionName);
    const county = countyName(row.CountyOrParish);
    const id = key ? `${key}|${county}` : '';
    const g: Group = groups.get(id) ?? {
      names: new Map(),
      cities: new Map(),
      county: key ? county : '',
      lats: [],
      lngs: [],
      years: [],
      asking: [],
      active: 0,
      activeNew: 0,
      activeRedone: 0,
      sold: 0,
      soldNew: 0,
      activeOneLevel: 0,
      activeNoHoa: 0,
      soldOneLevel: 0,
      soldNoHoa: 0,
    };
    groups.set(id, g);
    const raw = (row.SubdivisionName ?? '').trim();
    if (key && raw) g.names.set(raw, (g.names.get(raw) ?? 0) + 1);
    const city = cityName(row.City);
    g.cities.set(city, (g.cities.get(city) ?? 0) + 1);
    if (typeof row.Latitude === 'number' && typeof row.Longitude === 'number') {
      g.lats.push(row.Latitude);
      g.lngs.push(row.Longitude);
    }
    if (row.YearBuilt) g.years.push(row.YearBuilt);
    const fresh = isNew(row, input.brief);
    if (status === 'Active') {
      g.active += 1;
      if (fresh) g.activeNew += 1;
      else if (isRedone(row)) g.activeRedone += 1;
      if (row.ListPrice !== null) g.asking.push(row.ListPrice);
      if (isOneLevel(row)) g.activeOneLevel += 1;
      if (hasNoHoa(row)) g.activeNoHoa += 1;
    } else {
      g.sold += 1;
      if (fresh) g.soldNew += 1;
      if (isOneLevel(row)) g.soldOneLevel += 1;
      if (hasNoHoa(row)) g.soldNoHoa += 1;
    }
  };
  for (const row of input.active) add(row, 'Active');
  for (const row of input.closed) add(row, 'Closed');

  return [...groups]
    .map(([id, g]) => ({
      key: id.split('|')[0] ?? '',
      name: commonest(g.names),
      county: g.county,
      city: id ? commonest(g.cities) : '',
      lat: id ? middle(g.lats) : null,
      lng: id ? middle(g.lngs) : null,
      active: g.active,
      activeNew: g.activeNew,
      activeRedone: g.activeRedone,
      asking: span(g.asking),
      activeOneLevel: g.activeOneLevel,
      activeNoHoa: g.activeNoHoa,
      sold: g.sold,
      soldNew: g.soldNew,
      soldOneLevel: g.soldOneLevel,
      soldNoHoa: g.soldNoHoa,
      built: span(g.years),
    }))
    .sort(
      (a, b) =>
        Number(a.key === '') - Number(b.key === '') || b.active - a.active || b.sold - a.sold,
    );
}
