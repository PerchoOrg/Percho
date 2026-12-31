/**
 * Turns the feed's rows into the file `/admin/fmls` reads — pure, so the
 * judgement in it is tested: what counts as one community, what counts as new
 * construction, where a sale is filed.
 *
 * I/O (paging the Bridge feed, reading Percho's communities, the upload) is
 * `scripts/admin/build-fmls-stats.ts`.
 */

import type { FmlsStats, StatsCommunity, StatsOffice, StatsPlace } from '../zod/fmls-stats';
import {
  COMMISSION_RATE,
  MONTH_COUNT,
  STATS_VERSION,
  homeTypeIndex,
  monthsEnding,
  packKey,
  priceBin,
} from './cube';

/** The fields asked of the feed — nothing that names a person or an address. */
export const STATS_SELECT = [
  'ListingKey',
  'ClosePrice',
  'ListPrice',
  'CloseDate',
  'ListAgentMlsId',
  'ListOfficeName',
  'SubdivisionName',
  'CountyOrParish',
  'City',
  'PropertyCondition',
  'PropertySubType',
  'DaysOnMarket',
  'Latitude',
  'Longitude',
  'CommunityFeatures',
] as const;

export interface StatsRow {
  ListingKey: string;
  ClosePrice: number | null;
  ListPrice: number | null;
  CloseDate: string | null;
  ListAgentMlsId: string | null;
  ListOfficeName: string | null;
  SubdivisionName: string | null;
  CountyOrParish: string | null;
  City: string | null;
  PropertyCondition: string[] | string | null;
  PropertySubType: string | null;
  DaysOnMarket: number | null;
  Latitude: number | null;
  Longitude: number | null;
  CommunityFeatures: string[] | string | null;
}

export interface PerchoCommunity {
  id: string;
  name: string;
  county: string | null;
  /** Its city, whose name on a listing is no community's (`facts.ts`, rule 3). */
  city?: string | null;
  lat: number | null;
  lng: number | null;
}

/** A city with fewer sales in five years is filed under "rest of its county". */
const MIN_PLACE_SALES = 500;
const COUNTY_LIMIT = 30;
const OTHER_COUNTY = 'Other counties';
/** A sale below this is a data-entry slip or a non-arm's-length transfer. */
const MIN_PRICE = 20_000;
/** A listing left on the market for years would own the average. */
const MAX_DAYS = 730;
const COMMUNITY_LIMIT = 3000;
const OFFICE_LIMIT = 500;

const NEW_CONDITIONS = new Set(['New Construction', 'Under Construction', 'To Be Built']);

export function isNewConstruction(condition: StatsRow['PropertyCondition']): boolean {
  const list = Array.isArray(condition) ? condition : [condition];
  return list.some((c) => c !== null && NEW_CONDITIONS.has(c));
}

/** `Fulton - GA` → `Fulton`; the feed spells DeKalb four ways. */
export function countyName(raw: string | null): string {
  const name = (raw ?? '').split(' - ')[0]?.trim() ?? '';
  if (!name) return 'Unknown';
  const titled = name.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
  return titled === 'Dekalb' ? 'DeKalb' : titled;
}

export function cityName(raw: string | null): string {
  const name = (raw ?? '').trim();
  return name ? name.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : 'Unknown';
}

const NOT_A_NAME =
  /^(|none.*|n ?a|no|no sub.*|not in.*|unknown|other|metes.*|acreage|no recorded.*|see remarks|xx+|n|0|tbd|unk|not applicable)$/;
const PLAT_TAIL =
  /\b(phase|phs|ph|unit|un|section|sec|sect|pod|tract|bldg|building|block|blk|parcel|pcl|lot|lots|subdivision|subd|sub|s d|sd|hoa|condominiums?|condos?|townhomes?|townhouses?|th)\b.*$/;
const TRAILING_NUMBER = /\s+(i{1,3}|iv|v|vi{1,3}|ix|x|\d+[a-z]?|[a-h])$/;

