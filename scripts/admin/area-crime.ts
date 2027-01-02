/**
 * Keeps the violent-crime rates of a metro area's cities in its row
 * (`page_data.crime`), for the Crime section of an area with no film
 * (phase1690): every city of 10,000 people or more in its counties, by its own
 * police's reports for the last full year. An area with a film has its cities'
 * own (`areaViolentCrime`).
 *
 *   pnpm --filter @percho/web area:crime <area-slug…> [--dry]
 *
 * Free and no key: the FBI's yearly files (`fbi-files.ts`) and the Census
 * Bureau's lists of towns. Which town is whose is `lib/cities/area-crime.ts`.
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */
import { createClient } from '@supabase/supabase-js';
import {
  type CityReports,
  areaCrimeOf,
  countiesOf,
  forceIn,
  townsIn,
} from '../../apps/web/lib/cities/area-crime';
import { STATE_NAMES } from '../../apps/web/lib/cities/state-fips';
import { type FbiYear, readFbiYear, reportsOf } from './fbi-files';

const argv = process.argv.slice(2);
const dry = argv.includes('--dry');
const slugs = argv.filter((a) => !a.startsWith('--'));
const CENSUS = 'https://www2.census.gov/geo/docs/reference';

async function list(file: string): Promise<string> {
  const res = await fetch(`${CENSUS}/${file}`, {
    headers: { 'User-Agent': 'PerchoBot/1.0 (+https://www.percho.co)' },
  });
  if (!res.ok) throw new Error(`census.gov ${res.status} for ${file}`);
  return res.text();
}

/** The newest year out: last year's comes in the late summer. */
async function newestYear(): Promise<FbiYear> {
  const last = new Date().getUTCFullYear() - 1;
  return readFbiYear(last).catch(() => readFbiYear(last - 1));
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  if (slugs.length === 0) throw new Error('Usage: pnpm area:crime <area-slug…> [--dry]');
  const sb = createClient(url, key);
  const [{ data: areas, error }, fbi, places, towns, connecticut] = await Promise.all([
    sb.from('metro_areas').select('id, slug, state, counties').in('slug', slugs).order('slug'),
    newestYear(),
    list('codes2020/national_place_by_county2020.txt'),
    list('codes2020/national_cousub2020.txt'),
    list('ct_change/ct_cou_to_cousub_crosswalk.txt'),
  ]);
  if (error) throw new Error(error.message);
  for (const slug of slugs)
    if (!areas?.some((a) => a.slug === slug)) throw new Error(`${slug}: no such area`);

  const lines = fbi.forces.flatMap((line) => {
    const force = forceIn(line);
    return force ? [{ line, force }] : [];
  });
  const countyOf = countiesOf(
    lines.map((l) => l.force),
    townsIn({ places, towns, connecticut }),
  );
  const wanted = new Set((areas ?? []).map((a) => a.state as string));
  const cities: CityReports[] = lines.flatMap(({ line, force }) => {
    if (!wanted.has(force.state)) return [];
    const r = reportsOf(line);
    const state = STATE_NAMES[force.state]?.toUpperCase();
    return [
      {
        state: force.state,
        counties: countyOf(force),
        people: fbi.peopleOf.get(`${state}/${r.name}`) ?? r.population,
        // As a city's own page has it (`import-city-crime.ts`).
        violent: r.months < 12 || r.thin > 1 || r.total === 0 ? null : r.violent,
      },
    ];
  });

  for (const area of areas ?? []) {
    const against = STATE_NAMES[area.state];
    const stateRate = against && fbi.stateRates.get(against.toUpperCase());
    const crime =
      against && stateRate
        ? areaCrimeOf(area, cities, { year: fbi.year, against, stateRate, usRate: fbi.us })
        : null;
    console.log(
      crime
        ? `${area.slug} — ${crime.rates.length} of ${crime.cities} cities, ${crime.rates[0]} to ${crime.rates.at(-1)} (${against} ${stateRate})`
        : `${area.slug} — too few cities with a figure`,
    );
    if (dry || !crime) continue;
    const { data: now, error: unread } = await sb
      .from('metro_areas')
      .select('page_data')
      .eq('id', area.id)
      .single();
    if (unread) throw new Error(`${area.slug}: ${unread.message}`);
    const { error: failed } = await sb
      .from('metro_areas')
      .update({ page_data: { ...((now.page_data ?? {}) as object), crime } })
      .eq('id', area.id);
    if (failed) throw new Error(`${area.slug}: ${failed.message}`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
