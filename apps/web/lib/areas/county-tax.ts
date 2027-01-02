/**
 * What a county's owners pay in property tax, as a share of what their homes
 * are worth (phase1682): the Census Bureau's median real estate tax paid
 * (B25103) over its median home value (B25077), the same two figures a metro
 * area's rate is made of (`lib/cities/area-costs.ts`). It stands where a
 * hand-typed estimate stood.
 *
 * It is what owners pay today, long-time ones among them, and so runs under a
 * new buyer's first bill; the county's adopted rate is kept beside it
 * (`scripts/admin/import-ga-millage.ts`).
 */

/** "0500000US13121|4033|83|…": a place's first estimate; null for the Bureau's "no figure". */
function estimates(table: string): Map<string, number> {
  return new Map(
    table.split(/\r?\n/).flatMap((line) => {
      const [id = '', estimate = ''] = line.split('|', 2);
      const fips = /^0500000US(\d{5})$/.exec(id)?.[1];
      const value = Number(estimate);
      return fips && value > 0 ? [[fips, value] as const] : [];
    }),
  );
}

/**
 * Each county's rate in percent to two places, by FIPS code, from the two
 * tables as the Bureau puts them out. PURE.
 */
export function countyTaxRates(taxPaid: string, homeValue: string): Map<string, number> {
  const values = estimates(homeValue);
  return new Map(
    [...estimates(taxPaid)].flatMap(([fips, tax]) => {
      const value = values.get(fips);
      return value ? [[fips, Math.round((tax / value) * 10_000) / 100] as const] : [];
    }),
  );
}
