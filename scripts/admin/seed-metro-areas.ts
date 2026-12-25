/**
 * The country's metro areas into `metro_areas` (phase1303).
 *
 * Owner 2026-12-25, of areas added one at a time by hand: 「要cover全国范围」.
 * The list (`scripts/admin/data/metro-areas.json`, written from the Census
 * Bureau's files by `build-metro-areas.py`) is the 100 largest metro areas and
 * the largest of each state they do not reach. This puts it in the table and
 * nothing more: a row made here is `inactive`, on no card, with no film and no
 * money spent — a film starts with `pnpm tour <slug> --area --steps film`.
 *
 * A row already there (by its CBSA code, or by its slug for one made by hand)
 * keeps its name, slug, status, script and point; only the Census Bureau's own
 * fields are written where they differ (`seedChanges`). Safe to run again.
 *
 * Usage, from apps/web (source .env.local first):
 *   pnpm area:seed            # dry: what would be added and changed
 *   pnpm area:seed --apply
 *
 * Runs as service role from scripts/admin/, invoked by hand (CLAUDE.md §3).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import {
  type MetroAreaEntry,
  type SeededArea,
  seedChanges,
} from '../../apps/web/lib/cities/metro-areas';

async function main() {
  const apply = process.argv.includes('--apply');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  const sb = createClient(url, key);
  const list = JSON.parse(readFileSync(resolve(__dirname, 'data/metro-areas.json'), 'utf8')) as {
    source: string;
    areas: MetroAreaEntry[];
  };

  const { data: rows, error } = await sb
    .from('metro_areas')
    .select(
      'id, slug, cbsa_code, census_name, states, counties, core_city, population, population_rank, lat, lng',
    );
  if (error) {
    throw new Error(`metro_areas: ${error.message} — is the migration applied (pnpm db:push)?`);
  }
  // An area still only a row of `cities` (before phase1303) is moved first, with
  // its id and its film: seeded here it would be a second, empty row of its slug.
  const { data: old } = await sb.from('cities').select('slug').like('geo_unit_id', 'area:%');
  const have = new Set((rows ?? []).map((r) => r.slug));
  const unmoved = (old ?? []).map((c) => c.slug as string).filter((slug) => !have.has(slug));
  if (unmoved.length > 0) {
    throw new Error(
      `${unmoved.join(', ')} still only in \`cities\`: run scripts/admin/move-areas-to-own-tables.ts --apply first`,
    );
  }
  const { insert, update } = seedChanges(list.areas, (rows ?? []) as SeededArea[]);

  console.log(
    `${list.areas.length} areas on the list (${list.source}); ${rows?.length ?? 0} in the table`,
  );
  for (const r of insert) console.log(`  add     #${r.population_rank} ${r.name} (${r.slug})`);
  for (const u of update) console.log(`  update  ${u.slug}: ${Object.keys(u.set).join(', ')}`);
  if (insert.length + update.length === 0) {
    console.log('nothing to do');
    return;
  }
  if (!apply) {
    console.log(
      `\ndry run — ${insert.length} to add, ${update.length} to update; --apply writes them`,
    );
    return;
  }
  for (let i = 0; i < insert.length; i += 50) {
    const { error: e } = await sb.from('metro_areas').insert(insert.slice(i, i + 50));
    if (e) throw new Error(`insert: ${e.message}`);
  }
  for (const u of update) {
    const { error: e } = await sb
      .from('metro_areas')
      .update({ ...u.set, updated_at: new Date().toISOString() })
      .eq('id', u.id);
    if (e) throw new Error(`${u.slug}: ${e.message}`);
  }
  console.log(`\n${insert.length} added, ${update.length} updated`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
