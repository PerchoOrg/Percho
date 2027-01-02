/**
 * A city's census figures, read from the Census Bureau's own services — no
 * model writes them (phase843).
 *
 *   TIGERweb             the place's id and its 2010 and 2020 census counts
 *   Census Reporter API  the latest ACS 5-year tables, for the place and state
 *
 * Both are free and need no key (the Bureau's data API has required one since
 * 2026). The eight hand-researched profiles took these same figures from pages
 * that republish them; Georgia's median household income here, $77,353, is the
 * one printed in them.
 */

const TIGER = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb';
const REPORTER = 'https://api.censusreporter.org/1.0/data/show';
/**
 * The newest five-year release (each December, bump it). "latest" can answer
 * from a one-year release, which has no ZIP codes.
 */
export const FIVE_YEAR = 'acs2024_5yr';
const TABLES = ['B01003', 'B19013', 'B25077', 'B25064', 'B25003', 'B15003', 'B08303', 'B08013'];
const TIMEOUT_MS = 20_000;

export interface CensusPlace {
  population: number;
  medianIncome: number;
  medianHomeValue: number;
  /** Null where the bureau prints none: too few homes are rented (Senoia). */
  medianRent: number | null;
  /** Share of occupied homes lived in by their owner, 0–100. */
  ownerPct: number;
  /** Adults 25+ with a bachelor's degree or higher, 0–100. */
  bachelorsPct: number;
  /** Mean minutes to work, for those who travel to it. */
  commuteMin: number;
}

export interface CityCensus {
  geoid: string;
  /** Set where these are a ZIP code's figures and not the city's own. */
  zip?: string;
  /** "ACS 2020–2024" */
  acs: string;
  acsYear: string;
  pop2010: number | null;
  pop2020: number | null;
  city: CensusPlace;
  state: CensusPlace;
  stateName: string;
}

/** How long to stand off when told we ask too much, unless the answer says how long. */
const TOO_MANY_MS = 20_000;

/**
 * TIGERweb answers in a second or not at all: three tries. Census Reporter
 * turns a list of cities away after a dozen: it is waited for (phase1682).
 */
export async function getJson(url: string): Promise<unknown> {
  let last: unknown;
  for (let attempt = 0, waits = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        // Census Reporter refuses a request with no client named.
        headers: {
          'User-Agent': 'PerchoBot/1.0 (+https://www.percho.co)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.status === 429 && waits++ < 6) {
        attempt--;
        const told = Number(res.headers.get('retry-after')) * 1000;
        await new Promise((wait) =>
          setTimeout(wait, told > 0 ? Math.min(told, 90_000) : TOO_MANY_MS),
        );
        continue;
      }
      if (!res.ok) throw new Error(`${new URL(url).hostname} returned ${res.status}`);
      return await res.json();
    } catch (err) {
      last = err;
    }
  }
  throw new Error(`${new URL(url).hostname} did not answer: ${(last as Error).message}`);
}

type Features = { features?: Array<{ attributes: Record<string, string | number | null> }> };

async function tiger(service: string, layer: number, where: string, fields: string) {
  const url = `${TIGER}/${service}/MapServer/${layer}/query?where=${encodeURIComponent(where)}&outFields=${fields}&returnGeometry=false&f=json`;
  return ((await getJson(url)) as Features).features ?? [];
}

type Estimates = Record<string, { estimate: Record<string, number | null> }>;

/** The figures of one geography from its ACS tables. PURE. */
export function placeFigures(tables: Estimates): CensusPlace | null {
  const at = (table: string, column: string) => tables[table]?.estimate[`${table}${column}`];
  const bachelors = ['022', '023', '024', '025'].reduce((n, c) => n + (at('B15003', c) ?? 0), 0);
  const adults = at('B15003', '001');
  const homes = at('B25003', '001');
  const commuters = at('B08303', '001');
  const figures = {
    population: at('B01003', '001'),
    medianIncome: at('B19013', '001'),
    medianHomeValue: at('B25077', '001'),
    medianRent: at('B25064', '001') ?? null,
    ownerPct: homes ? ((at('B25003', '002') ?? 0) / homes) * 100 : null,
    bachelorsPct: adults ? (bachelors / adults) * 100 : null,
    commuteMin: commuters ? (at('B08013', '001') ?? 0) / commuters : null,
  };
  for (const [name, v] of Object.entries(figures)) {
    if (name !== 'medianRent' && (v == null || !(v > 0))) return null;
  }
  return figures as CensusPlace;
}

/**
 * A city one with its county, which the Census Bureau lists by a name nobody
 * says (phase1331): asked for as "Macon" or "Athens", it finds no such place.
 */
