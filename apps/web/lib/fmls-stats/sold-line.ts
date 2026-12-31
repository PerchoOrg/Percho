/**
 * What homes in one community have sold for, month by month (phase1596): the
 * community's own line in Explore's Price section.
 *
 * Each month's price is the middle of the twelve months up to and with it. A
 * month alone, or a quarter, is a handful of sales and jumps by which house
 * happened to close (Windward by quarters, 2026-12-31). Where a year has fewer
 * than ten sales, more of the year before is taken, a month at a time, until
 * there are ten: a small community's figure on its card is of two years too.
 *
 * A community has a line when ten homes sold in the two years to now. Further
 * back five are enough (owner, 2026-12-30: 「4、5个也是真实的」): asking for ten
 * all the way cut off 1,098 communities that sell a few homes a year.
 */

export interface Sale {
  /** "2026-11" */
  month: string;
  price: number;
}

export interface SoldLine {
  /** "2012-12" */
  from: string;
  prices: number[];
  sales: number[];
}

/** Months a price is the middle of, and how far back it reaches for enough sales. */
const WINDOW = 12;
const REACH = 24;
/** As many as a price takes where it can, and the newest one must. */
const SALES = 10;
/** Fewer homes than this within reach is no middle. */
const MIN_SALES = 5;
/** A line shorter than this has no history to show. */
const MIN_MONTHS = 25;

/** "2026-11" → months since year 0. */
export const monthNo = (month: string): number => {
  const [y = 0, m = 0] = month.split('-').map(Number);
  return y * 12 + m - 1;
};
export const monthOf = (no: number): string =>
  `${Math.floor(no / 12)}-${String((no % 12) + 1).padStart(2, '0')}`;

function middle(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  const hi = s[mid] ?? 0;
  return Math.round(s.length % 2 ? hi : ((s[mid - 1] ?? hi) + hi) / 2);
}

/**
 * The unbroken run of months that ends with `through`, or null where that
 * month has too few sales or the run is short. A gap ends it: a line drawn
 * over one would say what nothing sold for.
 */
export function soldLine(
  sales: readonly Sale[],
  /** The first month the feed's sales are whole from: a price needs eleven more. */
  since: string,
  through: string,
): SoldLine | null {
  const byMonth = new Map<number, number[]>();
  for (const s of sales) {
    const no = monthNo(s.month);
    const list = byMonth.get(no);
    if (list) list.push(s.price);
    else byMonth.set(no, [s.price]);
  }
  const prices: number[] = [];
  const counts: number[] = [];
  const first = monthNo(since) + WINDOW - 1;
  let month = monthNo(through);
  for (; month >= first; month--) {
    const window: number[] = [];
    for (let back = 0; back < REACH; back++) {
      if (back >= WINDOW && window.length >= SALES) break;
      window.push(...(byMonth.get(month - back) ?? []));
    }
    if (window.length < (prices.length === 0 ? SALES : MIN_SALES)) break;
    prices.push(middle(window));
    counts.push(window.length);
  }
  if (prices.length < MIN_MONTHS) return null;
  return { from: monthOf(month + 1), prices: prices.reverse(), sales: counts.reverse() };
}