/**
 * One spelling for a subdivision: agents write "Windward Ph 3", "WINDWARD",
 * "Windward Unit II" for the same place. Returns `''` when the field holds no
 * name at all ("None", "N/A", "Acreage").
 */
export function normalizeSubdivision(raw: string | null): string {
  const flat = (raw ?? '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  let name = flat.replace(PLAT_TAIL, '').trim() || flat;
  for (let i = 0; i < 3; i++) name = name.replace(TRAILING_NUMBER, '').trim();
  name = name.replace(/^the /, '');
  return NOT_A_NAME.test(name) ? '' : name;
}

const AMENITY = /pool|clubhouse|tennis|golf|pickleball|marina|swim team/i;

function km(aLat: number, aLng: number, bLat: number, bLng: number): number {
  // Flat-earth is exact enough at 34°N over a few kilometres.
  return Math.hypot((aLat - bLat) * 111, (aLng - bLng) * 92);
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  const hi = s[mid] ?? 0;
  return s.length % 2 ? hi : ((s[mid - 1] ?? hi) + hi) / 2;
}

function inGeorgia(lat: number | null, lng: number | null): lat is number {
  return lat !== null && lng !== null && lat > 32 && lat < 35.6 && lng > -86 && lng < -82;
}

function top<K>(counts: Map<K, number>): K | undefined {
  let best: K | undefined;
  let n = -1;
  for (const [k, v] of counts) {
    if (v > n) {
      best = k;
      n = v;
    }
  }
  return best;
}

function bump<K>(counts: Map<K, number>, key: K, by = 1): void {
  counts.set(key, (counts.get(key) ?? 0) + by);
}

export interface Sale {
  row: StatsRow;
  price: number;
  month: number;
  county: string;
  city: string;
  isNew: boolean;
}

export interface BuildInput {
  closed: StatsRow[];
  active: StatsRow[];
  /** `YYYY-MM`: the last whole month the cube covers. */
  lastMonth: string;
  builtAt: string;
  percho: PerchoCommunity[];
  /** Ids of Percho communities that have a finished film. */
  filmed: Set<string>;
}

/** The feed's rows inside the five years ending `lastMonth`, at a real price. */
export function readSales(closed: StatsRow[], lastMonth: string): Sale[] {
  const monthIndex = new Map(monthsEnding(lastMonth).map((m, i) => [m, i]));
  const sales: Sale[] = [];
  for (const row of closed) {
    const month = monthIndex.get((row.CloseDate ?? '').slice(0, 7));
    if (month === undefined || (row.ClosePrice ?? 0) < MIN_PRICE) continue;
    sales.push({
      row,
      price: row.ClosePrice ?? 0,
      month,
      county: countyName(row.CountyOrParish),
      city: cityName(row.City),
      isNew: isNewConstruction(row.PropertyCondition),
    });
  }
  return sales;
}

export function buildStats(input: BuildInput): FmlsStats {
  const months = monthsEnding(input.lastMonth);
  const sales = readSales(input.closed, input.lastMonth);

  // ---- where a sale is filed: its city if the city is big enough, else its county
  const countySales = new Map<string, number>();
  const citySales = new Map<string, number>();
  for (const s of sales) {
    bump(countySales, s.county);
    bump(citySales, `${s.city}|${s.county}`);
  }
  const counties = [...countySales]
    .sort((a, b) => b[1] - a[1])
    .slice(0, COUNTY_LIMIT)
    .map(([c]) => c);
  counties.push(OTHER_COUNTY);
  const countyIndex = new Map(counties.map((c, i) => [c, i]));
  const otherCounty = counties.length - 1;

  const places: StatsPlace[] = [];
  const placeOfCity = new Map<string, number>();
  for (const [key, n] of [...citySales].sort((a, b) => b[1] - a[1])) {
    const [city = '', county = ''] = key.split('|');
    const ci = countyIndex.get(county);
    if (n < MIN_PLACE_SALES || ci === undefined) continue;
    placeOfCity.set(key, places.length);
    places.push({ name: city, county: ci });
  }
  const restOfCounty = counties.map((_, ci) => {
    places.push({ name: '', county: ci });
    return places.length - 1;
  });
  const placeOf = (city: string, county: string): number =>
    placeOfCity.get(`${city}|${county}`) ??
    restOfCounty[countyIndex.get(county) ?? otherCounty] ??
    0;

  // ---- the cube
  const cells = new Map<number, [number, number, number, number]>();
  const positions = places.map(() => ({ lat: [] as number[], lng: [] as number[] }));
  for (const s of sales) {
    const place = placeOf(s.city, s.county);
    const key = packKey(
      {
        month: s.month,
        place,
        isNew: s.isNew ? 1 : 0,
        type: homeTypeIndex(s.row.PropertySubType),
        bin: priceBin(s.price),
      },
      places.length,
    );
    const cell = cells.get(key) ?? [0, 0, 0, 0];
    cell[0] += 1;
    cell[1] += s.price;
    // A sale with no list price counts at its sale price: neutral to the ratio.
    cell[2] += s.row.ListPrice || s.price;
    cell[3] += Math.min(Math.max(s.row.DaysOnMarket ?? 0, 0), MAX_DAYS);
    cells.set(key, cell);
    const pos = positions[place];
    if (pos && inGeorgia(s.row.Latitude, s.row.Longitude)) {
      pos.lat.push(s.row.Latitude ?? 0);
      pos.lng.push(s.row.Longitude ?? 0);
    }
  }
  places.forEach((p, i) => {
    const pos = positions[i];
    if (!p.name || !pos || pos.lat.length < 20) return;
    p.lat = round(median(pos.lat) ?? 0, 4);
    p.lng = round(median(pos.lng) ?? 0, 4);
  });
  const sortedKeys = [...cells.keys()].sort((a, b) => a - b);
  let prev = 0;
  const keys = sortedKeys.map((k) => {
    const d = k - prev;
    prev = k;
    return d;
  });
  const cellAt = (k: number) => cells.get(k) ?? [0, 0, 0, 0];

  const activeCells = new Map<number, number>();
  let activeCount = 0;
  for (const row of input.active) {
    if (!row.ListPrice) continue;
    activeCount += 1;
    bump(
      activeCells,
      packKey(
        {
          month: 0,
          place: placeOf(cityName(row.City), countyName(row.CountyOrParish)),
          isNew: isNewConstruction(row.PropertyCondition) ? 1 : 0,
          type: homeTypeIndex(row.PropertySubType),
          bin: priceBin(row.ListPrice),
        },
        places.length,
      ),
    );
  }
  const activeKeys = [...activeCells.keys()].sort((a, b) => a - b);

  return {
    version: STATS_VERSION,
    builtAt: input.builtAt,
    months,
    counties,
    places,
    closedCount: sales.length,
    activeCount,
    keys,
    sales: sortedKeys.map((k) => cellAt(k)[0]),
    volumeK: sortedKeys.map((k) => Math.round(cellAt(k)[1] / 1000)),
    listK: sortedKeys.map((k) => Math.round(cellAt(k)[2] / 1000)),
    days: sortedKeys.map((k) => cellAt(k)[3]),
    activeKeys,
    activeCounts: activeKeys.map((k) => activeCells.get(k) ?? 0),
    communities: buildCommunities(sales, input.active, input.percho, input.filmed),
    offices: buildOffices(sales),
  };
}

function round(v: number, places: number): number {
  const f = 10 ** places;
  return Math.round(v * f) / f;
}

interface CommunityAcc {
  sales: number[];
  volume: number[];
  newSales: number[];
  prices: number[];
  names: Map<string, number>;
  cities: Map<string, number>;
  lat: number[];
  lng: number[];
  listingAgents: Map<string, number>;
  withFeatures: number;
  withAmenity: number;
  active: number;
  /** Sales of the last three years, and how many of them were condominiums. */
  recent: number;
  condo: number;
}

/** A community as ranked, with what `targets.ts` needs to judge it as one place. */
export interface RankedCommunity {
  /** The normalised name. */
  key: string;
  lat: number | null;
  lng: number | null;
  /** How far the middle sale, and the sale nine-tenths out, sit from the centre (km). */
  spreadKm: number | null;
  reachKm: number | null;
  condoShare: number;
  /** Sales volume a year, averaged over the last three windows. */
  volumePerYear: number;
  out: StatsCommunity;
}

/**
 * Communities ranked by the commission written in them each year.
 *
 * A community is a normalised subdivision name within a county. The same name
 * in a neighbouring county within 6 km is the same place (Big Canoe sits on
 * the Pickens / Dawson line) and is filed under the county with more sales.
 */
export function rankCommunities(sales: Sale[], active: StatsRow[]): RankedCommunity[] {
  const WINDOWS = MONTH_COUNT / 12;

  const seen = new Map<string, { n: number; lat: number; lng: number; located: number }>();
  for (const s of sales) {
    const name = normalizeSubdivision(s.row.SubdivisionName);
    if (!name) continue;
    const key = `${name}|${s.county}`;
    const p = seen.get(key) ?? { n: 0, lat: 0, lng: 0, located: 0 };
    p.n += 1;
    if (inGeorgia(s.row.Latitude, s.row.Longitude)) {
      p.lat += s.row.Latitude ?? 0;
      p.lng += s.row.Longitude ?? 0;
      p.located += 1;
    }
    seen.set(key, p);
  }
  const byName = new Map<string, { county: string; n: number; lat: number; lng: number }[]>();
  for (const [key, p] of seen) {
    const [name = '', county = ''] = key.split('|');
    const list = byName.get(name) ?? [];
    list.push({
      county,
      n: p.n,
      lat: p.located ? p.lat / p.located : Number.NaN,
      lng: p.located ? p.lng / p.located : Number.NaN,
    });
    byName.set(name, list);
  }
  const homeCounty = new Map<string, string>();
  for (const [name, list] of byName) {
    list.sort((a, b) => b.n - a.n);
    list.forEach((c, i) => {
      const bigger = list.slice(0, i).find((o) => km(c.lat, c.lng, o.lat, o.lng) < 6);
      homeCounty.set(
        `${name}|${c.county}`,
        bigger ? (homeCounty.get(`${name}|${bigger.county}`) ?? bigger.county) : c.county,
      );
    });
  }
  const keyOf = (name: string, county: string) =>
    `${name}|${homeCounty.get(`${name}|${county}`) ?? county}`;

  const acc = new Map<string, CommunityAcc>();
  for (const s of sales) {
    const name = normalizeSubdivision(s.row.SubdivisionName);
    if (!name) continue;
    const key = keyOf(name, s.county);
    let c = acc.get(key);
    if (!c) {
      c = {
        sales: Array(WINDOWS).fill(0),
        volume: Array(WINDOWS).fill(0),
        newSales: Array(WINDOWS).fill(0),
        prices: [],
        names: new Map(),
        cities: new Map(),
        lat: [],
        lng: [],
        listingAgents: new Map(),
        withFeatures: 0,
        withAmenity: 0,
        active: 0,
        recent: 0,
        condo: 0,
      };
      acc.set(key, c);
    }
    const w = Math.floor(s.month / 12);
    c.sales[w] = (c.sales[w] ?? 0) + 1;
    c.volume[w] = (c.volume[w] ?? 0) + s.price;
    if (s.isNew) c.newSales[w] = (c.newSales[w] ?? 0) + 1;
    bump(c.names, (s.row.SubdivisionName ?? '').trim());
    bump(c.cities, s.city);
    if (w < WINDOWS - 3) continue;
    // The last three years describe the community as it is now.
    if (w >= WINDOWS - 2) c.prices.push(s.price);
    c.recent += 1;
    if (s.row.PropertySubType === 'Condominium') c.condo += 1;
    if (inGeorgia(s.row.Latitude, s.row.Longitude)) {
      c.lat.push(s.row.Latitude ?? 0);
      c.lng.push(s.row.Longitude ?? 0);
    }
    if (!s.isNew && s.row.ListAgentMlsId) bump(c.listingAgents, s.row.ListAgentMlsId);
    const features = Array.isArray(s.row.CommunityFeatures)
      ? s.row.CommunityFeatures
      : s.row.CommunityFeatures
        ? [s.row.CommunityFeatures]
        : [];
    if (features.length > 0) {
      c.withFeatures += 1;
      if (features.some((f) => AMENITY.test(f))) c.withAmenity += 1;
    }
  }
  for (const row of active) {
    const name = normalizeSubdivision(row.SubdivisionName);
    if (!name) continue;
    const c = acc.get(keyOf(name, countyName(row.CountyOrParish)));
    if (c) c.active += 1;
  }

  const sum3 = (a: number[]) => a.slice(WINDOWS - 3).reduce((s, v) => s + v, 0);
  const sum2 = (a: number[]) => a.slice(WINDOWS - 2).reduce((s, v) => s + v, 0);
  const ranked = [...acc]
    .map(([key, c]) => {
      const [name = '', county = ''] = key.split('|');
      const perYear = sum3(c.sales) / 3;
      const agentTotal = [...c.listingAgents.values()].reduce((s, v) => s + v, 0);
      const topAgent = Math.max(0, ...c.listingAgents.values());
      const newShare = sum2(c.sales) ? sum2(c.newSales) / sum2(c.sales) : 0;
      const sellingNew = (c.newSales[WINDOWS - 1] ?? 0) >= 10 && newShare >= 0.25;
      const amenity = c.withFeatures >= 3 && c.withAmenity / c.withFeatures >= 0.5;
      const written = top(c.names) ?? name;
      const out: StatsCommunity = {
        rank: 0,
        // An all-caps or all-lower entry is retyped; a mixed one is kept as the agents wrote it.
        name:
          written === written.toUpperCase() || written === written.toLowerCase()
            ? cityName(written)
            : written,
        city: top(c.cities) ?? '',
        county,
        kind: sellingNew ? 'new' : amenity ? 'amenity' : 'plain',
        sales: c.sales,
        perYear: round(perYear, 1),
        medianPrice: median(c.prices),
        pool: Math.round((sum3(c.volume) / 3) * COMMISSION_RATE),
        newShare: round(newShare, 2),
        active: c.active,
        topAgentShare: agentTotal ? round(topAgent / agentTotal, 2) : null,
        inPercho: false,
        filmed: false,
      };
      const lat = median(c.lat);
      const lng = median(c.lng);
      const away =
        lat === null || lng === null
          ? []
          : c.lat.map((y, i) => km(y, c.lng[i] ?? lng, lat, lng)).sort((a, b) => a - b);
      return {
        key: name,
        lat,
        lng,
        spreadKm: away.length >= 5 ? (away[away.length >> 1] ?? null) : null,
        reachKm: away.length >= 5 ? (away[Math.floor(away.length * 0.9)] ?? null) : null,
        condoShare: c.recent ? c.condo / c.recent : 0,
        volumePerYear: sum3(c.volume) / 3,
        out,
      };
    })
    .filter((c) => c.out.perYear > 0)
    .sort((a, b) => b.out.pool - a.out.pool);
  ranked.forEach((c, i) => {
    c.out.rank = i + 1;
  });
  return ranked;
}

/** Finds the Percho communities a ranked community is, by name and position. */
export function perchoMatcher(
  percho: PerchoCommunity[],
): (
  c: Pick<RankedCommunity, 'key' | 'lat' | 'lng'> & { out: Pick<StatsCommunity, 'county'> },
) => PerchoCommunity[] {
  const perchoByName = new Map<string, PerchoCommunity[]>();
  for (const p of percho) {
    const key = `${normalizeSubdivision(p.name)}|${(p.county ?? '').trim()}`;
    perchoByName.set(key, [...(perchoByName.get(key) ?? []), p]);
  }
  const perchoNames = percho
    .filter((p) => p.lat !== null && p.lng !== null)
    .map((p) => ({ p, name: normalizeSubdivision(p.name) }))
    .filter((x) => x.name.length >= 6);
  return (c) => {
    const exact = perchoByName.get(`${c.key}|${c.out.county}`) ?? [];
    // Percho often carries the longer name ("St Ives Country Club" for the
    // feed's "St Ives"): accept a nearby community whose name starts the same.
    const near =
      exact.length > 0 || c.lat === null || c.lng === null || c.key.length < 6
        ? []
        : perchoNames
            .filter(
              ({ p, name }) =>
                (name.startsWith(c.key) || c.key.startsWith(name)) &&
                km(p.lat ?? 0, p.lng ?? 0, c.lat ?? 0, c.lng ?? 0) < 2.5,
            )
            .map(({ p }) => p);
    return [...exact, ...near];
  };
}

function buildCommunities(
  sales: Sale[],
  active: StatsRow[],
  percho: PerchoCommunity[],
  filmed: Set<string>,
): StatsCommunity[] {
  const match = perchoMatcher(percho);
  return rankCommunities(sales, active)
    .slice(0, COMMUNITY_LIMIT)
    .map((c) => {
      const matches = match(c);
      return {
        ...c.out,
        inPercho: matches.length > 0,
        filmed: matches.some((p) => filmed.has(p.id)),
      };
    });
}

/** Listing offices by closings in the latest 12 months. Listing side only. */
function buildOffices(sales: Sale[]): StatsOffice[] {
  const WINDOWS = MONTH_COUNT / 12;
  const acc = new Map<
    string,
    {
      sales: number[];
      volume: number;
      newSales: number;
      names: Map<string, number>;
      counties: Map<string, number>;
    }
  >();
  for (const s of sales) {
    const written = (s.row.ListOfficeName ?? '').trim();
    if (!written) continue;
    // "D.R. Horton Realty of Georgia Inc" and "D.R.. Horton Realty of Georgia, Inc" are one office.
    const key = written
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, '')
      .replace(/\b(inc|llc|llp|co|corp|company|the)\b/g, '')
      .split(/\s+/)
      .filter(Boolean)
      .join(' ');
    let o = acc.get(key);
    if (!o) {
      o = {
        sales: Array(WINDOWS).fill(0),
        volume: 0,
        newSales: 0,
        names: new Map(),
        counties: new Map(),
      };
      acc.set(key, o);
    }
    const w = Math.floor(s.month / 12);
    o.sales[w] = (o.sales[w] ?? 0) + 1;
    if (w === WINDOWS - 1) o.volume += s.price;
    if (s.isNew) o.newSales += 1;
    bump(o.names, written);
    bump(o.counties, s.county);
  }
  return [...acc.values()]
    .map((o) => ({
      name: top(o.names) ?? '',
      county: top(o.counties) ?? '',
      sales: o.sales,
      volume: Math.round(o.volume),
      newShare: round(
        o.newSales /
          Math.max(
            1,
            o.sales.reduce((s, v) => s + v, 0),
          ),
        2,
      ),
    }))
    .sort((a, b) => (b.sales[WINDOWS - 1] ?? 0) - (a.sales[WINDOWS - 1] ?? 0))
    .slice(0, OFFICE_LIMIT);
}
