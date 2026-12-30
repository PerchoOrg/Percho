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
 *   - median listing price: Realtor.com's monthly series, as FRED publishes it
 *     (`MEDLISPRI<cbsa>`), the newest month;
 *   - average commute: the Census Bureau's ACS 1-year subject table S0801,
 *     mean travel time to work, the newest year that answers — or, where the
 *     Bureau's API asks for a key, the same mean from Census Reporter's copy
 *     of the same survey's tables;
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
 *   - the median listing price of each COUNTY of the area (`MEDLISPRI<county
 *     FIPS>` on FRED), the counties of the newest month, dearest first;
 *   - the mean travel time to work of each county the ACS 1-year covers (a
 *     county of 65,000 people or more), from Census Reporter's copy of B08013
 *     and B08303, longest first;
 *   - the airport station's twelve MONTHS: the normal high, low and days with
 *     rain or snow.
 *
 * `metro_areas.counties` holds each county's five-digit FIPS code; its name is
 * the Census Bureau's, read from Census Reporter.
 */
import type { AreaDetailDTO } from '@percho/shared/area';
import { PRICE_LABEL } from '@percho/shared/community-profile';
import type { GlanceCell } from '@percho/shared/glance';
import { usdShort } from '@percho/shared/money';
import { z } from 'zod';

const figureSchema = z.object({
  value: z.number().finite().nonnegative(),
  /** The figure's date as its source gives it: a month's first day, a year, or a span of years. */
  asOf: z.string().min(1),
  /** Who says it, as a reader is told: "Realtor.com, November 2026". */
  source: z.string().min(1),
});

const sourced = { asOf: z.string().min(1), source: z.string().min(1) };

/** Each county's median listing price, dearest first. */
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
  /** Median listing price, dollars. */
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
 * The station of each area's busiest airport, by CBSA code — where NOAA's
 * normals are read. An area not listed here gets no weather figures until its
 * station is added.
 */
export const AREA_WEATHER_STATION: Readonly<Record<string, string>> = {
  // Hartsfield-Jackson Atlanta International.
  '12060': 'USW00013874',
  // Seattle-Tacoma International.
  '42660': 'USW00024233',
};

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

/**
 * The newest month of a FRED series that has a value, from its CSV
 * (`observation_date,<SERIES>` then a row a month; a month FRED has no value
 * for is "." or empty). Null for anything else — FRED answers an unknown
 * series with a page of HTML. PURE.
 */
export function parseFredSeries(csv: string): AreaFigure | null {
  const rows = csv.trim().split(/\r?\n/);
  if (!/^(observation_date|DATE),/i.test(rows[0] ?? '')) return null;
  for (const row of rows.slice(1).reverse()) {
    const [date, raw] = row.split(',');
    const value = figureOf(raw);
    const at = /^(\d{4})-(\d{2})-\d{2}$/.exec(date ?? '');
    const month = at ? MONTHS[Number(at[2]) - 1] : undefined;
    if (value === null || !at || !month || !date) continue;
    return { value, asOf: date, source: `Realtor.com, ${month} ${at[1]}` };
  }
  return null;
}

/**
 * The mean travel time to work, in minutes, from the Census API's answer: a
 * header row and one row for the area. Null when the variable is not in it or
 * has no value. PURE.
 */
export function parseAcsCommute(json: unknown, year: number): AreaFigure | null {
  if (!Array.isArray(json) || !Array.isArray(json[0]) || !Array.isArray(json[1])) return null;
  const at = json[0].indexOf('S0801_C01_046E');
  const value = at < 0 ? null : figureOf(json[1][at]);
  // A metro area's mean commute is tens of minutes; nothing is a missing value's zero.
  if (value === null || value <= 0) return null;
  return { value, asOf: String(year), source: `U.S. Census Bureau, ACS ${year}` };
}

/**
 * The same mean from Census Reporter's copy of the ACS 1-year tables, for when
 * the Census Bureau's own API will not answer without a key (it sends an
 * address past its daily allowance to a page asking for one — this Mac's, on
 * 2026-12-29): the minutes all workers travel (B08013) over the workers who
 * travel (B08303), which is how S0801's mean is made. PURE.
 */
