/**
 * The house itself, from the FMLS feed (phase981). Owner, 2026-12-12, on the
 * address lookup: 「搜索结果也要显示房子 我们有这个资源」 — `listings` holds
 * only the homes in filmed communities, but the feed answers for any Active
 * FMLS home, so the house a client asked about is read from it live, by its
 * street number and name.
 *
 * Shown as the IDX rules ask (the listing brokerage, the FMLS number; the
 * app adds the disclosure under it): the feed's price, rooms, size and
 * photographs as they are, nothing said about them and no model run on them
 * (FMLS licence §3.7). A listing that withholds its address or itself from
 * the internet is not shown, nor a rental (its price is a month's rent).
 */
import { BridgeClient, hasBridgeCredentials, odataEscape } from '@/lib/mls/bridge-client';
import { STREET_KINDS, sameHouse } from './rules';

/** Statuses a buyer may still act on. */
const SHOWN = ['Active', 'Active Under Contract'];
const PHOTOS = 8;
const HOLD_MS = 60 * 60 * 1000;

const SELECT = [
  'ListingKey',
  'ListingId',
  'PropertyType',
  'StandardStatus',
  'StreetNumber',
  'StreetName',
  'StreetSuffix',
  'City',
  'StateOrProvince',
  'PostalCode',
  'ListPrice',
  'BedroomsTotal',
  'BathroomsTotalInteger',
  'BuildingAreaTotal',
  'ListOfficeName',
  'InternetEntireListingDisplayYN',
  'InternetAddressDisplayYN',
  'Media',
] as const;

export type FeedRow = {
  ListingKey: string;
  ListingId: string | null;
  /** "Residential", "Residential Lease", "Land", … */
  PropertyType: string | null;
  StandardStatus: string | null;
  StreetNumber: string | null;
  StreetName: string | null;
  StreetSuffix: string | null;
  City: string | null;
  StateOrProvince: string | null;
  PostalCode: string | null;
  ListPrice: number | null;
  BedroomsTotal: number | null;
  BathroomsTotalInteger: number | null;
  BuildingAreaTotal: number | null;
  ListOfficeName: string | null;
  InternetEntireListingDisplayYN: boolean | null;
  InternetAddressDisplayYN: boolean | null;
  Media: Array<{ MediaURL: string; MediaCategory: string | null; Order: number | null }> | null;
};

/** The house for sale, as the lookup shows it. */
export type FeedHome = {
  /** The feed's key — the site's `/v/fmls/<key>` when the home is also in `listings`. */
  key: string;
  /** The FMLS number. */
  mls: string | null;
  /** "Active" or "Active Under Contract". */
  status: string;
  address: string;
  /** "Alpharetta, GA 30022" */
  place: string;
  price: number | null;
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  office: string | null;
  /** The first photographs, in the listing's order. */
  photos: string[];
};

/** "Lake Medlock Dr" / "N Lake Medlock Drive" → "Lake Medlock": the feed keeps the kind apart. */
export function streetNameOf(route: string): string {
  const words = route.trim().split(/\s+/);
  const dirs = new Set([
    'n',
    's',
    'e',
    'w',
    'ne',
    'nw',
    'se',
    'sw',
    'north',
    'south',
    'east',
    'west',
  ]);
  if (words.length > 2 && dirs.has((words[0] ?? '').toLowerCase())) words.shift();
  const last = (words.at(-1) ?? '').toLowerCase().replace(/\.$/, '');
  if (words.length > 1 && STREET_KINDS.has(last)) words.pop();
  return words.join(' ');
}

/** The row that is this house and may be shown; null for none. */
export function feedHomeOf(rows: readonly FeedRow[], line: string): FeedHome | null {
  const row = rows.find(
    (r) =>
      SHOWN.includes(r.StandardStatus ?? '') &&
      // A rental's price is a month's rent; this is about buying.
      !/lease/i.test(r.PropertyType ?? '') &&
      r.InternetEntireListingDisplayYN !== false &&
      r.InternetAddressDisplayYN !== false &&
      sameHouse([r.StreetNumber, r.StreetName, r.StreetSuffix].filter(Boolean).join(' '), line),
  );
  if (!row) return null;
  const address = [row.StreetNumber, row.StreetName, row.StreetSuffix].filter(Boolean).join(' ');
  const place = [row.City, [row.StateOrProvince, row.PostalCode].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(', ');
  return {
    key: row.ListingKey,
    mls: row.ListingId,
    status: row.StandardStatus ?? 'Active',
    address,
    place,
    price: row.ListPrice,
    beds: row.BedroomsTotal,
    baths: row.BathroomsTotalInteger,
    sqft: row.BuildingAreaTotal,
    office: row.ListOfficeName,
    photos: (row.Media ?? [])
      .filter((m) => m.MediaCategory === 'Photo' && m.MediaURL.startsWith('https://'))
      .sort((a, b) => (a.Order ?? 0) - (b.Order ?? 0))
      .slice(0, PHOTOS)
      .map((m) => m.MediaURL),
  };
}

const held = new Map<string, { at: number; home: FeedHome | null }>();

/**
 * The Active FMLS listing at this street line, if there is one. Asked by the
 * street number with either the street name or the ZIP, so a name the feed
 * spells differently still finds the house; the line decides among them.
 */
export async function fetchFeedHome(house: {
  line: string;
  route: string;
  number: string;
  zip: string | null;
}): Promise<FeedHome | null> {
  if (!hasBridgeCredentials()) return null;
  const key = house.line.toLowerCase();
  const hit = held.get(key);
  if (hit && Date.now() - hit.at < HOLD_MS) return hit.home;

  const either = [`StreetName eq '${odataEscape(streetNameOf(house.route))}'`];
  if (house.zip) either.push(`PostalCode eq '${odataEscape(house.zip)}'`);
  const filter = {
    raw: `StreetNumber eq '${odataEscape(house.number)}' and (${either.join(' or ')}) and (${SHOWN.map((s) => `StandardStatus eq '${s}'`).join(' or ')})`,
  };
  const rows = await new BridgeClient().findProperties<FeedRow>(filter, SELECT, 10);
  const home = feedHomeOf(rows, house.line);
  if (held.size >= 2_000) held.clear();
  held.set(key, { at: Date.now(), home });
  return home;
}
