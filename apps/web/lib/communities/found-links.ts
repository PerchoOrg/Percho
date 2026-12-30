/**
 * The pages a place links out to that `local-links.ts` has no row for, as the
 * pipeline found them (phase1499; table `place_links`). The tables are read
 * first and what is here stands where they have nothing, by one rule for a
 * city's page and a community's.
 *
 * This file reads: the public pages do. `find-links.ts` looks them up, on the
 * Mac.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { COUNTY_LINKS, REDFIN_CITIES, placeKey } from './local-links';

// biome-ignore lint/suspicious/noExplicitAny: read by the web's typed client and the scripts' untyped one
type Db = SupabaseClient<any>;

/** A city's own pages. Null: looked for, and there is none. */
export interface FoundCity {
  redfin: string | null;
  site: string | null;
  /** Where the city runs its own schools; null where its county's district serves it. */
  district: string | null;
}

export interface FoundCounty {
  site: string | null;
  assessor: string | null;
  district: string | null;
}

export interface FoundLinks {
  city?: FoundCity;
  county?: FoundCounty;
}

/** A city, or the city a community is in. Georgia's when it names no state. */
export interface LinkPlace {
  name: string | null;
  county: string | null;
  state?: string | null;
}

/** The keys of the rows a place needs and the tables lack; null where they have one. PURE. */
export function lackedRows(p: LinkPlace): { city: string | null; county: string | null } {
  const city = placeKey(p.name, p.state);
  const county = placeKey(p.county, p.state);
  return {
    city: city && !(city in REDFIN_CITIES) ? city : null,
    county: county && !(county in COUNTY_LINKS) ? county : null,
  };
}

/** A county's pages: the tables' row, else what was found. PURE. */
export function countyPages(
  key: string,
  found: FoundCounty | undefined,
): { site?: string; assessor?: string; district?: string; zones?: string } | undefined {
  return (
    COUNTY_LINKS[key] ??
    (found && {
      site: found.site ?? undefined,
      assessor: found.assessor ?? undefined,
      district: found.district ?? undefined,
    })
  );
}

interface Row {
  kind: string;
  place: string;
  links: unknown;
}

/** What was found for a place, of what the tables lack. Asks the database only when they lack something. */
export async function readFoundLinks(sb: Db, place: LinkPlace): Promise<FoundLinks> {
  const lacked = lackedRows(place);
  const keys = [lacked.city, lacked.county].filter((k): k is string => k !== null);
  if (keys.length === 0) return {};
  const { data, error } = await sb
    .from('place_links')
    .select('kind, place, links')
    .in('place', keys)
    .returns<Row[]>();
  if (error) throw new Error(`place_links read failed: ${error.message}`);
  // By kind too: Jackson is a city and a county.
  const of = (kind: string, key: string | null) =>
    data?.find((r) => r.kind === kind && r.place === key)?.links;
  return {
    city: of('city', lacked.city) as FoundCity | undefined,
    county: of('county', lacked.county) as FoundCounty | undefined,
  };
}

/** Everything found, by key: what a build of many communities reads. */
export interface AllFoundLinks {
  cities: ReadonlyMap<string, FoundCity>;
  counties: ReadonlyMap<string, FoundCounty>;
}

export async function readAllFoundLinks(sb: Db): Promise<AllFoundLinks> {
  const cities = new Map<string, FoundCity>();
  const counties = new Map<string, FoundCounty>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from('place_links')
      .select('kind, place, links')
      .order('kind')
      .order('place')
      .range(from, from + 999)
      .returns<Row[]>();
    if (error) throw new Error(`place_links read failed: ${error.message}`);
    for (const r of data ?? [])
      if (r.kind === 'city') cities.set(r.place, r.links as FoundCity);
      else counties.set(r.place, r.links as FoundCounty);
    if ((data?.length ?? 0) < 1000) return { cities, counties };
  }
}
