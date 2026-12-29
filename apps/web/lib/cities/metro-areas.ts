/**
 * The country's metro areas as rows of `metro_areas` (phase1303). PURE — the
 * Census Bureau's list in (`scripts/admin/data/metro-areas.json`, written by
 * `build-metro-areas.py`), the rows and what a seed may change out.
 *
 * Owner 2026-12-25: 「都会区要有自己的表」 and, of areas added one at a time by
 * hand, 「要cover全国范围」. The list is the 100 largest metropolitan statistical
 * areas and the largest of each state none of them reaches.
 */
import { citySlug } from './add-city';

/** One area of the list, as the Census Bureau has it. */
export interface MetroAreaEntry {
  /** Its CBSA code. */
  cbsa: string;
  /** "Atlanta-Sandy Springs-Roswell, GA". */
  census_name: string;
  states: string[];
  /** Five-digit county FIPS codes. */
  counties: string[];
  population: number;
  /** Its place among every metro area by population, 1 the largest. */
  rank: number;
  /** Its first principal city, as people say it, and that city's state and point. */
  core_city: string;
  core_state: string;
  lat: number;
  lng: number;
  /** In the list as one of the largest, or as the largest of a state they miss. */
  why: 'largest' | 'state';
}

/**
 * The areas nobody calls "Greater <first city>", by CBSA code. A first pass,
 * for a card that is not built yet: a name a person sets on the row stays
 * (`seedChanges` never writes one over).
 */
const NAMES: Readonly<Record<string, string>> = {
  // Chicago-Naperville-Elgin, IL-IN
  '16980': 'Chicagoland',
  // Dallas-Fort Worth-Arlington, TX
  '19100': 'Dallas–Fort Worth',
  // Washington-Arlington-Alexandria, DC-VA-MD-WV
  '47900': 'Washington, D.C. Area',
  // Miami-Fort Lauderdale-West Palm Beach, FL
  '33100': 'South Florida',
  // Riverside-San Bernardino-Ontario, CA
  '40140': 'Inland Empire',
  // San Francisco-Oakland-Fremont, CA
  '41860': 'San Francisco Bay Area',
  // Detroit-Warren-Dearborn, MI
  '19820': 'Metro Detroit',
  // Minneapolis-St. Paul-Bloomington, MN-WI
  '33460': 'Twin Cities',
  // Tampa-St. Petersburg-Clearwater, FL
  '45300': 'Tampa Bay',
  // Virginia Beach-Chesapeake-Norfolk, VA-NC
  '47260': 'Hampton Roads',
  // North Port-Bradenton-Sarasota, FL
  '35840': 'Sarasota–Bradenton',
  // McAllen-Edinburg-Mission, TX
  '32580': 'Rio Grande Valley',
  // Allentown-Bethlehem-Easton, PA-NJ
  '10900': 'Lehigh Valley',
  // Cape Coral-Fort Myers, FL
  '15980': 'Greater Fort Myers',
  // Oxnard-Thousand Oaks-Ventura, CA
  '37100': 'Ventura County',
  // Deltona-Daytona Beach-Ormond Beach, FL
  '19660': 'Greater Daytona Beach',
  // Kiryas Joel-Poughkeepsie-Newburgh, NY
  '28880': 'Hudson Valley',
  // Palm Bay-Melbourne-Titusville, FL
  '37340': 'Space Coast',
  // Portland-South Portland, ME — Oregon's is the larger "Greater Portland".
  '38860': 'Greater Portland, Maine',
};

/** What a buyer reads: "Greater Atlanta". */
export const metroAreaName = (e: Pick<MetroAreaEntry, 'cbsa' | 'core_city'>): string =>
  NAMES[e.cbsa] ?? `Greater ${e.core_city}`;

/** Its slug, a city's way: the name and the core city's state ("greater-atlanta-ga"). */
export const metroAreaSlug = (e: Pick<MetroAreaEntry, 'cbsa' | 'core_city' | 'core_state'>) =>
  citySlug(metroAreaName(e), e.core_state);

/** What the Census Bureau says of an area: the list's to write, vintage after vintage. */
export interface CensusFields {
  cbsa_code: string;
  census_name: string;
  states: string[];
  counties: string[];
  core_city: string;
  population: number;
  population_rank: number;
}

const censusOf = (e: MetroAreaEntry): CensusFields => ({
  cbsa_code: e.cbsa,
  census_name: e.census_name,
  states: e.states,
  counties: e.counties,
  core_city: e.core_city,
  population: e.population,
  population_rank: e.rank,
});

/** A new area's row: on no card and no page until its film is put on show (phase1461). */
export const metroAreaRow = (e: MetroAreaEntry) => ({
  slug: metroAreaSlug(e),
  name: metroAreaName(e),
  state: e.core_state,
  lat: e.lat,
  lng: e.lng,
  status: 'inactive' as const,
  ...censusOf(e),
});

/** A row of `metro_areas` as the seed reads it: one made by hand has no Census fields yet. */
export type SeededArea = {
  id: string;
  slug: string;
  lat: number | null;
  lng: number | null;
} & { [K in keyof CensusFields]?: CensusFields[K] | null };

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * What a seed does to the table: the areas it has no row for, and for a row
 * it has — found by its CBSA code, else by its slug (an area made by hand
 * before the list) — the Census Bureau's fields where they differ, and the
 * point where there is none. Never a name, a slug, a status, a script or
 * anything a later step or a person wrote.
 */
export function seedChanges(
  entries: readonly MetroAreaEntry[],
  rows: readonly SeededArea[],
): {
  insert: Array<ReturnType<typeof metroAreaRow>>;
  update: Array<{
    id: string;
    slug: string;
    set: Partial<CensusFields & { lat: number; lng: number }>;
  }>;
} {
  const byCode = new Map(rows.flatMap((r) => (r.cbsa_code ? [[r.cbsa_code, r] as const] : [])));
  const bySlug = new Map(rows.filter((r) => !r.cbsa_code).map((r) => [r.slug, r] as const));
  const insert: Array<ReturnType<typeof metroAreaRow>> = [];
  const update: ReturnType<typeof seedChanges>['update'] = [];
  for (const e of entries) {
    const row = byCode.get(e.cbsa) ?? bySlug.get(metroAreaSlug(e));
    if (!row) {
      insert.push(metroAreaRow(e));
      continue;
    }
    const census = censusOf(e);
    const set: Partial<CensusFields & { lat: number; lng: number }> = Object.fromEntries(
      Object.entries(census).filter(([k, v]) => !same(row[k as keyof CensusFields], v)),
    );
    if (row.lat === null || row.lng === null) Object.assign(set, { lat: e.lat, lng: e.lng });
    if (Object.keys(set).length > 0) update.push({ id: row.id, slug: row.slug, set });
  }
  return { insert, update };
}
