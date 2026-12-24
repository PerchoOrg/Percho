/**
 * The film targets of a phase: which cities, and which communities in them,
 * get a film card first (phase729).
 *
 * Owner 2026-12-06: from the homes sold, find the communities, and from the
 * communities their cities — then mark the top twenty cities' communities as
 * phase one, 「处理好了再加他们」: no name goes in that is not one place.
 *
 * A community is a target when it sells TARGET_MIN_PER_YEAR homes a year and
 * is one place. What agents type into the subdivision field is not always
 * one: "Buckhead" and "Sandy Springs" are a district and a city, "Homesite"
 * is nothing, and a common name scattered over a county is several places.
 * Those are dropped and listed, with the reason, for whoever reads the run.
 *
 * Pure; `scripts/admin/build-film-targets.ts` reads the rows and writes the
 * `film_targets` table.
 */

import {
  type PerchoCommunity,
  type RankedCommunity,
  type StatsRow,
  perchoMatcher,
  rankCommunities,
  readSales,
} from './build';

export const TARGET_MIN_PER_YEAR = 10;
/** The third list: the communities that sell this many and fewer than the first two ask. */
export const SMALLER_MIN_PER_YEAR = 5;
export const TARGET_CITY_COUNT = 20;

/** A name that is also a city's, with sales spread wider than this, is the city. */
const CITY_NAME_SPREAD_KM = 1;
/** A community without amenities whose middle sale is this far out is several places. */
const SCATTERED_KM = 2;
/** "Historic West End" this close to "West End" is West End. */
const SAME_PLACE_KM = 1.5;
/** A city name counts once this many sales in the five years carry it. */
const MIN_CITY_SALES = 100;
/** One address: every sale within this of the centre, nearly all condominiums. */
const BUILDING_REACH_KM = 0.1;
const BUILDING_CONDO_SHARE = 0.8;

const NOT_A_PLACE = /^(the|homesite|geo neighborhood|city of .+|lake lanier.*)$/;
const VARIANT = /^historic (.+)$|^(.+) village$/;

export type TargetForm = 'amenity' | 'new' | 'plain' | 'building';

export interface CommunityTarget {
  /** The normalised subdivision name: with the county, what the feed's rows match on. */
  fmlsKey: string;
  name: string;
  county: string;
  city: string;
  form: TargetForm;
  /** By yearly volume among the phase's communities. */
  rank: number;
  salesPerYear: number;
  volumePerYear: number;
  lat: number | null;
  lng: number | null;
  /** The Percho community it is, when Percho has it. */
  communityId: string | null;
}

export interface CityTarget {
  name: string;
  rank: number;
  communities: number;
  salesPerYear: number;
  volumePerYear: number;
}

export interface DroppedName {
  name: string;
  city: string;
  county: string;
  salesPerYear: number;
  why: 'not a name' | 'a city or district' | 'scattered';
}

export interface TargetInput {
  closed: StatsRow[];
  /** `YYYY-MM`: the last whole month of the five years read. */
  lastMonth: string;
  percho: PerchoCommunity[];
}

function km(aLat: number, aLng: number, bLat: number, bLng: number): number {
  return Math.hypot((aLat - bLat) * 111, (aLng - bLng) * 92);
}

function notOnePlace(c: RankedCommunity, cityNames: Set<string>): DroppedName['why'] | null {
  if (NOT_A_PLACE.test(c.key)) return 'not a name';
  // A community with a clubhouse is itself however far it reaches (Big Canoe is
  // also its own mailing city), and a new one's lots are often pinned wrongly.
  if (c.out.kind !== 'plain' || c.spreadKm === null) return null;
  if (cityNames.has(c.key) && c.spreadKm > CITY_NAME_SPREAD_KM) return 'a city or district';
  return c.spreadKm > SCATTERED_KM ? 'scattered' : null;
}

