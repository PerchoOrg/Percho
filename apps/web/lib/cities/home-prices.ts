/**
 * What homes in a place have cost month by month, for Explore's Price section
 * on the page of a community, a city and a metro area (phase1596). Read from
 * `home_prices`, which `pnpm home:prices` writes once a week: no page waits for
 * Zillow or the feed.
 *
 * Service role: the table has no policies. Never throws — a page without its
 * line is the page.
 */
import type { TypedClient } from '@/lib/supabase/server';
import type { PriceLine, PriceTrend } from '@percho/shared/price-trend';

export interface LineRow {
  place: string | null;
  name: string | null;
  source: string | null;
  first_month: string | null;
  prices: number[] | null;
  sales: number[] | null;
  base_name: string | null;
  base_first_month: string | null;
  base_prices: number[] | null;
}

function line(
  name: string | null,
  first: string | null,
  prices: number[] | null,
  sold?: number[] | null,
): PriceLine | undefined {
  if (!name || !first || !prices) return undefined;
  return {
    name,
    from: first.slice(0, 7),
    k: prices.map((p) => Math.round(p / 1000)),
    ...(sold ? { sold } : {}),
  };
}

/**
 * The place's lines out of the rows read for it. `places` is in the order they
 * are wanted: a community's ZIP before its city, which stands in where Zillow
 * has no line for the ZIP. PURE.
 */
export function priceTrend(
  rows: readonly LineRow[],
  places: readonly string[],
): PriceTrend | undefined {
  const by = new Map(rows.map((r) => [r.place, r]));
  const found = places.flatMap((p) => by.get(p) ?? []);
  const sold = found.find((r) => r.source === 'fmls');
  const valued = found.find((r) => r.source === 'zillow');
  const own = sold && line(sold.name, sold.first_month, sold.prices, sold.sales);
  const area = valued && line(valued.name, valued.first_month, valued.prices);
  const base = valued && line(valued.base_name, valued.base_first_month, valued.base_prices);
  if (!own && !area) return undefined;
  return { ...(own ? { own } : {}), ...(area ? { area } : {}), ...(base ? { base } : {}) };
}

export async function fetchPriceTrend(
  service: TypedClient,
  places: readonly string[],
): Promise<PriceTrend | undefined> {
  const { data, error } = await service
    .from('home_price_lines')
    .select(
      'place, name, source, first_month, prices, sales, base_name, base_first_month, base_prices',
    )
    .in('place', [...places]);
  if (error) {
    console.warn('[prices] line unavailable', error);
    return undefined;
  }
  return priceTrend(data ?? [], places);
}
