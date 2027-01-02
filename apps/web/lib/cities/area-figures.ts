/**
 * The four figures of a metro area's card (phase1461): what a home is listed
 * for, how long the drive to work is, how many days a year reach 90°F and how
 * many are wet.
 *
 * The same four for every area, each from one national source read BY CODE —
 * the area's CBSA code, or the weather station of its busiest airport — so
 * Greater Atlanta's figure and Greater Seattle's are worked out the same way
 * and can be held side by side. Nothing here is researched or written by a
 * model:
 *
 *   - median price: Zillow's typical home value, the newest month of the same
 *     public file the page's price line is drawn from (phase1682; Realtor.com's
 *     median listing price on FRED before, which may not be printed without
 *     its leave). Zillow asks to be named with it, and is;
 *   - average commute: the Census Bureau's ACS 1-year survey, the minutes all
 *     workers travel (B08013) over the workers who travel (B08303), from the
 *     files it puts out of each table whole (phase1682: its API asks for a key,
 *     and Census Reporter stops answering after a dozen areas);
 *   - days at 90°F or over, and days with rain or snow: NOAA's 1991–2020
 *     climate normals at the airport's station.
 *
 * They are fetched by hand (`pnpm area:figures`) and kept at
 * `metro_areas.page_data.card`, each with its date and who says it; the feed
 * and the area's page read them from there. A figure a source does not have is
 * left out, never invented: an area's card then carries fewer.
 *
 * BEHIND THE FIGURES (phase1467): what the area's page opens from each, kept
 * with the card and fetched by the same script — the same three sources, one
 * step finer, so it is nothing the area's Facts say:
 *
 *   - the same price of each COUNTY of the area, from Zillow's county file,
 *     dearest first;
 *   - the mean travel time to work of each county the ACS 1-year covers (a
 *     county of 65,000 people or more), from the same files, longest first;
 *   - the airport station's twelve MONTHS: the normal high, low and days with
 *     rain or snow.
 *
 * `metro_areas.counties` holds each county's five-digit FIPS code; its name is
 * the Census Bureau's, read from its map (TIGERweb).
 */
import type { AreaDetailDTO } from '@percho/shared/area';
import { PRICE_LABEL } from '@percho/shared/community-profile';
import type { GlanceCell } from '@percho/shared/glance';
import { usdShort } from '@percho/shared/money';
import { z } from 'zod';
import stations from './area-weather-stations.json';
import { csvCells, metroKey } from './home-values';
import { STATE_FIPS } from './state-fips';

const figureSchema = z.object({
  value: z.number().finite().nonnegative(),
  /** The figure's date as its source gives it: a month's first day, a year, or a span of years. */
  asOf: z.string().min(1),
  /** Who says it, as a reader is told: "Zillow, November 2026". */
  source: z.string().min(1),
});

const sourced = { asOf: z.string().min(1), source: z.string().min(1) };

/** Each county's median price, dearest first. */
const countyPricesSchema = z.object({
  rows: z
    .array(z.object({ name: z.string().min(1), value: z.number().finite().positive() }))
    .min(1),
  ...sourced,
});
/** Each county's mean travel time to work, longest first. */
const countyCommutesSchema = z.object({
  rows: z
    .array(z.object({ name: z.string().min(1), minutes: z.number().finite().positive() }))
    .min(1),
  ...sourced,
});
/** The station's twelve months, January first. Temperatures in °F: a low may be below zero. */
const monthsSchema = z.object({
  rows: z
    .array(
      z.object({
        month: z.number().int().min(1).max(12),
        high: z.number().finite(),
        low: z.number().finite(),
        wetDays: z.number().finite().nonnegative(),
      }),
    )
    .length(12),
  ...sourced,
});