export function parseReporterCommute(json: unknown, cbsa: string): AreaFigure | null {
  const body = json as {
    release?: { years?: unknown };
    data?: Record<string, Record<string, { estimate?: Record<string, unknown> }>>;
  } | null;
  const row = body?.data?.[`31000US${cbsa}`];
  const minutes = figureOf(row?.B08013?.estimate?.B08013001);
  const workers = figureOf(row?.B08303?.estimate?.B08303001);
  const year = typeof body?.release?.years === 'string' ? body.release.years : '';
  if (minutes === null || workers === null || workers <= 0 || !/^\d{4}$/.test(year)) return null;
  return {
    value: Math.round((minutes / workers) * 10) / 10,
    asOf: year,
    source: `U.S. Census Bureau, ACS ${year}`,
  };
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

/** A county as Census Reporter names it: "05000US13121". */
const countyGeo = (fips: string) => `05000US${fips}`;

/**
 * The counties' names from any answer of Census Reporter's (`geography`), by
 * FIPS code. The state is left on ("Bergen County, NJ") only where the
 * counties asked for are in more than one. PURE.
 */
export function parseReporterCountyNames(json: unknown): Map<string, string> {
  const geography = (json as { geography?: Record<string, { name?: unknown }> } | null)?.geography;
  const named = Object.entries(geography ?? {}).flatMap(([geo, g]) => {
    const fips = /^05000US(\d{5})$/.exec(geo)?.[1];
    return fips && typeof g?.name === 'string' && g.name.trim()
      ? [[fips, g.name.trim()] as const]
      : [];
  });
  const oneState = new Set(named.map(([fips]) => fips.slice(0, 2))).size <= 1;
  return new Map(
    named.map(([fips, name]) => [fips, oneState ? name.replace(/,\s*[A-Z]{2}$/, '') : name]),
  );
}

/**
 * The counties Census Reporter says a release does not have, from its refusal
 * ("The ACS 2024 1-year release doesn't include GeoID(s) 05000US13085,…") —
 * the 1-year survey leaves out a county of fewer than 65,000 people. PURE.
 */
export function reporterLeftOut(json: unknown): string[] {
  const error = (json as { error?: unknown } | null)?.error;
  if (typeof error !== 'string' || !/include GeoID/i.test(error)) return [];
  return [...error.matchAll(/05000US(\d{5})/g)].flatMap((m) => (m[1] ? [m[1]] : []));
}

/**
 * Each county's mean travel time to work from Census Reporter's answer for an
 * ACS 1-year release — minutes travelled (B08013) over the workers who travel
 * (B08303), as the area's own is made — longest first. Nothing from a release
 * of another kind: the 5-year figure is another survey's, not this one's.
 * PURE.
 */
export function parseReporterCountyCommutes(
  json: unknown,
  names: ReadonlyMap<string, string>,
): AreaCardFigures['commuteByCounty'] {
  const body = json as {
    release?: { id?: unknown; years?: unknown };
    data?: Record<string, Record<string, { estimate?: Record<string, unknown> }>>;
  } | null;
  const year = typeof body?.release?.years === 'string' ? body.release.years : '';
  if (!/_1yr$/.test(String(body?.release?.id ?? '')) || !/^\d{4}$/.test(year)) return undefined;
  const rows = Object.entries(body?.data ?? {}).flatMap(([geo, tables]) => {
    const name = names.get(/^05000US(\d{5})$/.exec(geo)?.[1] ?? '');
    const minutes = figureOf(tables?.B08013?.estimate?.B08013001);
    const workers = figureOf(tables?.B08303?.estimate?.B08303001);
    if (!name || minutes === null || workers === null || workers <= 0 || minutes <= 0) return [];
    return [{ name, minutes: Math.round((minutes / workers) * 10) / 10 }];
  });
  if (rows.length === 0) return undefined;
  rows.sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
  return { rows, asOf: year, source: `U.S. Census Bureau, ACS ${year}` };
}

/**
 * The counties' median listing prices as the page lists them: those of the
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
/** How many years back the commute is looked for: the newest ACS year is out the September after it. */
const ACS_YEARS_BACK = 4;

async function ask(fetcher: Fetch, url: string): Promise<Response | null> {
  try {
    const res = await fetcher(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      // Census Reporter refuses a caller that does not say who it is.
      headers: { 'User-Agent': 'Percho/1.0 (+https://percho.co)' },
    });
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

/** An answer whatever its status: Census Reporter says which counties a release lacks in a 400. */
async function askAnyStatus(fetcher: Fetch, url: string): Promise<Response | null> {
  try {
    return await fetcher(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'User-Agent': 'Percho/1.0 (+https://percho.co)' },
    });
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
    /** The five-digit FIPS code of each county of the area; without them, nothing by county. */
    counties?: readonly string[] | null;
  },
  opts: {
    fetcher?: Fetch;
    thisYear?: number;
    /**
     * A Census API key. The API answers a few hundred keyless calls a day
     * from one address and sends every one after that to a page that asks for
     * a key; with one it answers.
     */
    censusKey?: string;
  } = {},
): Promise<AreaFiguresFound> {
  const fetcher = opts.fetcher ?? fetch;
  const cbsa = area.cbsa_code;
  if (!cbsa || !/^\d{5}$/.test(cbsa)) {
    return { card: {}, missing: ['every figure: the area has no CBSA code'] };
  }
  const missing: string[] = [];

  const fred = await ask(
    fetcher,
    `https://fred.stlouisfed.org/graph/fredgraph.csv?id=MEDLISPRI${cbsa}`,
  );
  const price = fred ? parseFredSeries(await fred.text()) : null;
  if (!price) missing.push(`median price: FRED has no series MEDLISPRI${cbsa}`);

  const thisYear = opts.thisYear ?? new Date().getUTCFullYear();
  let commute: AreaFigure | null = null;
  for (let year = thisYear - 1; !commute && year >= thisYear - ACS_YEARS_BACK; year--) {
    const res = await ask(
      fetcher,
      `https://api.census.gov/data/${year}/acs/acs1/subject?get=NAME,S0801_C01_046E&for=metropolitan%20statistical%20area/micropolitan%20statistical%20area:${cbsa}${
        opts.censusKey ? `&key=${encodeURIComponent(opts.censusKey)}` : ''
      }`,
    );
    commute = parseAcsCommute(await jsonOf(res), year);
  }
  if (!commute) {
    const res = await ask(
      fetcher,
      `https://api.censusreporter.org/1.0/data/show/latest?table_ids=B08013,B08303&geo_ids=31000US${cbsa}`,
    );
    commute = parseReporterCommute(await jsonOf(res), cbsa);
  }
  if (!commute) {
    missing.push(
      `avg commute: neither the Census API (S0801, ${thisYear - ACS_YEARS_BACK}–${thisYear - 1}) nor Census Reporter (B08013 / B08303) answered for ${cbsa}`,
    );
  }

  const station = AREA_WEATHER_STATION[cbsa];
  let normals: Pick<AreaCardFigures, 'hotDays' | 'wetDays'> = {};
  if (!station) {
    missing.push(
      `days at 90°F and wet days: no weather station is listed for ${cbsa} (AREA_WEATHER_STATION)`,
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
    const geos = (list: readonly string[]) => list.map(countyGeo).join(',');
    // Any table answers with the counties' names; the population is the smallest.
    const names = parseReporterCountyNames(
      await jsonOf(
        await ask(
          fetcher,
          `https://api.censusreporter.org/1.0/data/show/latest?table_ids=B01003&geo_ids=${geos(counties)}`,
        ),
      ),
    );
    countyNames = [...names.values()];
    if (names.size === 0) {
      missing.push('prices and commutes by county: Census Reporter did not name the counties');
    } else {
      const priced: Array<{ name: string; figure: AreaFigure }> = [];
      for (const fips of counties) {
        const name = names.get(fips);
        if (!name) continue;
        // A county Realtor.com has too few listings in has no series: FRED answers 404.
        const res = await ask(
          fetcher,
          `https://fred.stlouisfed.org/graph/fredgraph.csv?id=MEDLISPRI${fips}`,
        );
        const figure = res ? parseFredSeries(await res.text()) : null;
        if (figure) priced.push({ name, figure });
      }
      priceByCounty = countyPrices(priced);
      if (!priceByCounty) missing.push('prices by county: FRED has a series for none of them');

      for (let year = thisYear - 1; !commuteByCounty && year >= thisYear - ACS_YEARS_BACK; year--) {
        const url = (list: readonly string[]) =>
          `https://api.censusreporter.org/1.0/data/show/acs${year}_1yr?table_ids=B08013,B08303&geo_ids=${geos(list)}`;
        let body = await jsonOf(await askAnyStatus(fetcher, url(counties)));
        const leftOut = new Set(reporterLeftOut(body));
        const covered = counties.filter((c) => !leftOut.has(c));
        // Asked again without the counties the 1-year survey does not cover.
        if (leftOut.size > 0 && covered.length > 0) {
          body = await jsonOf(await askAnyStatus(fetcher, url(covered)));
        }
        commuteByCounty = parseReporterCountyCommutes(body, names);
      }
      if (!commuteByCounty) {
        missing.push(
          `commutes by county: Census Reporter has no ACS 1-year answer (${thisYear - ACS_YEARS_BACK}–${thisYear - 1})`,
        );
      }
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
