/**
 * The property tax rate of every county of the states Percho has places in,
 * from the Census Bureau's own files (`lib/areas/county-tax.ts`, phase1682),
 * into `area_metrics` as `property_tax_rate_pct`. Free, and without a key.
 *
 *   pnpm --filter @percho/web county:tax [--apply]
 *
 * Run it once a year, in December, when the Bureau's five years are out: change
 * `YEAR` first. Community pages take the new rate with their next
 * `community:profile`. Service role: this file is in scripts/admin/ and run by
 * hand (CLAUDE.md §3).
 */
import { createClient } from '@supabase/supabase-js';
import { countyTaxRates } from '../../apps/web/lib/areas/county-tax';
import { STATE_FIPS } from '../../apps/web/lib/cities/state-fips';

const YEAR = 2024;
const STATES = ['GA', 'WA'];
const APPLY = process.argv.includes('--apply');
const COUNTIES =
  'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/1';

async function ask(url: string): Promise<Response> {
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`${res.status} from ${url}`);
  return res;
}

const tableUrl = (table: string) =>
  `https://www2.census.gov/programs-surveys/acs/summary_file/${YEAR}/table-based-SF/data/5YRData/acsdt5y${YEAR}-${table}.dat`;

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error('source .env.local first');

  const [tax, value, ...named] = await Promise.all([
    ask(tableUrl('b25103')).then((r) => r.text()),
    ask(tableUrl('b25077')).then((r) => r.text()),
    ...STATES.map(async (state) => {
      const query = new URLSearchParams({
        where: `STATE='${STATE_FIPS[state]}'`,
        outFields: 'GEOID,BASENAME',
        returnGeometry: 'false',
        f: 'json',
      });
      const body = (await (await ask(`${COUNTIES}/query?${query}`)).json()) as {
        features?: Array<{ attributes: { GEOID: string; BASENAME: string } }>;
      };
      return (body.features ?? []).map(({ attributes: a }) => ({ ...a, state }));
    }),
  ]);
  const rates = countyTaxRates(tax, value);
  const counties = named.flat();
  const rows = counties.flatMap(({ GEOID, BASENAME, state }) => {
    const rate = rates.get(GEOID);
    return rate
      ? [
          {
            area_kind: 'county' as const,
            state,
            area_key: BASENAME.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            area_name: BASENAME,
            metric: 'property_tax_rate_pct',
            value: rate,
            unit: 'percent',
            source: `U.S. Census Bureau, ACS ${YEAR - 4}–${YEAR}`,
            source_url: tableUrl('b25103'),
            as_of: `${YEAR}-12-31`,
            estimated: false,
            detail: null,
          },
        ]
      : [];
  });
  const without = counties
    .filter((c) => !rates.has(c.GEOID))
    .map((c) => `${c.BASENAME} ${c.state}`);
  const sorted = [...rows].sort((a, b) => a.value - b.value);
  console.info(
    `${rows.length} of ${counties.length} counties have a rate, ${sorted[0]?.value}% (${sorted[0]?.area_name}) to ${sorted.at(-1)?.value}% (${sorted.at(-1)?.area_name})${without.length > 0 ? `; none for ${without.join(', ')}` : ''}`,
  );

  const sb = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: kept, error } = await sb
    .from('area_metrics')
    .select('state, area_key, area_name, value, estimated')
    .eq('metric', 'property_tax_rate_pct')
    .order('area_name');
  if (error) throw new Error(`area_metrics read failed: ${error.message}`);
  for (const was of kept ?? []) {
    const now = rows.find((r) => r.state === was.state && r.area_key === was.area_key);
    if (now && now.value !== was.value)
      console.info(
        `  ${was.area_name.padEnd(12)} ${was.value}%${was.estimated ? ' (estimate)' : ''} → ${now.value}%`,
      );
  }

  if (!APPLY) {
    console.info('Nothing written. Run again with --apply to write.');
    return;
  }
  const { error: failed } = await sb
    .from('area_metrics')
    .upsert(rows, { onConflict: 'area_kind,state,area_key,metric' });
  if (failed) throw new Error(`area_metrics write failed: ${failed.message}`);
  console.info(`${rows.length} written`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
