/**
 * Zillow's monthly home values as `home_prices` keeps them (phase1596): which
 * of its rows are ours, and one unbroken line from each. PURE — the reading
 * and the writing are `scripts/admin/build-home-prices.ts`.
 *
 * Source: Zillow Research's public files (typical home value, all homes,
 * smoothed and seasonally adjusted, middle tier), a row a place and a column a
 * month since 2000. Zillow asks to be named where the figures are shown.
 */
import { monthNo, monthOf } from '../fmls-stats/sold-line';

export const zipPlace = (zip: string) => `zip:${zip}`;
export const cityPlace = (name: string, state: string) =>
  `city:${state.trim().toLowerCase()}:${name.trim().toLowerCase()}`;
export const areaPlace = (slug: string) => `area:${slug}`;
export const communityPlace = (id: string) => `community:${id}`;
export const US_PLACE = 'us';

/** One CSV line, honouring quoted fields ("Atlanta-Sandy Springs-Roswell, GA"). */
export function csvCells(line: string): string[] {
  if (!line.includes('"')) return line.split(',');
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/**
 * A metro area by its first city and state: Zillow's own file says "Atlanta,
 * GA", its other two "Atlanta-Sandy Springs-Alpharetta, GA" and the Census
 * Bureau now "Atlanta-Sandy Springs-Roswell, GA".
 */
export function metroKey(name: string): string | null {
  const m = /^([^,]+),\s*([A-Z]{2})/.exec(name.trim());
  const first = m?.[1]?.split(/[-–/]/)[0]?.trim().toLowerCase();
  return first && m?.[2] ? `${first}|${m[2]}` : null;
}

export interface ValueLine {
  /** "2000-03" */
  from: string;
  prices: number[];
}

/**
 * A row's months as one line: from its first figure to `through`, whole
 * dollars, a month Zillow left out put halfway between its neighbours. Null
 * for a row with no figure for the newest month: a line that stopped is not
 * what homes cost now.
 */
export function valueLine(
  months: readonly string[],
  values: readonly string[],
  through: string,
): ValueLine | null {
  const known = months.flatMap((month, i) => {
    const v = Number(values[i]);
    return v > 0 && month <= through ? [{ no: monthNo(month), v }] : [];
  });
  const first = known[0];
  const last = known[known.length - 1];
  if (!first || !last || last.no !== monthNo(through) || last.no === first.no) return null;
  const prices: number[] = [];
  known.forEach((p, i) => {
    const before = known[i - 1];
    const gap = before ? p.no - before.no : 1;
    for (let k = 1; k < gap; k++) {
      prices.push(Math.round((before?.v ?? p.v) + ((p.v - (before?.v ?? p.v)) * k) / gap));
    }
    prices.push(Math.round(p.v));
  });
  return { from: monthOf(first.no), prices };
}
