/**
 * How many people live where a city's homes are (phase1113; owner off
 * `/demos/card-city-size-v1`: 「按你推荐的」 — the city card's fourth figure is
 * its people, counted by ZIP code).
 *
 * The card's communities and its price are filed by the city an address
 * names (FMLS `City`), and that is wider than the city's limits in places:
 * "Cumming" addresses sold 2,377 homes a year while the city itself had
 * 12,494 people in 2020. So a city's people are those of the ZIP codes its
 * addresses use — each ZIP's census count shared among the cities its sales
 * name, by their share of its sales — and the card, its price and its
 * communities speak of one place.
 *
 * Where a city's addresses mostly name another place, its ZIPs undercount
 * it: Sandy Springs reads 31K by ZIP and had 108,080 people in 2020 (its
 * addresses say "Atlanta"); so Johns Creek, Brookhaven, Milton. Then the
 * city's own count stands — a city's people are the larger of the two
 * (owner, 2026-12-21: 「按照你的建议」, of: the larger, ZIP only, limits only).
 *
 * `scripts/admin/build-city-population.ts` reads two years of FMLS sales
 * and the census's ZIP counts and writes `city-population.json`; the feed
 * and the city page read the file.
 */
import { z } from 'zod';
import populationFile from './city-population.json';

export interface CityPeople {
  /** What the card prints: the larger of `byZip` and `limits`. */
  people: number;
  /** Which it is. */
  basis: 'zip' | 'limits';
  /** People in the city's share of its ZIP codes. */
  byZip?: number;
  /** ZIP codes counted. */
  zips?: number;
  /** Within the city's limits, the 2020 census (`cities.profile.stats`). */
  limits?: number;
}

export interface PopulationFile {
  /** The census release counted: "ACS 2020–2024". */
  release: string;
  computedAt: string;
  /** By city slug. */
  cities: Record<string, CityPeople>;
}

const FILE = populationFile as PopulationFile;

const keptSchema = z.object({
  people: z.number().int().positive(),
  basis: z.enum(['zip', 'limits']),
  byZip: z.number().int().positive().optional(),
  zips: z.number().int().positive().optional(),
  limits: z.number().int().positive().optional(),
  release: z.string().min(1),
});
export type KeptPeople = z.infer<typeof keptSchema>;

/**
 * A city's people as its card prints them; absent where nothing counted it. A
 * city with no film has its count on its row (`page_data.people`, kept by
 * `city:basics`, phase1690) and the file none.
 */
export function cityPeople(
  slug: string,
  pageData?: unknown,
): (CityPeople & { release: string }) | undefined {
  const row = FILE.cities[slug];
  if (row && row.people > 0) return { ...row, release: FILE.release };
  const kept = keptSchema.safeParse((pageData as { people?: unknown } | null | undefined)?.people);
  return kept.success ? (kept.data as CityPeople & { release: string }) : undefined;
}

/** The larger of a city's two counts, and which it is; null with neither. */
export function cityPeopleFigure(
  byZip: number | undefined,
  limits: number | undefined,
): Pick<CityPeople, 'people' | 'basis'> | null {
  const zip = byZip && byZip > 0 ? byZip : 0;
  const own = limits && limits > 0 ? limits : 0;
  if (!zip && !own) return null;
  return zip > own ? { people: zip, basis: 'zip' } : { people: own, basis: 'limits' };
}

/**
 * A city's count within its limits as its profile states it: "Population"
 * ("20,786"), or "City of Cumming" where the profile gives the city and its
 * county apart.
 */
