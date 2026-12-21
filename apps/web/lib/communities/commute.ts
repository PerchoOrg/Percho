import { haversineMiles } from '@/lib/geo/distance';
/**
 * A community's drive to each place of work, off-peak and at rush hour
 * (phase1095) — worked out, not asked of a model and not bought per place.
 *
 * Owner, 2026-12-21, on the minutes to a highway on-ramp that Search had
 * offered as a filter: 「对于一个外州的的人 完全是噪音 … 我在意的是堵不堵车
 * 上班时长」. And, asked to measure every community: 不要调用Google.
 *
 * Two things are on hand for free:
 *
 *   · the city pages' drives — Google Routes with its typical traffic, a
 *     Tuesday leaving at 10:00 and at 08:00, from each city's point to the
 *     four places (`lib/cities/drive-times.ts`, phase865): 56 Georgia cities;
 *   · OpenStreetMap's free-flow drive (OSRM) from any point — no traffic.
 *
 * A community's drive is its nearby cities' measured drive, moved by how much
 * longer or shorter its own free-flow drive is than theirs:
 *
 *   minutes = Σ w · (measured_city + f · (freeFlow_community − freeFlow_city)) / Σ w
 *
 * over the two cities nearest the community that were measured to that
 * place, weighted by the inverse of their distance; `f` is fitted per place
 * and per hour over neighbouring cities (≈ 0.9–1.1: a minute more of empty
 * road is about a minute more in traffic, and the traffic itself is the
 * cities' own).
 *
 * Chosen by leave-one-out over the 56 cities (2026-12-21), each city worked
 * out from the OTHER cities as if it were a community — a harder test than
 * a community's, whose nearest measured city is 3.2 mi away at the median
 * against 5.9 mi between cities. Median / 90th-percentile error, minutes,
 * mean over the four places:
 *
 *                                         off-peak     rush
 *   global ratio to free flow             3.8 / 8.7    7.4 / 17.0
 *   linear fit to free flow               2.7 / 6.6    7.0 / 14.8
 *   nearest city, scaled by free flow     1.8 / 5.6    4.0 / 10.4
 *   nearest city + f · difference         1.5 / 5.3    3.3 /  8.5
 *   two nearest, weighted (this)          1.8 / 5.0    2.8 /  8.0
 *
 * Rush matters most — it is what Search filters by — and the two-city
 * reading is best there at both ends.
 *
 * `leaveOneOut` prints this table again on every run of the script.
 *
 * PURE: no I/O. The script (`scripts/admin/import-community-commute.ts`)
 * reads the cities and asks OSRM.
 */
import type { WorkPlace } from '@percho/shared/community-profile';

export interface Drive {
  offPeak: number;
  rush: number;
}

export type Drives = Partial<Record<WorkPlace, Drive>>;

/** Free-flow minutes to each place, as OSRM routes them. */
export type FreeFlow = Partial<Record<WorkPlace, number>>;

export interface Point {
  lat: number;
  lng: number;
}

/** A city measured with traffic, and its own free-flow minutes from the same point. */
export interface MeasuredCity extends Point {
  name: string;
  measured: Drives;
  freeFlow: FreeFlow;
}

/** The names the city pages give the four places (`ANCHORS` in `tour-steps/city-profile.ts`). */
export const ANCHOR_PLACE: Readonly<Record<string, WorkPlace>> = {
  'Downtown Atlanta': 'downtown',
  'Hartsfield-Jackson': 'airport',
  Buckhead: 'buckhead',
  'Perimeter Center': 'perimeter',
};

/** Measured cities this far from a community or further say nothing about it. */
export const NEAR_MAX_MILES = 25;
/** Cities a community's drive is read from. */
export const NEIGHBOURS = 2;
/** A city nearer than this counts as this near, so one on top of a community does not take all the weight. */
const MIN_MILES = 0.5;

type Hour = keyof Drive;
const HOURS: readonly Hour[] = ['offPeak', 'rush'];