/** `metro_areas.page_data.card`. */
export const areaCardSchema = z.object({
  /** Median price, dollars. */
  price: figureSchema.optional(),
  /** Mean travel time to work, minutes. */
  commute: figureSchema.optional(),
  /** Days a year with a high of 90°F or over. */
  hotDays: figureSchema.optional(),
  /** Days a year with a hundredth of an inch of rain or snow, or more. */
  wetDays: figureSchema.optional(),
  // What the page opens from a figure (phase1467). A card stored before these
  // has none, and one that cannot be read is left off: the card's four figures
  // are never lost to it.
  priceByCounty: countyPricesSchema.optional().catch(undefined),
  commuteByCounty: countyCommutesSchema.optional().catch(undefined),
  months: monthsSchema.optional().catch(undefined),
  /**
   * The names of the area's counties, all of them (phase1523): what says which
   * of Percho's cities are in the area (`areaCitySlugs`, `area-detail.ts`) —
   * `metro_areas.counties` has their codes alone, and a city's row a name.
   */
  counties: z.array(z.string().min(1)).optional().catch(undefined),
});
export type AreaCardFigures = z.infer<typeof areaCardSchema>;
type AreaFigure = z.infer<typeof figureSchema>;

/**
 * The station of each area's main airport, by CBSA code — where NOAA's normals
 * are read: all 107 areas' since phase1682, each tried for every figure the
 * page needs. An area not in the file gets no weather until its station is
 * added.
 */
const AREA_WEATHER_STATION: Readonly<Record<string, { station: string }>> = stations;

/** The card kept in an area's `page_data`; null when none is, or it holds no figure. PURE. */
export function readAreaCard(pageData: unknown): AreaCardFigures | null {
  const card = (pageData as { card?: unknown } | null)?.card;
  const parsed = areaCardSchema.safeParse(card);
  if (!parsed.success) return null;
  return areaFigureCells(parsed.data).length > 0 ? parsed.data : null;
}

/**
 * The card's figures as the phone prints them, in the card's order, each with
 * who says it. The first is labelled as every card's price is (owner
 * 2026-12-29: 「挂牌价中位 - 统一用median price」). PURE.
 */
export function areaFigureCells(card: AreaCardFigures): Array<GlanceCell & { source: string }> {
  const days = (f: AreaFigure | undefined, label: string) =>
    f ? [{ value: String(Math.round(f.value)), label, source: f.source }] : [];
  return [
    ...(card.price
      ? [
          {
            value: usdShort(card.price.value),
            label: PRICE_LABEL,
            topic: 'cost' as const,
            source: card.price.source,
          },
        ]
      : []),
    ...(card.commute
      ? [
          {
            value: `${Math.round(card.commute.value)} min`,
            label: 'avg commute',
            topic: 'convenience' as const,
            source: card.commute.source,
          },
        ]
      : []),
    ...days(card.hotDays, 'days at 90°F'),
    ...days(card.wetDays, 'wet days a year'),
  ];
}

// ─── reading each source's answer ───────────────────────────────────────────

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** A source's number: finite and not negative (the Census and NOAA mark a missing value with a large negative). */
function figureOf(raw: unknown): number | null {
  const text = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw.trim() : '';
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  return Number(text);
}

/** Zillow's values for the newest month of its file: an area by `metroKey`, a county by its FIPS code. */
export type HomeValues = ReadonlyMap<string, AreaFigure>;

/**
 * The newest month of one of Zillow's public files (`Metro_zhvi…`,
 * `County_zhvi…`): a row a place, a column a month. A place with no value for
 * that month is left out: a line that stopped is not what homes cost now.
 * PURE.
 */
export function zillowValues(csv: string): HomeValues {
  const [first = '', ...lines] = csv.split(/\r?\n/);
  const header = csvCells(first);
  const newest = header.at(-1) ?? '';
  const at = /^(\d{4})-(\d{2})-\d{2}$/.exec(newest);
  const month = at ? MONTHS[Number(at[2]) - 1] : undefined;
  if (!at || !month) throw new Error("Zillow's file has no months");
  const source = `Zillow, ${month} ${at[1]}`;
  const column = (name: string) => header.indexOf(name);
  const [name, state, county] = ['RegionName', 'StateCodeFIPS', 'MunicipalCodeFIPS'].map(column);
  return new Map(
    lines.flatMap((line) => {
      const cells = csvCells(line);
      const value = figureOf(cells[header.length - 1]);
      const key =
        county === -1
          ? metroKey(cells[name ?? -1] ?? '')
          : `${cells[state ?? -1]?.padStart(2, '0')}${cells[county ?? -1]?.padStart(3, '0')}`;
      return value && key
        ? [[key, { value: Math.round(value), asOf: newest, source }] as const]
        : [];
    }),
  );
}

