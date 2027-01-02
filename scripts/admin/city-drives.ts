/**
 * A city's drives measured again onto its stored profile (phase865; over our
 * own roads since phase1682) — the rows the `profile` step writes for its
 * anchors (Downtown Atlanta, Hartsfield-Jackson, Buckhead, Perimeter Center;
 * `lib/cities/city-drives.ts`). Every other row of `gettingAround` and every
 * other part of the profile stays as it is. The page of a city with no film
 * has them from `pnpm city:basics`.
 *
 * Runs with the service role. CLAUDE.md §3 permits that here: this file lives
 * in scripts/admin/ and is invoked by hand.
 *
 * Usage, from apps/web (source .env.local first):
 *   pnpm city:drives roswell-ga           # print the new rows
 *   pnpm city:drives roswell-ga --apply   # and write them onto the city
 *   pnpm city:drives --all --apply        # every city with a profile
 */
import { createClient } from '@supabase/supabase-js';
import { cityDrives } from '../../apps/web/lib/cities/city-drives.js';
import { cityProfileSchema } from '../../apps/web/lib/zod/city-profile.js';

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} not set`);
  return v;
}

const anchorOf = (label: string) => label.split(' · ')[0]?.trim() ?? '';

/** The rows with each drive measured again in its place, and the ones not there yet before the rest. */
function withDrives<R extends { label: string; minutes?: unknown }>(
  rows: readonly R[],
  drives: readonly R[],
): R[] {
  const isNew = new Set(drives.map((d) => anchorOf(d.label)));
  return [...drives, ...rows.filter((r) => !isNew.has(anchorOf(r.label)) && !r.minutes)];
}

async function main() {
  const all = process.argv.includes('--all');
  const apply = process.argv.includes('--apply');
  const slugs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  if (slugs.length === 0 && !all) throw new Error('usage: city:drives <slug…> | --all [--apply]');

  const sb = createClient(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
    { auth: { persistSession: false } },
  );
  const read = sb.from('cities').select('id, slug, state, lat, lng, profile');
  const { data: cities, error } = await (all
    ? read.not('profile', 'is', null)
    : read.in('slug', slugs)
  ).order('slug');
  if (error) throw new Error(error.message);
  for (const slug of slugs) {
    if (!cities?.some((c) => c.slug === slug)) throw new Error(`no city ${slug}`);
  }

  for (const city of cities ?? []) {
    if (city.lat == null || city.lng == null) throw new Error(`${city.slug} has no point`);
    const profile = cityProfileSchema.safeParse(city.profile);
    if (!profile.success) {
      console.warn(`${city.slug}: its profile no longer fits, left as it is`);
      continue;
    }
    const drives = await cityDrives({ state: city.state, lat: city.lat, lng: city.lng });
    if (drives.length === 0) {
      console.warn(`${city.slug}: no drives found, left as it is`);
      continue;
    }
    const before = profile.data.gettingAround;
    const gettingAround = withDrives(before, drives);
    console.warn(
      `${city.slug}: ${gettingAround.map((r) => `${r.label} ${r.value}`).join(' · ')}\n  was ${before.map((r) => `${r.label} ${r.value}`).join(' · ')}`,
    );
    if (!apply) continue;

    const next = cityProfileSchema.parse({ ...profile.data, gettingAround });
    const { error: upErr } = await sb.from('cities').update({ profile: next }).eq('id', city.id);
    if (upErr) throw new Error(upErr.message);

    // A run's saved fundamentals can go onto the row with its film (until
    // phase1308 the `script` step put them there every time; since then only
    // when the row has none or `profile` was run for that telling —
    // `lib/cities/film-draft.ts`): a later script re-run on Roswell's run a51b90fc
    // (phase872) put the free-flow rows back and the card lost its third
    // figure again (owner 2026-12-11: 「roswell还是只有两个数字」). So the
    // runs' copies get the same rows.
    const { data: runs, error: runErr } = await sb
      .from('city_tour_runs')
      .select('id, step_results')
      .eq('city_id', city.id);
    if (runErr) throw new Error(runErr.message);
    for (const run of runs ?? []) {
      const results = (run.step_results ?? {}) as Record<string, unknown>;
      const step = results.profile as { fundamentals?: { gettingAround?: unknown } } | undefined;
      if (!step?.fundamentals || !Array.isArray(step.fundamentals.gettingAround)) continue;
      const rows = step.fundamentals.gettingAround as typeof before;
      const fundamentals = { ...step.fundamentals, gettingAround: withDrives(rows, drives) };
      const { error: rErr } = await sb
        .from('city_tour_runs')
        .update({ step_results: { ...results, profile: { ...step, fundamentals } } })
        .eq('id', run.id);
      if (rErr) throw new Error(rErr.message);
    }
  }
  if (!apply) console.warn('\n(dry run — pass --apply to write)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