/**
 * A city page's `gettingAround` rows read for their measured minutes:
 * "Downtown Atlanta · 33 mi" with `{min, max}` → downtown {offPeak, rush}.
 * Rows without minutes (free-flow only, the census line) are left out.
 */
export function measuredFrom(
  rows: ReadonlyArray<{ label: string; minutes?: { min: number; max: number } | undefined }>,
): Drives {
  const out: Drives = {};
  for (const row of rows) {
    const place = ANCHOR_PLACE[row.label.split(' · ')[0]?.trim() ?? ''];
    if (place && row.minutes) out[place] = { offPeak: row.minutes.min, rush: row.minutes.max };
  }
  return out;
}

/** The measured cities with a figure for `place`, nearest `from` first, within `NEAR_MAX_MILES`. */
function nearestMeasured(
  from: Point,
  cities: readonly MeasuredCity[],
  place: WorkPlace,
  skip?: MeasuredCity,
): MeasuredCity[] {
  return cities
    .filter((c) => c !== skip && c.measured[place] !== undefined && c.freeFlow[place] !== undefined)
    .map((c) => ({ c, miles: haversineMiles(from, c) }))
    .filter((x) => x.miles < NEAR_MAX_MILES)
    .sort((a, b) => a.miles - b.miles)
    .map((x) => x.c);
}

export type Factors = Record<WorkPlace, Record<Hour, number>>;

/**
 * `f` for each place and hour: how many minutes of traffic-time a minute of
 * free-flow difference between two neighbouring cities is worth, fitted
 * through the origin over each measured city and its nearest measured
 * neighbour. 1 when there is nothing to fit.
 */
export function fitFactors(cities: readonly MeasuredCity[], skip?: MeasuredCity): Factors {
  const out = {} as Factors;
  for (const place of Object.values(ANCHOR_PLACE)) {
    out[place] = { offPeak: 1, rush: 1 };
    for (const hour of HOURS) {
      let xy = 0;
      let xx = 0;
      for (const a of cities) {
        if (a === skip) continue;
        const ma = a.measured[place];
        const fa = a.freeFlow[place];
        if (!ma || fa === undefined) continue;
        const b = nearestMeasured(a, cities, place, skip).find((c) => c !== a);
        const mb = b?.measured[place];
        const fb = b?.freeFlow[place];
        if (!mb || fb === undefined) continue;
        const dx = fa - fb;
        xy += dx * (ma[hour] - mb[hour]);
        xx += dx * dx;
      }
      if (xx > 0) out[place][hour] = xy / xx;
    }
  }
  return out;
}

/** The drive from `from` to each place, from its nearest measured cities; a place with none near is left out. */
export function estimate(
  from: Point & { freeFlow: FreeFlow },
  cities: readonly MeasuredCity[],
  factors: Factors,
  options: { neighbours?: number; skip?: MeasuredCity } = {},
): Drives {
  const out: Drives = {};
  for (const place of Object.values(ANCHOR_PLACE)) {
    const own = from.freeFlow[place];
    if (own === undefined) continue;
    const near = nearestMeasured(from, cities, place, options.skip).slice(
      0,
      options.neighbours ?? NEIGHBOURS,
    );
    if (near.length === 0) continue;
    const drive = { offPeak: 0, rush: 0 };
    for (const hour of HOURS) {
      let sum = 0;
      let weights = 0;
      for (const c of near) {
        const w = 1 / Math.max(MIN_MILES, haversineMiles(from, c));
        const measured = c.measured[place]?.[hour] ?? 0;
        sum += w * (measured + factors[place][hour] * (own - (c.freeFlow[place] ?? own)));
        weights += w;
      }
      drive[hour] = sum / weights;
    }
    out[place] = settled(drive, own);
  }
  return out;
}

/**
 * Whole minutes, never under a minute, never much under the empty road (a
 * city's light traffic reads a little under OSRM's free flow, by up to a
 * sixth), and rush never quicker than off-peak.
 */
