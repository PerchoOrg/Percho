/**
 * The film targets: which communities, and which cities, get a film card, in
 * the order of what they sell (phase729; one list since phase1304).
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
 * Since phase1304 there is one list and no phase written by hand (owner
 * 2026-12-25, of targets chosen list by list: 「要按照fmls的覆盖率」): every
 * community that sells SMALLER_MIN_PER_YEAR homes a year and is one place, and
 * every city the feed files sales under, each with its share of a year's sold
 * volume and its rank by it (`countTargets`). The three lists `buildTargets`
 * still returns are what the rows already written were first listed as.
 *
 * Pure; `scripts/admin/build-film-targets.ts` reads the rows and writes the
 * `film_targets` table.
 */

import {
  type PerchoCommunity,
  type RankedCommunity,
  type Sale,
  type StatsRow,
  perchoMatcher,
  rankCommunities,
  readSales,
} from './build';
import { MONTH_COUNT } from './cube';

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

/** A ranked community with the sales a year it is judged by, a folded variant's added. */
type Counted = RankedCommunity & { perYear: number };

/** Every community by what it sells, and which of them are one place at each floor. */
function gather(input: TargetInput): {
  sales: Sale[];
  ranked: Counted[];
  folded: Set<string>;
  kept: Counted[];
  small: Counted[];
  cityCount: Map<string, number>;
  dropped: DroppedName[];
} {
  const sales = readSales(input.closed, input.lastMonth);
  const cityCount = new Map<string, number>();
  for (const s of sales) cityCount.set(s.city, (cityCount.get(s.city) ?? 0) + 1);
  const cityNames = new Set(
    [...cityCount].filter(([, n]) => n >= MIN_CITY_SALES).map(([name]) => name.toLowerCase()),
  );

  // "East Atlanta Village" is counted into "East Atlanta" when both are there.
  const ranked: Counted[] = rankCommunities(sales, []).map((c) => ({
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

  return { sales, ranked, folded, kept, small, cityCount, dropped };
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
  const { kept, small, dropped } = gather(input);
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
      .map((c, i) => asTarget(c, i + 1, match));

  return {
    cities,
    communities: targetsOf(true),
    beyond: targetsOf(false),
    smaller: targetsOf(null),
    dropped,
  };
}

function asTarget(
  c: Counted,
  rank: number,
  match: ReturnType<typeof perchoMatcher>,
): CommunityTarget {
  return {
    fmlsKey: c.key,
    name: c.out.name,
    county: c.out.county,
    city: c.out.city,
    form:
      c.condoShare >= BUILDING_CONDO_SHARE && c.reachKm !== null && c.reachKm < BUILDING_REACH_KM
        ? 'building'
        : c.out.kind,
    rank,
    salesPerYear: Math.round(c.perYear * 10) / 10,
    volumePerYear: Math.round(c.volumePerYear),
    lat: c.lat,
    lng: c.lng,
    communityId: match(c)[0]?.id ?? null,
  };
}

// ─── one list, by what is sold (phase1304) ──────────────────────────────────

/** A community on the list: its rank is among every community there is to film. */
export interface ListedCommunity extends CommunityTarget {
  /** Of a year's FMLS sold volume, named or not: the mean of the last three years. */
  share: number;
}

/** A city the feed files sales under, by what sold there in the last twelve months. */
export interface ListedCity {
  name: string;
  rank: number;
  salesPerYear: number;
  volumePerYear: number;
  /** Of the last twelve months' sold volume. */
  share: number;
}

export interface TargetCount {
  communities: ListedCommunity[];
  cities: ListedCity[];
  /** A year of every sale: the mean of the last three, which a community's share is of. */
  year: { sales: number; volume: number };
  /** The last twelve months, which a city's share is of. */
  twelveMonths: { sales: number; volume: number };
  /**
   * What a community sells a year whether it is on the list or not, by its
   * name and county; 0 for a name counted into another ("Historic West End")
   * or sold under no longer.
   */
  volumeOf: (fmlsKey: string, county: string) => number;
  dropped: DroppedName[];
}

/**
 * The one list (phase1304): every community that sells five homes a year and
 * is one place, by yearly volume, and every city by its last twelve months —
 * the measure the city waves were ranked by (phase1022). A city is a name
 * MIN_CITY_SALES sales carry; "Unknown" is none.
 */
export function countTargets(input: TargetInput): TargetCount {
  const { sales, ranked, folded, kept, small, cityCount, dropped } = gather(input);
  const threeYears = sales.filter((s) => s.month >= MONTH_COUNT - 36);
  const year = {
    sales: Math.round(threeYears.length / 3),
    volume: Math.round(threeYears.reduce((sum, s) => sum + s.price, 0) / 3),
  };
  const match = perchoMatcher(input.percho);
  const communities = [...kept, ...small]
    .sort((a, b) => b.volumePerYear - a.volumePerYear)
    .map((c, i) => ({
      ...asTarget(c, i + 1, match),
      share: year.volume ? c.volumePerYear / year.volume : 0,
    }));

  const lastYear = sales.filter((s) => s.month >= MONTH_COUNT - 12);
  const twelveMonths = {
    sales: lastYear.length,
    volume: lastYear.reduce((sum, s) => sum + s.price, 0),
  };
  const byCity = new Map<string, { sales: number; volume: number }>();
  for (const s of lastYear) {
    if (s.city === 'Unknown' || (cityCount.get(s.city) ?? 0) < MIN_CITY_SALES) continue;
    const t = byCity.get(s.city) ?? { sales: 0, volume: 0 };
    t.sales += 1;
    t.volume += s.price;
    byCity.set(s.city, t);
  }
  const cities = [...byCity]
    .sort((a, b) => b[1].volume - a[1].volume)
    .map(([name, t], i) => ({
      name,
      rank: i + 1,
      salesPerYear: t.sales,
      volumePerYear: t.volume,
      share: twelveMonths.volume ? t.volume / twelveMonths.volume : 0,
    }));

  const volume = new Map(
    ranked.map((c) => {
      const key = `${c.key}|${c.out.county}`;
      return [key, folded.has(key) ? 0 : Math.round(c.volumePerYear)] as const;
    }),
  );
  return {
    communities,
    cities,
    year,
    twelveMonths,
    volumeOf: (fmlsKey, county) => volume.get(`${fmlsKey}|${county}`) ?? 0,
    dropped,
  };
}

/** The list a row is first written on when the count finds it: none of the three made by hand. */
export const COUNTED_LIST = 4;

/** A row of `film_targets`, as the count reads and writes it. */
export interface StoredTarget {
  phase: number;
  kind: 'city' | 'community';
  fmls_key: string;
  name: string;
  county: string;
  city: string;
  form: string | null;
  rank: number;
  sales_per_year: number;
  volume_per_year: number;
  lat: number | null;
  lng: number | null;
  community_id: string | null;
  city_id: string | null;
  share: number | null;
  overall_rank: number | null;
  row_id: string | null;
  counted_at: string | null;
}

const targetKey = (t: Pick<StoredTarget, 'kind' | 'fmls_key' | 'county'>) =>
  `${t.kind}|${t.fmls_key}|${t.county}`;

const share6 = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * The table after a count: every row there is, whole, for one upsert by
 * (kind, fmls_key, county). PURE.
 *
 *   · A row on the list has today's figures, its share and its rank among all
 *     (`overall_rank`). What it was first listed as stays: `phase`, the `rank`
 *     it had there, and `community_id`, which `plan.ts` reads.
 *   · A community or city the count finds new is written on COUNTED_LIST.
 *   · A row the list no longer holds — under five sales a year, a name counted
 *     into another, a city too small to count — is kept with what was made for
 *     it, loses its rank, so no queue offers it, and keeps a share, so a film
 *     it has still counts as what it covers. Nothing is deleted.
 */
export function mergeCount(
  stored: StoredTarget[],
  count: TargetCount,
  how: {
    at: string;
    /** The Percho row a community is, as the queues settle it (`readQueueWorld`). */
    rowOf: (t: ListedCommunity) => string | null;
    cityId: (name: string) => string | null;
  },
): { rows: StoredTarget[]; added: number; offList: number } {
  const before = new Map(stored.map((t) => [targetKey(t), t]));
  const rows = new Map<string, StoredTarget>();
  let added = 0;
  for (const c of count.communities) {
    const row = {
      kind: 'community' as const,
      fmls_key: c.fmlsKey,
      county: c.county,
      name: c.name,
      city: c.city,
      form: c.form,
      sales_per_year: c.salesPerYear,
      volume_per_year: c.volumePerYear,
      lat: c.lat,
      lng: c.lng,
      city_id: null,
      share: share6(c.share),
      overall_rank: c.rank,
      row_id: how.rowOf(c),
      counted_at: how.at,
    };
    const was = before.get(targetKey(row));
    if (!was) added += 1;
    rows.set(targetKey(row), {
      ...row,
      phase: was?.phase ?? COUNTED_LIST,
      rank: was?.rank ?? c.rank,
      community_id: was ? was.community_id : c.communityId,
    });
  }
  for (const c of count.cities) {
    const row = {
      kind: 'city' as const,
      fmls_key: c.name.toLowerCase(),
      county: '',
      name: c.name,
      city: c.name,
      form: null,
      sales_per_year: c.salesPerYear,
      volume_per_year: c.volumePerYear,
      lat: null,
      lng: null,
      community_id: null,
      city_id: how.cityId(c.name),
      share: share6(c.share),
      overall_rank: c.rank,
      row_id: null,
      counted_at: how.at,
    };
    const was = before.get(targetKey(row));
    if (!was) added += 1;
    rows.set(targetKey(row), {
      ...row,
      phase: was?.phase ?? COUNTED_LIST,
      rank: was?.rank ?? c.rank,
    });
  }
  let offList = 0;
  for (const [key, was] of before) {
    if (rows.has(key)) continue;
    offList += 1;
    rows.set(key, {
      ...was,
      share:
        was.kind === 'community' && count.year.volume
          ? share6(count.volumeOf(was.fmls_key, was.county) / count.year.volume)
          : 0,
      overall_rank: null,
      counted_at: how.at,
    });
  }
  return { rows: [...rows.values()], added, offList };
}
