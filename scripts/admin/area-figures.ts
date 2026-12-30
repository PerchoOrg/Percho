/**
 * Fetch the four figures of a metro area's card and keep them (phase1461):
 * median listing price (Realtor.com, on FRED), average commute (Census ACS),
 * days at 90°F and wet days a year (NOAA's 1991–2020 normals) — and what the
 * area's page opens from them (phase1467): the price and the commute of each
 * county, and the station's twelve months. See
 * `apps/web/lib/cities/area-figures.ts` for each source and how it is read.
 *
 * Usage, from apps/web (source .env.local first; `CENSUS_API_KEY` is used
 * when set — the Census API asks an address past its keyless daily limit for one):
 *   pnpm area:figures greater-atlanta-ga greater-seattle-wa --dry   (print, write nothing)
 *   pnpm area:figures greater-atlanta-ga
 *
 * The figures are merged into `metro_areas.page_data.card`: a figure a source
 * did not answer for this time keeps the value stored before, and every other
 * key of `page_data` is left as it is. An area needs them before its film can
 * be put on show (`pnpm film:review live <slug> --area`).
 *
 * Runs as service role from scripts/admin/, invoked by hand (CLAUDE.md §3).
 */
import { createClient } from '@supabase/supabase-js';
import {
  type AreaCardFigures,
  areaCardSchema,
  areaFigureCells,
  fetchAreaFigures,
} from '../../apps/web/lib/cities/area-figures';

const argv = process.argv.slice(2);
const dry = argv.includes('--dry');
const slugs = argv.filter((a) => !a.startsWith('--'));

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  if (slugs.length === 0) throw new Error('Usage: pnpm area:figures <area-slug…> [--dry]');
  const sb = createClient(url, key);

  for (const slug of slugs) {
    const { data: area, error } = await sb
      .from('metro_areas')
      .select('id, name, cbsa_code, counties, page_data')
      .eq('slug', slug)
      .maybeSingle();
    if (error) throw new Error(`${slug}: ${error.message}`);
    if (!area) throw new Error(`${slug}: no such area`);

    const censusKey = process.env.CENSUS_API_KEY;
    const found = await fetchAreaFigures(area, censusKey ? { censusKey } : {});
    console.log(`${slug} — ${area.name} (CBSA ${area.cbsa_code ?? 'none'})`);
    for (const cell of areaFigureCells(found.card)) {
      console.log(`  ${cell.value.padEnd(8)} ${cell.label.padEnd(16)} ${cell.source}`);
    }
    const { priceByCounty, commuteByCounty, months } = found.card;
    if (priceByCounty) {
      console.log(`  median price by county — ${priceByCounty.source}`);
      for (const r of priceByCounty.rows) {
        console.log(`    ${r.name.padEnd(24)} $${r.value.toLocaleString('en-US')}`);
      }
    }
    if (commuteByCounty) {
      console.log(`  avg commute by county — ${commuteByCounty.source}`);
      for (const r of commuteByCounty.rows) {
        console.log(`    ${r.name.padEnd(24)} ${r.minutes.toFixed(1)} min`);
      }
    }
    if (months) {
      console.log(`  the twelve months (high / low °F, wet days) — ${months.source}`);
      for (const r of months.rows) {
        console.log(
          `    ${String(r.month).padStart(2)}  ${r.high.toFixed(1).padStart(5)} / ${r.low.toFixed(1).padStart(5)}  ${r.wetDays.toFixed(1).padStart(4)}`,
        );
      }
    }
    if (found.card.counties) console.log(`  its counties — ${found.card.counties.join(', ')}`);
    for (const line of found.missing) console.log(`  MISSING — ${line}`);

    const pageData = (area.page_data ?? {}) as Record<string, unknown>;
    const before = areaCardSchema.safeParse(pageData.card);
    // What was stored stays where a source gave nothing this time.
    const card: AreaCardFigures = { ...(before.success ? before.data : {}), ...found.card };
    if (areaFigureCells(card).length === 0) {
      console.log('  nothing found and nothing stored: no card for this area');
      process.exitCode = 1;
      continue;
    }
    if (dry) {
      console.log('  --dry: nothing written');
      continue;
    }
    const { error: failed } = await sb
      .from('metro_areas')
      .update({ page_data: { ...pageData, card } })
      .eq('id', area.id);
    if (failed) throw new Error(`${slug}: ${failed.message}`);
    console.log(`  kept — ${areaFigureCells(card).length} figures in page_data.card`);
    if (found.missing.length > 0) process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