export function settled(drive: Drive, freeFlow: number): Drive {
  const offPeak = Math.max(1, Math.round(Math.max(drive.offPeak, freeFlow * 0.85)));
  return { offPeak, rush: Math.max(offPeak, Math.round(drive.rush)) };
}

// ─── How good it is ─────────────────────────────────────────────────────────

export type Method = 'ratio' | 'linear' | 'scaled' | 'offset' | 'offset2';

export const METHOD_NAMES: Record<Method, string> = {
  ratio: 'global ratio to free flow',
  linear: 'linear fit to free flow',
  scaled: 'nearest city, scaled by free flow',
  offset: 'nearest city + f · difference',
  offset2: 'two nearest, weighted (used)',
};

function fitThroughOrigin(rows: ReadonlyArray<[number, number]>): number {
  const xy = rows.reduce((s, [x, y]) => s + x * y, 0);
  const xx = rows.reduce((s, [x]) => s + x * x, 0);
  return xx > 0 ? xy / xx : 1;
}

function fitLine(rows: ReadonlyArray<[number, number]>): { a: number; b: number } {
  const n = rows.length;
  const mx = rows.reduce((s, [x]) => s + x, 0) / n;
  const my = rows.reduce((s, [, y]) => s + y, 0) / n;
  const sxx = rows.reduce((s, [x]) => s + (x - mx) ** 2, 0);
  const b = sxx > 0 ? rows.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) / sxx : 0;
  return { a: my - b * mx, b };
}

/** One city's drive to `place` at `hour`, worked out from the others by `method`; null when it cannot be. */
function predict(
  city: MeasuredCity,
  cities: readonly MeasuredCity[],
  place: WorkPlace,
  hour: Hour,
  method: Method,
): number | null {
  const own = city.freeFlow[place];
  if (own === undefined) return null;
  const others = cities.filter(
    (c) => c !== city && c.measured[place] !== undefined && c.freeFlow[place] !== undefined,
  );
  const rows = others.map(
    (c) => [c.freeFlow[place] as number, (c.measured[place] as Drive)[hour]] as [number, number],
  );
  if (rows.length < 2) return null;
  if (method === 'ratio') return fitThroughOrigin(rows) * own;
  if (method === 'linear') {
    const { a, b } = fitLine(rows);
    return a + b * own;
  }
  const near = nearestMeasured(city, cities, place, city);
  const first = near[0];
  if (!first) return null;
  if (method === 'scaled') {
    const ff = first.freeFlow[place] as number;
    return ff > 0 ? ((first.measured[place] as Drive)[hour] * own) / ff : null;
  }
  const factors = fitFactors(cities, city);
  const drive = estimate({ ...city, freeFlow: { [place]: own } }, cities, factors, {
    neighbours: method === 'offset' ? 1 : NEIGHBOURS,
    skip: city,
  })[place];
  return drive ? drive[hour] : null;
}

export interface ErrorRow {
  method: Method;
  hour: Hour;
  /** Absolute error in minutes, the median and the 90th percentile, mean over the places. */
  median: number;
  p90: number;
}

function quantile(sorted: readonly number[], q: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))] ?? 0;
}

/** Each method's error when every measured city is worked out from the rest. */
export function leaveOneOut(cities: readonly MeasuredCity[]): ErrorRow[] {
  const out: ErrorRow[] = [];
  for (const method of Object.keys(METHOD_NAMES) as Method[]) {
    for (const hour of HOURS) {
      const medians: number[] = [];
      const p90s: number[] = [];
      for (const place of Object.values(ANCHOR_PLACE)) {
        const errors = cities
          .filter((c) => c.measured[place] !== undefined)
          .flatMap((c) => {
            const p = predict(c, cities, place, hour, method);
            return p === null ? [] : [Math.abs(p - (c.measured[place] as Drive)[hour])];
          })
          .sort((a, b) => a - b);
        if (errors.length === 0) continue;
        medians.push(quantile(errors, 0.5));
        p90s.push(quantile(errors, 0.9));
      }
      const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);
      out.push({ method, hour, median: mean(medians), p90: mean(p90s) });
    }
  }
  return out;
}
