import { describe, expect, it } from 'vitest';
import { type Sale, monthNo, monthOf, soldLine } from './sold-line';

/** `each` sales in every month from `from` to `to`, the price rising by 1,000 a month. */
function steady(from: string, to: string, each: number, price = 300_000): Sale[] {
  const out: Sale[] = [];
  for (let no = monthNo(from); no <= monthNo(to); no++) {
    for (let i = 0; i < each; i++) {
      out.push({ month: monthOf(no), price: price + (no - monthNo(from)) * 1000 });
    }
  }
  return out;
}

describe('soldLine', () => {
  it('starts a year into the sales and ends with the month asked for', () => {
    const line = soldLine(steady('2012-01', '2026-11', 1), '2012-01', '2026-11');
    expect(line?.from).toBe('2012-12');
    expect(line?.prices).toHaveLength(168);
    // The middle of the twelve months' own prices, between the sixth and the seventh.
    expect(line?.prices[0]).toBe(305_500);
    expect(line?.sales).toEqual(Array(168).fill(12));
  });

  it('counts a month as the middle of what sold, whatever order it is read in', () => {
    const sales = steady('2024-01', '2026-11', 1).reverse();
    const again = soldLine(sales, '2012-01', '2026-11');
    expect(again?.prices).toEqual(
      soldLine([...sales].reverse(), '2012-01', '2026-11')?.prices ?? [],
    );
  });

  it('is cut at a stretch with too few sales, and keeps what follows it', () => {
    const line = soldLine(
      [...steady('2012-01', '2016-12', 2), ...steady('2020-01', '2026-11', 1)],
      '2012-01',
      '2026-11',
    );
    // Five sales are in by May 2020.
    expect(line?.from).toBe('2020-05');
  });

  it('reaches past a thin year for ten sales, and no further than two', () => {
    // One home every other month: six a year, ten in twenty months. The first
    // months of the feed have fewer behind them.
    const slow = steady('2012-01', '2026-11', 1).filter((s) => monthNo(s.month) % 2 === 0);
    const line = soldLine(slow, '2012-01', '2026-11');
    expect(line?.sales[0]).toBe(6);
    expect(new Set(line?.sales.slice(8))).toEqual(new Set([10]));
    // One every three months: eight in two years, too few for a line now.
    const slower = steady('2012-01', '2026-11', 1).filter((s) => monthNo(s.month) % 3 === 0);
    expect(soldLine(slower, '2012-01', '2026-11')).toBeNull();
  });

  it('is none where the newest year has too few, or the run is short', () => {
    expect(soldLine(steady('2012-01', '2024-01', 3), '2012-01', '2026-11')).toBeNull();
    expect(soldLine(steady('2025-03', '2026-11', 3), '2012-01', '2026-11')).toBeNull();
    expect(soldLine([], '2012-01', '2026-11')).toBeNull();
  });
});