const CENSUS_NAMES: Readonly<Record<string, string>> = {
  'Macon, GA': 'Macon-Bibb County',
  'Athens, GA': 'Athens-Clarke County unified government (balance)',
  'Augusta, GA': 'Augusta-Richmond County consolidated government (balance)',
};

/** The name the Census Bureau lists a city by; most by their own. PURE. */
export const censusName = (name: string, stateAbbr: string): string =>
  CENSUS_NAMES[`${name}, ${stateAbbr}`] ?? name;

/** Null when the place cannot be found; throws when a service fails. */
/**
 * A city as the Census Bureau files it: its place code and its state's. A
 * city incorporated after 2020 is found as the designated place it was.
 */
export async function findCensusPlace(
  name: string,
  stateAbbr: string,
): Promise<{
  geoid: string;
  stateFips: string;
  stateName: string;
  pop2020: number | null;
} | null> {
  const [state] = await tiger('tigerWMS_Current', 80, `STUSAB='${stateAbbr}'`, 'GEOID,NAME');
  if (!state) return null;
  const stateFips = String(state.attributes.GEOID);
  const where = `BASENAME='${censusName(name, stateAbbr).replace(/'/g, "''")}' AND STATE='${stateFips}'`;
  // A city incorporated after 2020 was a census designated place at the census
  // (phase1022.11 — Mableton, a city since 2023, was "Mableton CDP" with the
  // same GEOID): its figures are the CDP's. Layers 26 / 34 are incorporated
  // places in 2020 / 2010, 28 / 36 the designated ones.
  const [incorporated] = await tiger('tigerWMS_Census2020', 26, where, 'GEOID,POP100');
  const now = incorporated ?? (await tiger('tigerWMS_Census2020', 28, where, 'GEOID,POP100'))[0];
  if (!now) return null;
  return {
    geoid: String(now.attributes.GEOID),
    stateFips,
    stateName: String(state.attributes.NAME),
    pop2020: Number(now.attributes.POP100) || null,
  };
}

/** The survey's figures of one geography beside its state's; null where the bureau prints too few. */
async function acsBeside(geo: string, stateFips: string, release = 'latest') {
  const st = `04000US${stateFips}`;
  const acs = (await getJson(
    `${REPORTER}/${release}?table_ids=${TABLES.join(',')}&geo_ids=${geo},${st}`,
  )) as { release?: { years?: string }; data?: Record<string, Estimates> };
  const city = placeFigures(acs.data?.[geo] ?? {});
  const state = placeFigures(acs.data?.[st] ?? {});
  const years = acs.release?.years ?? '';
  return city && state
    ? { acs: `ACS ${years.replace('-', '–')}`, acsYear: years.split('-')[1] ?? '', city, state }
    : null;
}

export async function fetchCityCensus(name: string, stateAbbr: string): Promise<CityCensus | null> {
  const found = await findCensusPlace(name, stateAbbr);
  if (!found) return null;
  const { geoid, stateFips } = found;
  const then =
    (await tiger('tigerWMS_Census2010', 34, `GEOID='${geoid}'`, 'POP100'))[0] ??
    (await tiger('tigerWMS_Census2010', 36, `GEOID='${geoid}'`, 'POP100'))[0];
  const figures = await acsBeside(`16000US${geoid}`, stateFips);
  if (!figures) return null;
  return {
    geoid,
    ...figures,
    pop2010: then ? Number(then.attributes.POP100) || null : null,
    pop2020: found.pop2020,
    stateName: found.stateName,
  };
}

/**
 * The same of a ZIP code, for a place the Bureau has no figures of (phase1690):
 * one that is a post office's name and no city (Ellenwood), or a city too new
 * for the survey (Mulberry, 2025). No count of people: a ZIP is shared
 * (`population.ts`). What prints it says it is the ZIP's.
 */
export async function fetchZipCensus(zip: string, stateAbbr: string): Promise<CityCensus | null> {
  const [state] = await tiger('tigerWMS_Current', 80, `STUSAB='${stateAbbr}'`, 'GEOID,NAME');
  if (!state) return null;
  const figures = await acsBeside(`86000US${zip}`, String(state.attributes.GEOID), FIVE_YEAR);
  return (
    figures && {
      geoid: zip,
      zip,
      ...figures,
      pop2010: null,
      pop2020: null,
      stateName: String(state.attributes.NAME),
    }
  );
}

/** The ZIP code area a point is in. */
export async function zipAt(at: { lat: number; lng: number }): Promise<string | null> {
  const query = `geometry=${at.lng},${at.lat}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=ZCTA5&returnGeometry=false&f=json`;
  const found = (await getJson(`${TIGER}/tigerWMS_Current/MapServer/2/query?${query}`)) as Features;
  const zip = String(found.features?.[0]?.attributes.ZCTA5 ?? '');
  return /^\d{5}$/.test(zip) ? zip : null;
}