export function limitsPeople(
  stats: readonly { label: string; value: string }[] | undefined,
  name: string,
): number | undefined {
  const row =
    stats?.find((s) => /^population$/i.test(s.label.trim())) ??
    stats?.find((s) => s.label.trim().toLowerCase() === `city of ${name.trim().toLowerCase()}`);
  const n = row ? Number(row.value.replace(/[^\d]/g, '')) : Number.NaN;
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/**
 * The page's stats with the card's figure in them, so the figure a card
 * prints is one its page shows. Where it is the city's own count the page
 * already says it (its Residents tile, the 2020 census); where it is the
 * ZIP codes' it is added first, to the hundred, saying what it counts.
 */
export function withPeopleStat<S extends { label: string; value: string; note?: string }>(
  stats: readonly S[],
  people: (Pick<CityPeople, 'people' | 'basis'> & { release: string }) | undefined,
): (S | { label: string; value: string; note: string })[] {
  if (!people || people.basis !== 'zip') return [...stats];
  return [
    {
      label: 'People in its ZIP codes',
      value: (Math.round(people.people / 100) * 100).toLocaleString('en-US'),
      note: `${people.release} · where its addresses are`,
    },
    ...stats,
  ];
}

/** "151K", "1.5M"; under ten thousand, the count itself: "2,666". */
export function peopleShort(people: number): string {
  if (people >= 1_000_000) return `${Math.round(people / 100_000) / 10}M`;
  if (people >= 10_000) return `${Math.round(people / 1000)}K`;
  return people.toLocaleString('en-US');
}

export interface AddressRow {
  City?: string | null;
  StateOrProvince?: string | null;
  PostalCode?: string | null;
}

/** A ZIP's sales under any one city's name below this share are a stray, not the city's. */
export const MIN_SHARE = 0.05;

const cityKey = (name: string | null | undefined, state: string | null | undefined) =>
  `${(name ?? '').trim().toLowerCase()}|${(state ?? '').trim().toUpperCase()}`;

/** `scripts/admin/data/zip-cities.json`: the same counts, kept. By ZIP, by "sharpsburg|GA". */
export interface ZipCities {
  computedAt: string;
  months: number;
  zips: Record<string, Record<string, number>>;
  /** The census's people in each, and the release that counted them. */
  people: Record<string, number>;
  release: string;
}

/** The ZIPs whose sales name a city (`MIN_SHARE` and up), the one that names it most often first. PURE. */
export function zipsOf(file: ZipCities, city: { name: string; state: string }): string[] {
  const key = cityKey(city.name, city.state);
  return Object.entries(file.zips)
    .flatMap(([zip, byCity]) => {
      const mine = byCity[key] ?? 0;
      const total = Object.values(byCity).reduce((n, c) => n + c, 0);
      return mine > 0 && mine / total >= MIN_SHARE ? [{ zip, mine }] : [];
    })
    .sort((a, b) => b.mine - a.mine)
    .map(({ zip }) => zip);
}

/** The kept counts as `peopleByCity` reads them. PURE. */
export const zipCounts = (file: ZipCities): Map<string, Map<string, number>> =>
  new Map(Object.entries(file.zips).map(([zip, byCity]) => [zip, new Map(Object.entries(byCity))]));

/** For each five-digit ZIP, how many sales name each city. */
export function zipCityCounts(rows: readonly AddressRow[]): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const zip = (row.PostalCode ?? '').trim().slice(0, 5);
    if (!/^\d{5}$/.test(zip) || !row.City) continue;
    const key = cityKey(row.City, row.StateOrProvince);
    const counts = out.get(zip) ?? new Map<string, number>();
    counts.set(key, (counts.get(key) ?? 0) + 1);
    out.set(zip, counts);
  }
  return out;
}

/**
 * Each city's people: every ZIP whose sales name it, at that ZIP's census
 * count times the city's share of its sales (`MIN_SHARE` and up). A city no
 * sale names is left out.
 */
export function peopleByCity(
  counts: ReadonlyMap<string, ReadonlyMap<string, number>>,
  zipPeople: ReadonlyMap<string, number>,
  cities: readonly { slug: string; name: string; state: string }[],
): Record<string, { people: number; zips: number }> {
  const wanted = new Map(cities.map((c) => [cityKey(c.name, c.state), c.slug]));
  const out: Record<string, { people: number; zips: number }> = {};
  for (const [zip, byCity] of counts) {
    const people = zipPeople.get(zip);
    if (!people) continue;
    let total = 0;
    for (const n of byCity.values()) total += n;
    for (const [key, n] of byCity) {
      const slug = wanted.get(key);
      const share = n / total;
      if (!slug || share < MIN_SHARE) continue;
      const row = out[slug] ?? { people: 0, zips: 0 };
      row.people += people * share;
      row.zips += 1;
      out[slug] = row;
    }
  }
  for (const row of Object.values(out)) row.people = Math.round(row.people);
  return out;
}
