/**
 * The FMLS market cube — what `/admin/fmls` reads (phase666).
 *
 * Five years of closed residential sales and today's active listings, counted
 * ahead of time by month × city × home type × new/resale × price bin. The file
 * holds counts and sums only: no listing, address or agent is in it, so the
 * page can slice it any way in the browser without the feed's rows ever
 * leaving the Mac that builds it (`scripts/admin/build-fmls-stats.ts`).
 *
 * This module is the shape of that file and the arithmetic over it, shared by
 * the builder (which bins and packs) and the page (which unpacks and sums).
 *
 * A median cannot be summed, so each cell carries its price bin and a median
 * is read off the summed histogram, interpolated inside the bin it falls in.
 * With $25K bins below $1M that lands within about 1% of the true median
 * (checked on the 12 months to 2026-11: $402K against $400K).
 */

import type { FmlsStats } from '../zod/fmls-stats';

export const STATS_VERSION = 1;
/** Where the built file lives. Private; see the bucket's migration. */
export const FMLS_STATS_BUCKET = 'fmls-stats';
export const FMLS_STATS_PATH = 'stats.json';
export const MONTH_COUNT = 60;
/** Share of the sale price assumed to be paid in commission, both sides. */
export const COMMISSION_RATE = 0.05;
export const HOME_TYPES = ['Single family', 'Townhouse', 'Condo'] as const;
export const CONDITIONS = ['Resale', 'New construction'] as const;

/**
 * Lower edge of each price bin, in $K: $25K steps to $1M, $50K steps to $2M,
 * then $2.5M, $3M, $4M and $5M-and-up. The last bin has no upper edge.
 */
export const PRICE_EDGES_K: readonly number[] = [
  ...Array.from({ length: 41 }, (_, i) => i * 25),
  ...Array.from({ length: 20 }, (_, i) => 1050 + i * 50),
  2500,
  3000,
  4000,
  5000,
];

/** The price filter's choices, each a run of bins. `hiK: null` is open-ended. */
export const PRICE_BANDS: readonly { label: string; loK: number; hiK: number | null }[] = [
  { label: 'Any price', loK: 0, hiK: null },
  { label: 'Under $300K', loK: 0, hiK: 300 },
  { label: '$300–500K', loK: 300, hiK: 500 },
  { label: '$500–750K', loK: 500, hiK: 750 },
  { label: '$750K–1M', loK: 750, hiK: 1000 },
  { label: '$1–2M', loK: 1000, hiK: 2000 },
  { label: '$2M and up', loK: 2000, hiK: null },
];

const BINS = PRICE_EDGES_K.length;

