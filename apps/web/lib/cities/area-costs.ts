/**
 * What living in a metro area is taxed and insured at (phase1553), for the
 * side-by-side of two of them (`apps/mobile/app/compare-areas.tsx`). Kept in
 * the row's `page_data.costs` by `pnpm area:costs` and read from there: none
 * of it is fetched while a buyer waits.
 *
 * Property tax is read by code, for every area the same way: the Census
 * Bureau's middle tax bill over its middle home value. The state's income tax
 * and the average premium have no public door a program can ask, so they stand
 * in a table, each from one study of every state
 * (`scripts/admin/data/us-costs.json`, phase1690): two areas' figures are then
 * one figure.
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

/** `scripts/admin/data/us-costs.json`. */
export interface UsCosts {
  /** By state: the top rate; `own` names the state's revenue department where the figure is its. */
  incomeTax: { source: string; states: Record<string, number>; own: Record<string, string> };
  /** Dollars a year: by CBSA code for the largest metro areas, else by state. */
  insurance: { source: string; states: Record<string, number>; metros: Record<string, number> };
}

/** An area's income tax and premium by the two studies; a state's premium is said to be the state's. PURE. */
export function studiedCosts(
  table: UsCosts,
  area: { state: string; cbsa_code: string | null },
): Pick<AreaCosts, 'incomeTax' | 'insurance'> {
  const rate = table.incomeTax.states[area.state];
  const metro = table.insurance.metros[area.cbsa_code ?? ''];
  const usd = metro ?? table.insurance.states[area.state];
  return {
    ...(rate !== undefined
      ? { incomeTax: { rate, source: table.incomeTax.own[area.state] ?? table.incomeTax.source } }
      : {}),
    ...(usd !== undefined
      ? {
          insurance: {
            usd,
            source: `${table.insurance.source}${metro === undefined ? ', statewide' : ''}`,
          },
        }
      : {}),
  };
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

/** Areas asked of the Census at once. */
const A_CALL = 50;

/** Each area's rate by its CBSA code; one the Bureau has nothing of is not in it. */
export async function fetchPropertyTaxes(
  cbsas: readonly string[],
): Promise<Map<string, NonNullable<AreaCosts['propertyTax']>>> {
  const out = new Map<string, NonNullable<AreaCosts['propertyTax']>>();
  for (let i = 0; i < cbsas.length; i += A_CALL) {
    const these = cbsas.slice(i, i + A_CALL);
    const answer = await getJson(
      `https://api.censusreporter.org/1.0/data/show/latest?table_ids=B25103,B25077&geo_ids=${these.map((c) => `31000US${c}`).join(',')}`,
    );
    for (const cbsa of these) {
      const tax = propertyTaxIn(answer, cbsa);
      if (tax) out.set(cbsa, tax);
    }
  }
  return out;
}
