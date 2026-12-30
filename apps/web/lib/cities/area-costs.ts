/**
 * What living in a metro area is taxed and insured at (phase1553), for the
 * side-by-side of two of them (`apps/mobile/app/compare-areas.tsx`). Kept in
 * the row's `page_data.costs` by `pnpm area:costs` and read from there: none
 * of it is fetched while a buyer waits.
 *
 * Property tax is read by code, for every area the same way: the Census
 * Bureau's middle tax bill over its middle home value. The state's income tax
 * and the average premium have no public door a program can ask, so a person
 * gives them with who says them — one study for every area, or the two would
 * not be one figure.
 */
import type { AreaCosts } from '@percho/shared/area';
import { z } from 'zod';
import { getJson } from './census';

const source = z.string().min(1);

export const areaCostsSchema = z.object({
  incomeTax: z.object({ rate: z.number().min(0).max(20), source }).optional(),
  propertyTax: z.object({ rate: z.number().positive().max(10), source }).optional(),
  insurance: z.object({ usd: z.number().int().positive(), source }).optional(),
});

/** Taxes and insurance as the page's row keeps them, or nothing. */
export function readAreaCosts(pageData: unknown): AreaCosts | undefined {
  const parsed = areaCostsSchema.safeParse((pageData as { costs?: unknown } | null)?.costs);
  if (!parsed.success) return undefined;
  // Zod's `x?: T | undefined` as the wire's `x?: T`: a key is absent, never undefined.
  const costs = JSON.parse(JSON.stringify(parsed.data)) as AreaCosts;
  return Object.keys(costs).length > 0 ? costs : undefined;
}

type Estimates = Record<string, Record<string, { estimate: Record<string, number | null> }>>;

/**
 * Census Reporter's answer as a rate: the median real estate tax paid
 * (B25103) over the median value of the homes it is paid on (B25077), in
 * percent to two places. Null when either is not there.
 */
export function propertyTaxIn(json: unknown, cbsa: string): AreaCosts['propertyTax'] | null {
  const body = json as { data?: Estimates; release?: { years?: string } } | null;
  const at = body?.data?.[`31000US${cbsa}`];
  const paid = at?.B25103?.estimate.B25103001;
  const value = at?.B25077?.estimate.B25077001;
  if (!paid || !value) return null;
  const years = body?.release?.years;
  return {
    rate: Math.round((paid / value) * 10000) / 100,
    source: `U.S. Census Bureau${years ? `, ${years}` : ''}`,
  };
}

export async function fetchPropertyTax(cbsa: string): Promise<AreaCosts['propertyTax'] | null> {
  return propertyTaxIn(
    await getJson(
      `https://api.censusreporter.org/1.0/data/show/latest?table_ids=B25103,B25077&geo_ids=31000US${cbsa}`,
    ),
    cbsa,
  );
}
