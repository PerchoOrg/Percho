/**
 * What a Bridge Property row means for the Percho listing made from it:
 * the columns it fills, and whether the listing may stay on display.
 *
 * Pure — no Supabase, no network. Its two callers are
 * `scripts/admin/import-bridge-listings.ts` (a listing's first write) and
 * `scripts/admin/refresh-fmls-listings.ts` (the scheduled re-read).
 *
 * Display rule (FMLS Data Services, 2026-12-01): only Active, Active Under
 * Contract, Pending, Hold and Sold listings may be shown, and none whose
 * Internet display flags say no. Percho shows a narrower set — homes a buyer
 * can still act on: Hold and Closed are withdrawn with the rest (owner,
 * 2026-12-02: no "sold" presentation exists).
 */

// Relative, not `@/`: the admin scripts import this file outside Next's alias.
import { type HomeDetails, homeDetailsFromReso } from '../listings/home-details';

/** The Property fields a Percho listing is written from. `ResoProperty` predates them. */
export interface BridgeListingRow {
  ListingKey: string;
  ListingId: string;
  StandardStatus: string | null;
  InternetEntireListingDisplayYN: boolean | null;
  InternetAddressDisplayYN: boolean | null;
  UnparsedAddress: string | null;
  City: string | null;
  CountyOrParish: string | null;
  StateOrProvince: string | null;
  PostalCode: string | null;
  Latitude: number | null;
  Longitude: number | null;
  ListPrice: number | null;
  BedroomsTotal: number | null;
  BathroomsTotalInteger: number | null;
  BathroomsFull: number | null;
  LivingArea: number | null;
  BuildingAreaTotal: number | null;
  AboveGradeFinishedArea?: number | null;
  BelowGradeFinishedArea?: number | null;
  YearBuilt: number | null;
  LotSizeAcres: number | null;
  PublicRemarks: string | null;
  ListAgentFullName: string | null;
  ListOfficeName: string | null;
  Media: Array<{
    MediaURL?: string | null;
    MediaCategory: string | null;
    Order: number | null;
  }> | null;
}

/** `StandardStatus` values a refreshed listing stays on display with. */
export const FMLS_KEPT_STATUSES: readonly string[] = ['Active', 'Active Under Contract', 'Pending'];

/**
 * A listing's own `status` once the feed has been read. A home first held
 * under contract is 'pending' until it is for sale; one already for sale here
 * stays 'active' while it is under contract (the migration
 * `listings_under_contract` says why).
 */
export function heldStatus(
  was: string | null,
  standardStatus: string | null,
): 'active' | 'pending' {
  return standardStatus === 'Active' || was === 'active' ? 'active' : 'pending';
}

/** Zero is how the feed says "unknown" for areas; the card must not print "0 sqft". */
const positive = (n: number | null | undefined) => (n && n > 0 ? n : null);

/**
 * The `listings` columns that follow the feed on every read. Address and
 * position are the importer's alone — a listing does not move.
 *
 * `statusNote` opens the description — the importer's line for a sandbox
 * row that is not for sale. A kept status is marked on the card instead
 * (`fmlsStatusLabel`, read from `home_details.status`).
 */
export function feedFieldsFromBridge(
  row: BridgeListingRow,
  statusNote: string | null,
): {
  price: number | null;
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  year_built: number | null;
  lot_size: string | null;
  description: string[];
  external_agent_name: string;
  external_office: string | null;
  mls_number: string;
  home_details: HomeDetails;
} {
  const remarks = row.PublicRemarks?.trim();
  return {
    price: positive(row.ListPrice),
    beds: row.BedroomsTotal,
    baths: row.BathroomsTotalInteger ?? row.BathroomsFull,
    // The total is the two finished areas together on most homes that give all
    // three, so they stand in where the listing left it empty.
    sqft:
      positive(row.LivingArea) ??
      positive(row.BuildingAreaTotal) ??
      positive((row.AboveGradeFinishedArea ?? 0) + (row.BelowGradeFinishedArea ?? 0)),
    year_built: row.YearBuilt,
    lot_size: row.LotSizeAcres ? `${row.LotSizeAcres} acres` : null,
    description: [...(statusNote ? [statusNote] : []), ...(remarks ? [remarks] : [])],
    external_agent_name: row.ListAgentFullName ?? row.ListOfficeName ?? 'FMLS',
    external_office: row.ListOfficeName,
    // The number IDX rule 13.7.b says to show with the listing — not ListingKey.
    mls_number: row.ListingId,
    // What the home page shows beyond the eight columns above (phase543).
    home_details: homeDetailsFromReso(row as unknown as Record<string, unknown>),
  };
}

export type RefreshDecision =
  | { action: 'update'; fields: ReturnType<typeof feedFieldsFromBridge> }
  | { action: 'withdraw'; reason: string };

/**
 * One live FMLS listing against the feed's current row for it (`null`: the
 * feed no longer has it). Anything not positively allowed is withdrawn.
 */
export function decideRefresh(row: BridgeListingRow | null): RefreshDecision {
  if (!row) return { action: 'withdraw', reason: 'no longer in the FMLS feed' };
  if (row.InternetEntireListingDisplayYN !== true) {
    return { action: 'withdraw', reason: 'InternetEntireListingDisplayYN is not true' };
  }
  if (row.InternetAddressDisplayYN !== true) {
    return { action: 'withdraw', reason: 'InternetAddressDisplayYN is not true' };
  }
  const status = row.StandardStatus;
  if (!status || !FMLS_KEPT_STATUSES.includes(status)) {
    return { action: 'withdraw', reason: `status ${status ?? 'unknown'}` };
  }
  return {
    action: 'update',
    fields: feedFieldsFromBridge(row, null),
  };
}
