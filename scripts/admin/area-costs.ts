/**
 * Keeps a metro area's taxes and insurance in its row (`page_data.costs`), for
 * the side-by-side of two areas (phase1553). Property tax is read from the
 * Census Bureau by code; the state's income tax and the average premium are
 * given here, each with who says it (`apps/web/lib/cities/area-costs.ts`).
 *
 * Usage, from apps/web (source .env.local first), one area at a time:
 *   pnpm area:costs greater-seattle-wa --dry
 *   pnpm area:costs greater-atlanta-ga \
 *     --income-tax 4.99 --income-tax-source "Georgia Department of Revenue, 2026" \
 *     --insurance 2961 --insurance-source "Consumer Federation of America, 2024"
 *
 * What is not given, and what the Bureau did not answer, stays as it was kept
 * before; every other key of `page_data` is left as it is. A state with no
 * income tax is `--income-tax 0`.
 *
 * Runs as service role from scripts/admin/, invoked by hand (CLAUDE.md §3).
 */
import { parseArgs } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import {
  areaCostsSchema,
  fetchPropertyTax,
  readAreaCosts,
} from '../../apps/web/lib/cities/area-costs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    dry: { type: 'boolean', default: false },
    'income-tax': { type: 'string' },
    'income-tax-source': { type: 'string' },
    insurance: { type: 'string' },
    'insurance-source': { type: 'string' },
  },
});

/** A figure and who says it: one without the other is not kept. */
function given(name: 'income-tax' | 'insurance'): { figure: number; source: string } | null {
  const figure = values[name];
  const source = values[`${name}-source`];
  if (figure === undefined && source === undefined) return null;
  if (!figure || !source) throw new Error(`--${name} and --${name}-source go together`);
  return { figure: Number(figure), source };
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  const [slug, ...rest] = positionals;
  if (!slug || rest.length > 0) throw new Error('Usage: pnpm area:costs <area-slug> [--dry] …');
  const sb = createClient(url, key);

  const { data: area, error } = await sb
    .from('metro_areas')
    .select('id, name, cbsa_code, page_data')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw new Error(`${slug}: ${error.message}`);
  if (!area) throw new Error(`${slug}: no such area`);

  const tax = area.cbsa_code ? await fetchPropertyTax(area.cbsa_code) : null;
  if (!tax) {
    console.log('  property tax: the Bureau gave nothing, what is kept stays');
    process.exitCode = 1;
  }
  const income = given('income-tax');
  const insurance = given('insurance');
  const costs = areaCostsSchema.parse({
    ...readAreaCosts(area.page_data),
    ...(tax ? { propertyTax: tax } : {}),
    ...(income ? { incomeTax: { rate: income.figure, source: income.source } } : {}),
    ...(insurance ? { insurance: { usd: insurance.figure, source: insurance.source } } : {}),
  });

  console.log(`${slug} — ${area.name} (CBSA ${area.cbsa_code ?? 'none'})`);
  console.log(
    `  income tax    ${costs.incomeTax?.rate ?? '?'}%   ${costs.incomeTax?.source ?? ''}`,
  );
  console.log(
    `  property tax  ${costs.propertyTax?.rate ?? '?'}%   ${costs.propertyTax?.source ?? ''}`,
  );
  console.log(`  insurance     $${costs.insurance?.usd ?? '?'}   ${costs.insurance?.source ?? ''}`);
  if (values.dry) {
    console.log('  --dry: nothing written');
    return;
  }
  const { error: failed } = await sb
    .from('metro_areas')
    .update({ page_data: { ...((area.page_data ?? {}) as Record<string, unknown>), costs } })
    .eq('id', area.id);
  if (failed) throw new Error(`${slug}: ${failed.message}`);
  console.log('  kept in page_data.costs');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
