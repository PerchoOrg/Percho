/**
 * Keeps metro areas' taxes and insurance in their rows (`page_data.costs`), for
 * the side-by-side of two areas (phase1553). Property tax is read from the
 * Census Bureau by code; the state's income tax and the average premium come
 * out of one study each (`data/us-costs.json`, `lib/cities/area-costs.ts`).
 *
 *   pnpm --filter @percho/web area:costs <area-slug…> [--dry]
 *
 * What a source has nothing of stays as it was kept before; every other key of
 * `page_data` is left as it is.
 *
 * Runs as service role from scripts/admin/, invoked by hand (CLAUDE.md §3).
 */
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import {
  type UsCosts,
  areaCostsSchema,
  fetchPropertyTaxes,
  readAreaCosts,
  studiedCosts,
} from '../../apps/web/lib/cities/area-costs';

const argv = process.argv.slice(2);
const dry = argv.includes('--dry');
const slugs = argv.filter((a) => !a.startsWith('--'));
const STUDIES = JSON.parse(
  readFileSync(new URL('./data/us-costs.json', import.meta.url), 'utf8'),
) as UsCosts;

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  if (slugs.length === 0) throw new Error('Usage: pnpm area:costs <area-slug…> [--dry]');
  const sb = createClient(url, key);
  const { data: areas, error } = await sb
    .from('metro_areas')
    .select('id, slug, name, state, cbsa_code, page_data')
    .in('slug', slugs)
    .order('slug');
  if (error) throw new Error(error.message);
  for (const slug of slugs) {
    if (!areas?.some((a) => a.slug === slug)) throw new Error(`${slug}: no such area`);
  }
  const taxes = await fetchPropertyTaxes(
    (areas ?? []).flatMap((a) => (a.cbsa_code ? [a.cbsa_code as string] : [])),
  );
  for (const area of areas ?? []) {
    const tax = taxes.get(area.cbsa_code ?? '');
    const costs = areaCostsSchema.parse({
      ...readAreaCosts(area.page_data),
      ...studiedCosts(STUDIES, area),
      ...(tax ? { propertyTax: tax } : {}),
    });
    console.log(
      `${area.slug} — income tax ${costs.incomeTax?.rate ?? '?'}% (${costs.incomeTax?.source ?? ''}) · property tax ${costs.propertyTax?.rate ?? '?'}% (${costs.propertyTax?.source ?? ''}) · insurance $${costs.insurance?.usd ?? '?'} (${costs.insurance?.source ?? ''})`,
    );
    if (dry) continue;
    const { error: failed } = await sb
      .from('metro_areas')
      .update({ page_data: { ...((area.page_data ?? {}) as Record<string, unknown>), costs } })
      .eq('id', area.id);
    if (failed) throw new Error(`${area.slug}: ${failed.message}`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
