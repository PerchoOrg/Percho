/**
 * A city's drives, off-peak and at rush, measured again onto its stored
 * profile (phase865) — the rows the `profile` step writes for its anchors
 * (Downtown Atlanta, Hartsfield-Jackson, Buckhead, Perimeter Center), from
 * Google's Routes service (`lib/cities/drive-times`). Every other row of
 * `gettingAround` and every other part of the profile stays as it is.
 *
 * Made for Roswell, whose profile the pipeline wrote before the step measured
 * traffic: its rows said "without traffic" and carried no minutes, so its
 * feed card printed two figures (owner 2026-12-09: 「c」). Eight Routes calls,
 * at most about twelve cents.
 *
 * Runs with the service role. CLAUDE.md §3 permits that here: this file lives
 * in scripts/admin/ and is invoked by hand.
 *
 * Usage, from apps/web (source .env.local first):
 *   pnpm city:drives roswell-ga           # print the new rows
 *   pnpm city:drives roswell-ga --apply   # and write them onto the city
 */
import { createClient } from '@supabase/supabase-js';
import { driveTimes, driveValue } from '../../apps/web/lib/cities/drive-times.js';
import { ANCHORS } from '../../apps/web/lib/poi/tour-steps/city-profile.js';
import { cityProfileSchema } from '../../apps/web/lib/zod/city-profile.js';

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} not set`);
  return v;
}

async function main() {
  const slug = process.argv[2];
  const apply = process.argv.includes('--apply');
  if (!slug || slug.startsWith('--')) throw new Error('usage: city:drives <slug> [--apply]');

  const sb = createClient(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
    { auth: { persistSession: false } },
  );
  const { data: city, error } = await sb
    .from('cities')
    .select('id, name, state, lat, lng, profile')
    .eq('slug', slug)
    .single();
  if (error || !city) throw new Error(`no city ${slug}: ${error?.message ?? 'not found'}`);
  const metro = ANCHORS[city.state ?? ''];
  if (!metro) throw new Error(`no drive anchors for ${city.state}`);
  if (city.lat == null || city.lng == null) throw new Error(`${slug} has no point`);
  const profile = cityProfileSchema.parse(city.profile);

  const measured = new Map<string, (typeof profile.gettingAround)[number]>();
  for (const a of metro.places) {
    const d = await driveTimes({ lat: city.lat, lng: city.lng }, a, metro.zone);
    measured.set(a.name, {
      label: `${a.name} · ${d.miles} mi`,
      value: driveValue(d),
      minutes: { min: d.min, max: d.max },
    });
  }
  const anchorOf = (label: string) => label.split(' · ')[0]?.trim() ?? '';
  const gettingAround = profile.gettingAround.map(
    (row) => measured.get(anchorOf(row.label)) ?? row,
  );
  for (const [i, row] of gettingAround.entries()) {
    const before = profile.gettingAround[i];
    const changed = before?.value !== row.value || before?.label !== row.label;
    console.warn(`${changed ? '→' : ' '} ${row.label}: ${row.value}`);
  }

  if (!apply) {
    console.warn('\n(dry run — pass --apply to write)');
    return;
  }
  const next = cityProfileSchema.parse({ ...profile, gettingAround });
  const { error: upErr } = await sb.from('cities').update({ profile: next }).eq('id', city.id);
  if (upErr) throw new Error(upErr.message);
  console.warn(`\nwritten onto ${slug}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