export function buildTargets(input: TargetInput): {
  cities: CityTarget[];
  communities: CommunityTarget[];
  /**
   * The communities of every OTHER city, by the same rule and ranked the same
   * way: the list after the first (phase1230 — owner, with every phase-1
   * target researched: 「research不要空转 … 接下来做哪些可以继续扩大覆盖」).
   */
  beyond: CommunityTarget[];
  /**
   * The communities of ANY city that sell five to ten a year, one place each
   * by the same test (phase1233 — owner, shown that every community selling
   * five a year is 45% of the volume in 2,731 films: 「做这部分」).
   */
  smaller: CommunityTarget[];
  dropped: DroppedName[];
} {
  const sales = readSales(input.closed, input.lastMonth);
  const cityCount = new Map<string, number>();
  for (const s of sales) cityCount.set(s.city, (cityCount.get(s.city) ?? 0) + 1);
  const cityNames = new Set(
    [...cityCount].filter(([, n]) => n >= MIN_CITY_SALES).map(([name]) => name.toLowerCase()),
  );

  // "East Atlanta Village" is counted into "East Atlanta" when both are there.
  const ranked = rankCommunities(sales, []).map((c) => ({
    ...c,
    perYear: c.out.perYear,
  }));
  const byKey = new Map(ranked.map((c) => [`${c.key}|${c.out.county}`, c]));
  const folded = new Set<string>();
  for (const c of ranked) {
    const m = VARIANT.exec(c.key);
    const base = byKey.get(`${m?.[1] ?? m?.[2] ?? ''}|${c.out.county}`);
    if (!base || c.lat === null || c.lng === null || base.lat === null || base.lng === null) {
      continue;
    }
    if (km(c.lat, c.lng, base.lat, base.lng) >= SAME_PLACE_KM) continue;
    base.perYear += c.perYear;
    base.volumePerYear += c.volumePerYear;
    folded.add(`${c.key}|${c.out.county}`);
  }

  const dropped: DroppedName[] = [];
  const small = ranked.filter(
    (c) =>
      c.perYear >= SMALLER_MIN_PER_YEAR &&
      c.perYear < TARGET_MIN_PER_YEAR &&
      !folded.has(`${c.key}|${c.out.county}`) &&
      !notOnePlace(c, cityNames),
  );
  const kept = ranked.filter((c) => {
    if (c.perYear < TARGET_MIN_PER_YEAR || folded.has(`${c.key}|${c.out.county}`)) return false;
    const why = notOnePlace(c, cityNames);
    if (why) {
      dropped.push({
        name: c.out.name,
        city: c.out.city,
        county: c.out.county,
        salesPerYear: c.perYear,
        why,
      });
    }
    return !why;
  });

  const byCity = new Map<string, { communities: number; sales: number; volume: number }>();
  for (const c of kept) {
    const t = byCity.get(c.out.city) ?? { communities: 0, sales: 0, volume: 0 };
    t.communities += 1;
    t.sales += c.perYear;
    t.volume += c.volumePerYear;
    byCity.set(c.out.city, t);
  }
  const cities: CityTarget[] = [...byCity]
    .sort((a, b) => b[1].volume - a[1].volume)
    .slice(0, TARGET_CITY_COUNT)
    .map(([name, t], i) => ({
      name,
      rank: i + 1,
      communities: t.communities,
      salesPerYear: Math.round(t.sales),
      volumePerYear: Math.round(t.volume),
    }));
  const chosen = new Set(cities.map((c) => c.name));

  const match = perchoMatcher(input.percho);
  const targetsOf = (inChosen: boolean | null): CommunityTarget[] =>
    (inChosen === null ? small : kept.filter((c) => chosen.has(c.out.city) === inChosen))
      .sort((a, b) => b.volumePerYear - a.volumePerYear)
      .map((c, i) => ({
        fmlsKey: c.key,
        name: c.out.name,
        county: c.out.county,
        city: c.out.city,
        form:
          c.condoShare >= BUILDING_CONDO_SHARE &&
          c.reachKm !== null &&
          c.reachKm < BUILDING_REACH_KM
            ? 'building'
            : c.out.kind,
        rank: i + 1,
        salesPerYear: Math.round(c.perYear * 10) / 10,
        volumePerYear: Math.round(c.volumePerYear),
        lat: c.lat,
        lng: c.lng,
        communityId: match(c)[0]?.id ?? null,
      }));

  return {
    cities,
    communities: targetsOf(true),
    beyond: targetsOf(false),
    smaller: targetsOf(null),
    dropped,
  };
}