/** A figure of the survey's, by `areaGeo` and `countyGeo`: mean minutes to work, or what homes are worth. */
export type Commutes = ReadonlyMap<string, AreaFigure>;
const areaGeo = (cbsa: string) => `31:${cbsa}`;
const countyGeo = (fips: string) => `05:${fips}`;

/** The estimate of every metro area and county in one of the survey's tables, a row a place. */
const surveyed = (table: string) =>
  new Map(
    table.split(/\r?\n/).flatMap((line) => {
      const [id = '', estimate] = line.split('|', 2);
      const place = /^(31|05)0[0-9A-Z]{4}US(\d{5})$/.exec(id);
      const value = figureOf(estimate);
      return place && value ? [[`${place[1]}:${place[2]}`, value] as const] : [];
    }),
  );
const acsSaid = (year: number) => ({
  asOf: String(year),
  source: `U.S. Census Bureau, ACS ${year}`,
});

/** What the middle home is worth, as its owners say: for the area Zillow has no row of (phase1690). PURE. */
export const acsHomeValues = (values: string, year: number): Commutes =>
  new Map([...surveyed(values)].map(([geo, value]) => [geo, { value, ...acsSaid(year) }]));

/**
 * The mean travel time to work of every metro area and county of an ACS 1-year
 * survey, from its two tables as the Bureau puts them out (`GEO_ID|B08013_E001
 * |…`): the minutes all workers travel over the workers who travel. PURE.
 */
export function acsCommutes(minutes: string, workers: string, year: number): Commutes {
  const travelling = surveyed(workers);
  return new Map(
    [...surveyed(minutes)].flatMap(([geo, sum]) => {
      const people = travelling.get(geo);
      if (!people) return [];
      const value = Math.round((sum / people) * 10) / 10;
      return [[geo, { value, ...acsSaid(year) }] as const];
    }),
  );
}

/**
 * A station's annual normals from NOAA's answer — one object, its numbers
 * padded strings: the days at 90°F or over and the days with precipitation.
 * Each is absent when the station has no such normal. PURE.
 */
export function parseNoaaNormals(json: unknown): Pick<AreaCardFigures, 'hotDays' | 'wetDays'> {
  const row = Array.isArray(json) ? (json[0] as Record<string, unknown> | undefined) : undefined;
  if (!row || typeof row !== 'object') return {};
  const normal = (key: string): AreaFigure | undefined => {
    const value = figureOf(row[key]);
    return value === null
      ? undefined
      : { value, asOf: '1991–2020', source: 'NOAA, 1991–2020 climate normals' };
  };
  const hotDays = normal('ANN-TMAX-AVGNDS-GRTH090');
  const wetDays = normal('ANN-PRCP-AVGNDS-GE001HI');
  return { ...(hotDays ? { hotDays } : {}), ...(wetDays ? { wetDays } : {}) };
}

/** NOAA's temperature normal, which may be below zero; its missing values are large negatives. */
function temperatureOf(raw: unknown): number | null {
  const text = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw.trim() : '';
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  return value > -100 ? value : null;
}

/**
 * A station's twelve monthly normals from NOAA's answer — a row a month,
 * `DATE` the month's number: the normal high and low in °F and the days with
 * a hundredth of an inch of rain or snow, or more. Nothing unless all twelve
 * months are whole: a year with a month missing is not shown as a year. PURE.
 */
export function parseNoaaMonths(json: unknown): AreaCardFigures['months'] {
  if (!Array.isArray(json)) return undefined;
  const rows = (json as Array<Record<string, unknown> | null>).flatMap((row) => {
    const month = Number(row?.DATE);
    const high = temperatureOf(row?.['MLY-TMAX-NORMAL']);
    const low = temperatureOf(row?.['MLY-TMIN-NORMAL']);
    const wetDays = figureOf(row?.['MLY-PRCP-AVGNDS-GE001HI']);
    if (!Number.isInteger(month) || high === null || low === null || wetDays === null) return [];
    return [{ month, high, low, wetDays }];
  });
  rows.sort((a, b) => a.month - b.month);
  if (rows.length !== 12 || rows.some((r, i) => r.month !== i + 1)) return undefined;
  return { rows, asOf: '1991–2020', source: 'NOAA, 1991–2020 climate normals' };
}

