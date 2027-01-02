/**
 * Fetch the four figures of a metro area's card and keep them (phase1461):
 * median price (Zillow; the Census Bureau's for the two it has no row of), average commute (Census ACS),
 * days at 90°F and wet days a year (NOAA's 1991–2020 normals) — and what the
 * area's page opens from them (phase1467): the price and the commute of each
 * county, and the station's twelve months. See
 * `apps/web/lib/cities/area-figures.ts` for each source and how it is read.
 *
 * Usage, from apps/web (source .env.local first):
 *   pnpm area:figures greater-atlanta-ga greater-seattle-wa --dry   (print, write nothing)
 *   pnpm area:figures greater-atlanta-ga
 *   pnpm area:figures --all                      (every area)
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
  acsCommutes,
  acsHomeValues,
  areaCardSchema,
  areaFigureCells,
  fetchAreaFigures,
  zillowValues,
} from '../../apps/web/lib/cities/area-figures';

const argv = process.argv.slice(2);
const dry = argv.includes('--dry');
const all = argv.includes('--all');
const slugs = argv.filter((a) => !a.startsWith('--'));
/** Areas asked for at once. */
const AT_ONCE = 4;

/** One of Zillow's public files: free, and it asks to be named where its figures are shown. */
async function zillow(level: 'Metro' | 'County') {
  const res = await fetch(
    `https://files.zillowstatic.com/research/public_csvs/zhvi/${level}_zhvi_uc_sfrcondo_tier_0.33_0.67_sm_sa_month.csv`,
  );
  if (!res.ok) throw new Error(`Zillow's ${level} file: ${res.status}`);
  return zillowValues(await res.text());
}

/** The newest year of the Census Bureau's survey that is out: last year's, from September. */
async function survey() {
  const last = new Date().getUTCFullYear() - 1;
  for (const year of [last, last - 1]) {
    const table = async (name: string) => {
      const res = await fetch(
        `https://www2.census.gov/programs-surveys/acs/summary_file/${year}/table-based-SF/data/1YRData/acsdt1y${year}-${name}.dat`,
      );
      return res.ok ? res.text() : null;
    };
    const [minutes, workers, values] = await Promise.all([
      table('b08013'),
      table('b08303'),
      table('b25077'),
    ]);
    if (minutes && workers && values)
      return {
        commutes: acsCommutes(minutes, workers, year),
        surveyed: acsHomeValues(values, year),
      };
  }
  throw new Error("the Census Bureau's survey: neither year answered");
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  if (slugs.length === 0 && !all)
    throw new Error('Usage: pnpm area:figures <area-slug…> | --all [--dry]');
  const sb = createClient(url, key);
  const read = sb
    .from('metro_areas')
    .select('id, slug, name, census_name, cbsa_code, counties, page_data');
  const [{ data: areas, error }, metro, county, surveyed] = await Promise.all([
    (all ? read : read.in('slug', slugs)).order('slug'),
    zillow('Metro'),
    zillow('County'),
    survey(),
  ]);
  if (error) throw new Error(error.message);
  for (const slug of slugs) {
    if (!areas?.some((a) => a.slug === slug)) throw new Error(`${slug}: no such area`);
  }

  const one = async (area: NonNullable<typeof areas>[number], say: (line: string) => void) => {
    const { slug } = area;
    const found = await fetchAreaFigures(area, { metro, county, ...surveyed });
    say(`${slug} — ${area.name} (CBSA ${area.cbsa_code ?? 'none'})`);
    for (const cell of areaFigureCells(found.card)) {
      say(`  ${cell.value.padEnd(8)} ${cell.label.padEnd(16)} ${cell.source}`);
    }
    const { priceByCounty, commuteByCounty, months } = found.card;
    if (priceByCounty) {
      say(`  median price by county — ${priceByCounty.source}`);
      for (const r of priceByCounty.rows) {
        say(`    ${r.name.padEnd(24)} $${r.value.toLocaleString('en-US')}`);
      }
    }
    if (commuteByCounty) {
      say(`  avg commute by county — ${commuteByCounty.source}`);
      for (const r of commuteByCounty.rows) {
        say(`    ${r.name.padEnd(24)} ${r.minutes.toFixed(1)} min`);
      }
    }
    if (months) {
      say(`  the twelve months (high / low °F, wet days) — ${months.source}`);
      for (const r of months.rows) {
        say(
          `    ${String(r.month).padStart(2)}  ${r.high.toFixed(1).padStart(5)} / ${r.low.toFixed(1).padStart(5)}  ${r.wetDays.toFixed(1).padStart(4)}`,
        );
      }
    }
    if (found.card.counties) say(`  its counties — ${found.card.counties.join(', ')}`);
    for (const line of found.missing) say(`  MISSING — ${line}`);

    const pageData = (area.page_data ?? {}) as Record<string, unknown>;
    const before = areaCardSchema.safeParse(pageData.card);
    // What was stored stays where a source gave nothing this time.
    const card: AreaCardFigures = { ...(before.success ? before.data : {}), ...found.card };
    if (areaFigureCells(card).length === 0) {
      say('  nothing found and nothing stored: no card for this area');
      process.exitCode = 1;
      return;
    }
    if (dry) {
      say('  --dry: nothing written');
      return;
    }
    const { error: failed } = await sb
      .from('metro_areas')
      .update({ page_data: { ...pageData, card } })
      .eq('id', area.id);
    if (failed) throw new Error(`${slug}: ${failed.message}`);
    say(`  kept — ${areaFigureCells(card).length} figures in page_data.card`);
  };
  const queue = [...(areas ?? [])];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let area = queue.shift(); area; area = queue.shift()) {
        const said: string[] = [];
        await one(area, (line) => said.push(line));
        console.log(said.join('\n'));
      }
    }),
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
