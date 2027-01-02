/**
 * The average trip to work put on a city whose profile was written by hand
 * before the `profile` step asked the Census Bureau for it (phase1681): the
 * row that step writes (`lib/cities/auto-profile`), onto `cities.profile.stats`.
 * Every other part of the profile, its film included, stays as it is, and a
 * city that has the row is left alone. Free: the survey is public.
 *
 *   pnpm --filter @percho/web city:commute <city-slug…>           # print the rows
 *   pnpm --filter @percho/web city:commute <city-slug…> --apply   # and write them
 *
 * Runs with the service role. CLAUDE.md §3 permits that here: this file lives
 * in scripts/admin/ and is invoked by hand.
 */
import { createClient } from '@supabase/supabase-js';
import { censusBlocks } from '../../apps/web/lib/cities/auto-profile';
import { fetchCityCensus } from '../../apps/web/lib/cities/census';
import { cityProfileSchema } from '../../apps/web/lib/zod/city-profile';

const LABEL = 'Average trip to work';
const argv = process.argv.slice(2);
const apply = argv.includes('--apply');
const slugs = argv.filter((a) => !a.startsWith('--'));

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  if (slugs.length === 0) throw new Error('usage: city:commute <city-slug…> [--apply]');
  const sb = createClient(url, key, { auth: { persistSession: false } });

  for (const slug of slugs) {
    const read = () =>
      sb.from('cities').select('id, name, state, profile').eq('slug', slug).single();
    const named = await read();
    if (named.error) throw new Error(`${slug}: ${named.error.message}`);
    const census = await fetchCityCensus(named.data.name, named.data.state);
    const row = census && censusBlocks(census).stats.find((s) => s.label === LABEL);
    if (!row) {
      console.warn(`${slug}: the survey gives no figure`);
      continue;
    }
    // Read again once the survey has answered, so nothing written meanwhile is lost.
    const { data: city, error } = await read();
    if (error) throw new Error(`${slug}: ${error.message}`);
    const profile = city.profile as { stats: { label: string; value: string; note?: string }[] };
    if (profile.stats.some((s) => s.label === LABEL)) {
      console.warn(`${slug}: has it already`);
      continue;
    }
    // A page whose other figures are the county's says which this one is.
    const ofCounty = profile.stats.some((s) => s.note?.split(' · ').includes('county'));
    const stat = ofCounty ? { ...row, note: `inside the city · ${row.note}` } : row;
    const next = { ...profile, stats: [...profile.stats, stat] };
    cityProfileSchema.parse(next);
    console.warn(`${slug}: ${stat.value} (${stat.note})`);
    if (!apply) continue;
    const { error: failed } = await sb.from('cities').update({ profile: next }).eq('id', city.id);
    if (failed) throw new Error(`${slug}: ${failed.message}`);
    console.warn('  written');
  }
  if (!apply) console.warn('(nothing written: pass --apply to write)');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