/**
 * The counties' names from the Census Bureau's map, by FIPS code. The state is
 * put on ("Bergen County, NJ") only where the counties asked for are in more
 * than one. PURE.
 */
export function parseCountyNames(json: unknown): Map<string, string> {
  const features =
    (json as { features?: Array<{ attributes?: { GEOID?: string; NAME?: string } }> } | null)
      ?.features ?? [];
  const named = features.flatMap(({ attributes: a }) =>
    a?.GEOID && a.NAME ? [[a.GEOID, a.NAME.trim()] as const] : [],
  );
  const state = (fips: string) =>
    Object.keys(STATE_FIPS).find((abbr) => STATE_FIPS[abbr] === fips.slice(0, 2));
  const oneState = new Set(named.map(([fips]) => fips.slice(0, 2))).size <= 1;
  return new Map(
    named.map(([fips, name]) => [fips, oneState ? name : `${name}, ${state(fips) ?? ''}`]),
  );
}

/**
 * The counties' median prices as the page lists them: those of the
 * newest month any of them has — so one line says the month of them all —
 * dearest first. PURE.
 */
export function countyPrices(
  found: ReadonlyArray<{ name: string; figure: AreaFigure }>,
): AreaCardFigures['priceByCounty'] {
  const newest = found.reduce((max, f) => (f.figure.asOf > max ? f.figure.asOf : max), '');
  const rows = found
    .filter((f) => f.figure.asOf === newest && f.figure.value > 0)
    .map((f) => ({ name: f.name, value: f.figure.value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  const source = found.find((f) => f.figure.asOf === newest)?.figure.source;
  return rows.length > 0 && source ? { rows, asOf: newest, source } : undefined;
}

// ─── asking each source ─────────────────────────────────────────────────────

type Fetch = typeof fetch;
/** No source here is slow when it answers; one that hangs is not waited on. */
const TIMEOUT_MS = 30_000;
const COUNTIES =
  'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/1';

async function ask(fetcher: Fetch, url: string): Promise<Response | null> {
  try {
    const res = await fetcher(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'User-Agent': 'Percho/1.0 (+https://percho.co)' },
    });
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

async function jsonOf(res: Response | null): Promise<unknown> {
  if (!res) return null;
  try {
    return await res.json();
  } catch {
    // The Census API answers a year it does not have, or a caller over its limit, with a page.
    return null;
  }
}

export interface AreaFiguresFound {
  card: AreaCardFigures;
  /** What could not be found, in words for whoever ran the script. */
  missing: string[];
}

/**
 * An area's four figures, asked of the three sources. Never throws: a source
 * that does not answer leaves its figure out and a line in `missing`.
 */
export async function fetchAreaFigures(
  area: {
    cbsa_code: string | null;
    /** The Census Bureau's name for it: what its row in Zillow's file is found by. */
    census_name: string | null;
    /** The five-digit FIPS code of each county of the area; without them, nothing by county. */
    counties?: readonly string[] | null;
  },
  /** What is read once for every area: Zillow's two files, and the survey's commutes and home values. */
  tables: { metro: HomeValues; county: HomeValues; commutes: Commutes; surveyed?: Commutes },
  opts: {
    fetcher?: Fetch;
  } = {},
): Promise<AreaFiguresFound> {
  const fetcher = opts.fetcher ?? fetch;
  const cbsa = area.cbsa_code;
  if (!cbsa || !/^\d{5}$/.test(cbsa)) {
    return { card: {}, missing: ['every figure: the area has no CBSA code'] };
  }
  const missing: string[] = [];

  const price =
    tables.metro.get(metroKey(area.census_name ?? '') ?? '') ?? tables.surveyed?.get(areaGeo(cbsa));
  if (!price)
    missing.push(`median price: neither Zillow nor the survey has a row for ${area.census_name}`);

  const commute = tables.commutes.get(areaGeo(cbsa));
  if (!commute) missing.push(`avg commute: the survey has no row for ${cbsa}`);

  const station = AREA_WEATHER_STATION[cbsa]?.station;
  let normals: Pick<AreaCardFigures, 'hotDays' | 'wetDays'> = {};
  if (!station) {
    missing.push(
      `days at 90°F and wet days: no weather station is listed for ${cbsa} (area-weather-stations.json)`,
    );
  } else {
    const res = await ask(
      fetcher,
      `https://www.ncei.noaa.gov/access/services/data/v1?dataset=normals-annualseasonal-1991-2020&stations=${station}&dataTypes=ANN-TMAX-AVGNDS-GRTH090,ANN-PRCP-AVGNDS-GE001HI&format=json`,
    );
    normals = parseNoaaNormals(await jsonOf(res));
    if (!normals.hotDays) missing.push(`days at 90°F: NOAA has no such normal at ${station}`);
    if (!normals.wetDays) missing.push(`wet days: NOAA has no such normal at ${station}`);
  }

  // ── behind the figures ──
  const counties = (area.counties ?? []).filter((c) => /^\d{5}$/.test(c));
  let months: AreaCardFigures['months'];
  if (station) {
    const res = await ask(
      fetcher,
      `https://www.ncei.noaa.gov/access/services/data/v1?dataset=normals-monthly-1991-2020&stations=${station}&dataTypes=MLY-TMAX-NORMAL,MLY-TMIN-NORMAL,MLY-PRCP-AVGNDS-GE001HI&format=json`,
    );
    months = parseNoaaMonths(await jsonOf(res));
    if (!months) missing.push(`the twelve months: NOAA has no monthly normals at ${station}`);
  }

  let priceByCounty: AreaCardFigures['priceByCounty'];
  let commuteByCounty: AreaCardFigures['commuteByCounty'];
  let countyNames: string[] = [];
  if (counties.length === 0) {
    missing.push('prices and commutes by county: the area has no counties listed');
  } else {
    const names = parseCountyNames(
      await jsonOf(
        await ask(
          fetcher,
          `${COUNTIES}/query?where=${encodeURIComponent(
            `GEOID IN (${counties.map((c) => `'${c}'`).join(',')})`,
          )}&outFields=GEOID,NAME&returnGeometry=false&f=json`,
        ),
      ),
    );
    countyNames = [...names.values()];
    if (names.size === 0) {
      missing.push('prices and commutes by county: the Census Bureau did not name the counties');
    } else {
      priceByCounty = countyPrices(
        counties.flatMap((fips) => {
          const name = names.get(fips);
          const figure = tables.county.get(fips);
          return name && figure ? [{ name, figure }] : [];
        }),
      );
      if (!priceByCounty) missing.push('prices by county: Zillow has a row for none of them');

      const travelled = counties.flatMap((fips) => {
        const name = names.get(fips);
        const figure = tables.commutes.get(countyGeo(fips));
        return name && figure ? [{ name, figure }] : [];
      });
      const [first] = travelled;
      if (first) {
        const { asOf, source } = first.figure;
        commuteByCounty = {
          rows: travelled
            .map((t) => ({ name: t.name, minutes: t.figure.value }))
            .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name)),
          asOf,
          source,
        };
      } else missing.push('commutes by county: the survey covers none of them');
    }
  }

  return {
    card: {
      ...(price ? { price } : {}),
      ...(commute ? { commute } : {}),
      ...normals,
      ...(priceByCounty ? { priceByCounty } : {}),
      ...(commuteByCounty ? { commuteByCounty } : {}),
      ...(months ? { months } : {}),
      ...(countyNames.length > 0 ? { counties: countyNames } : {}),
    },
    missing,
  };
}

/**
 * What the page opens from the card's figures, as the phone is sent it: the
 * rows and who says them, without the dates kept beside them. Undefined for a
 * card that has none of the three. PURE.
 */
export function areaFigureDetail(card: AreaCardFigures): AreaDetailDTO['detail'] {
  const detail: NonNullable<AreaDetailDTO['detail']> = {
    ...(card.priceByCounty
      ? { priceByCounty: { rows: card.priceByCounty.rows, source: card.priceByCounty.source } }
      : {}),
    ...(card.commuteByCounty
      ? {
          commuteByCounty: {
            rows: card.commuteByCounty.rows,
            source: card.commuteByCounty.source,
          },
        }
      : {}),
    ...(card.months ? { months: { rows: card.months.rows, source: card.months.source } } : {}),
  };
  return Object.keys(detail).length > 0 ? detail : undefined;
}