export function priceBin(price: number): number {
  const k = price / 1000;
  let lo = 0;
  let hi = BINS - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((PRICE_EDGES_K[mid] ?? Number.POSITIVE_INFINITY) <= k) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function homeTypeIndex(subType: string | null | undefined): number {
  if (subType === 'Townhouse') return 1;
  if (subType === 'Condominium') return 2;
  return 0;
}

/** The `MONTH_COUNT` months ending at `lastMonth` (`YYYY-MM`), oldest first. */
export function monthsEnding(lastMonth: string): string[] {
  const [y, m] = lastMonth.split('-').map(Number);
  if (!y || !m) throw new Error(`not a month: ${lastMonth}`);
  const end = y * 12 + (m - 1);
  return Array.from({ length: MONTH_COUNT }, (_, i) => {
    const t = end - (MONTH_COUNT - 1) + i;
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
  });
}

export interface Cell {
  month: number;
  place: number;
  isNew: number;
  type: number;
  bin: number;
}

/** `month` is 0 for an active cell, which has none. */
export function packKey(c: Cell, placeCount: number): number {
  return (((c.month * placeCount + c.place) * 2 + c.isNew) * 3 + c.type) * BINS + c.bin;
}

export function unpackKey(key: number, placeCount: number): Cell {
  let x = key;
  const bin = x % BINS;
  x = (x - bin) / BINS;
  const type = x % 3;
  x = (x - type) / 3;
  const isNew = x % 2;
  x = (x - isNew) / 2;
  const place = x % placeCount;
  return { month: (x - place) / placeCount, place, isNew, type, bin };
}

/** The cube laid out in columns, one entry per cell. */
export interface Cube {
  size: number;
  month: Uint8Array;
  place: Uint16Array;
  isNew: Uint8Array;
  type: Uint8Array;
  bin: Uint8Array;
  sales: Uint32Array;
  volumeK: Float64Array;
  listK: Float64Array;
  days: Float64Array;
  placeCounty: Uint16Array;
  active: {
    place: Uint16Array;
    isNew: Uint8Array;
    type: Uint8Array;
    bin: Uint8Array;
    count: Uint32Array;
  };
}

export function decodeCube(stats: FmlsStats): Cube {
  const size = stats.keys.length;
  const placeCount = stats.places.length;
  const cube: Cube = {
    size,
    month: new Uint8Array(size),
    place: new Uint16Array(size),
    isNew: new Uint8Array(size),
    type: new Uint8Array(size),
    bin: new Uint8Array(size),
    sales: Uint32Array.from(stats.sales),
    volumeK: Float64Array.from(stats.volumeK),
    listK: Float64Array.from(stats.listK),
    days: Float64Array.from(stats.days),
    placeCounty: Uint16Array.from(stats.places.map((p) => p.county)),
    active: {
      place: new Uint16Array(stats.activeKeys.length),
      isNew: new Uint8Array(stats.activeKeys.length),
      type: new Uint8Array(stats.activeKeys.length),
      bin: new Uint8Array(stats.activeKeys.length),
      count: Uint32Array.from(stats.activeCounts),
    },
  };
  let key = 0;
  stats.keys.forEach((delta, i) => {
    key += delta;
    const c = unpackKey(key, placeCount);
    cube.month[i] = c.month;
    cube.place[i] = c.place;
    cube.isNew[i] = c.isNew;
    cube.type[i] = c.type;
    cube.bin[i] = c.bin;
  });
  stats.activeKeys.forEach((k, i) => {
    const c = unpackKey(k, placeCount);
    cube.active.place[i] = c.place;
    cube.active.isNew[i] = c.isNew;
    cube.active.type[i] = c.type;
    cube.active.bin[i] = c.bin;
  });
  return cube;
}

/** A sum over some cells. */
export interface Agg {
  sales: number;
  volumeK: number;
  listK: number;
  days: number;
  hist: Uint32Array;
}

export function emptyAgg(): Agg {
  return { sales: 0, volumeK: 0, listK: 0, days: 0, hist: new Uint32Array(BINS) };
}

/** Median sale price in dollars, read off the histogram; null with no sales. */
export function medianPrice(agg: Agg): number | null {
  if (agg.sales === 0) return null;
  const half = agg.sales / 2;
  let below = 0;
  for (let b = 0; b < BINS; b++) {
    const inBin = agg.hist[b] ?? 0;
    if (inBin > 0 && below + inBin >= half) {
      const lo = PRICE_EDGES_K[b] ?? 0;
      const hi = PRICE_EDGES_K[b + 1] ?? lo * 1.4;
      return (lo + ((half - below) / inBin) * (hi - lo)) * 1000;
    }
    below += inBin;
  }
  return null;
}

export function saleToList(agg: Agg): number | null {
  return agg.listK > 0 ? agg.volumeK / agg.listK : null;
}

export function averageDays(agg: Agg): number | null {
  return agg.sales > 0 ? agg.days / agg.sales : null;
}

/** `-1` means "all" for every field but `months` and `band` (0 = any price). */
export interface Filters {
  /** How many trailing months the figures cover: 12, 24 or 60. */
  months: number;
  county: number;
  place: number;
  type: number;
  isNew: number;
  band: number;
}

export type Dimension = 'county' | 'place' | 'band' | 'type' | 'isNew';

export interface Slice {
  /** Every month of the five years, for the trend. */
  byMonth: Agg[];
  /** The trailing `months`. */
  current: Agg;
  /** The same span just before it; null when five years do not hold one. */
  previous: Agg | null;
  /**
   * The trailing `months` split along each dimension. A split ignores the
   * filter on its own dimension — filtered to Fulton, "by county" still shows
   * every county — so it can be used to pick another value.
   */
  by: Record<Dimension, Map<number, Agg>>;
  active: number;
  /** Sales in the last 12 months, whatever `months` is — for months of supply. */
  lastYearSales: number;
}

function bandBins(band: number): [number, number] {
  const b = PRICE_BANDS[band] ?? PRICE_BANDS[0];
  if (!b) return [0, BINS];
  const lo = PRICE_EDGES_K.indexOf(b.loK);
  const hi = b.hiK === null ? BINS : PRICE_EDGES_K.indexOf(b.hiK);
  return [Math.max(0, lo), hi < 0 ? BINS : hi];
}

/** Which price band (1-based index into PRICE_BANDS) a bin belongs to. */
export function bandOfBin(bin: number): number {
  for (let i = 1; i < PRICE_BANDS.length; i++) {
    const [lo, hi] = bandBins(i);
    if (bin >= lo && bin < hi) return i;
  }
  return PRICE_BANDS.length - 1;
}

export function sliceCube(cube: Cube, f: Filters): Slice {
  const [binLo, binHi] = bandBins(f.band);
  const from = MONTH_COUNT - f.months;
  const prevFrom = from - f.months;
  const byMonth = Array.from({ length: MONTH_COUNT }, emptyAgg);
  const current = emptyAgg();
  const previous = prevFrom >= 0 ? emptyAgg() : null;
  const by: Slice['by'] = {
    county: new Map(),
    place: new Map(),
    band: new Map(),
    type: new Map(),
    isNew: new Map(),
  };
  const bandLookup = Uint8Array.from({ length: BINS }, (_, b) => bandOfBin(b));

  const add = (a: Agg, i: number, bin: number) => {
    const n = cube.sales[i] ?? 0;
    a.sales += n;
    a.volumeK += cube.volumeK[i] ?? 0;
    a.listK += cube.listK[i] ?? 0;
    a.days += cube.days[i] ?? 0;
    a.hist[bin] = (a.hist[bin] ?? 0) + n;
  };
  const group = (m: Map<number, Agg>, k: number): Agg => {
    let a = m.get(k);
    if (!a) {
      a = emptyAgg();
      m.set(k, a);
    }
    return a;
  };

  for (let i = 0; i < cube.size; i++) {
    const place = cube.place[i] ?? 0;
    const county = cube.placeCounty[place] ?? 0;
    const month = cube.month[i] ?? 0;
    const type = cube.type[i] ?? 0;
    const isNew = cube.isNew[i] ?? 0;
    const bin = cube.bin[i] ?? 0;
    const okCounty = f.county < 0 || county === f.county;
    const okPlace = f.place < 0 || place === f.place;
    const okType = f.type < 0 || type === f.type;
    const okNew = f.isNew < 0 || isNew === f.isNew;
    const okBand = bin >= binLo && bin < binHi;

    if (okCounty && okPlace && okType && okNew && okBand) {
      const m = byMonth[month];
      if (m) add(m, i, bin);
      if (month >= from) add(current, i, bin);
      else if (previous && month >= prevFrom) add(previous, i, bin);
    }
    if (month < from) continue;
    if (okType && okNew && okBand) add(group(by.county, county), i, bin);
    if (okCounty && okType && okNew && okBand) add(group(by.place, place), i, bin);
    if (okCounty && okPlace && okType && okNew) add(group(by.band, bandLookup[bin] ?? 0), i, bin);
    if (okCounty && okPlace && okNew && okBand) add(group(by.type, type), i, bin);
    if (okCounty && okPlace && okType && okBand) add(group(by.isNew, isNew), i, bin);
  }

  let active = 0;
  const a = cube.active;
  for (let i = 0; i < a.count.length; i++) {
    const place = a.place[i] ?? 0;
    const bin = a.bin[i] ?? 0;
    if (
      (f.county < 0 || cube.placeCounty[place] === f.county) &&
      (f.place < 0 || place === f.place) &&
      (f.type < 0 || a.type[i] === f.type) &&
      (f.isNew < 0 || a.isNew[i] === f.isNew) &&
      bin >= binLo &&
      bin < binHi
    ) {
      active += a.count[i] ?? 0;
    }
  }

  const lastYearSales = byMonth.slice(MONTH_COUNT - 12).reduce((s, m) => s + m.sales, 0);
  return { byMonth, current, previous, by, active, lastYearSales };
}
