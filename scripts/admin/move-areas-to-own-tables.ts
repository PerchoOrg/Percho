/**
 * Move the metro areas that were rows of `cities` into their own tables
 * (phase1303; owner 2026-12-25: 「都会区要有自己的表」).
 *
 * Until now an area was a `cities` row told apart by its geo unit
 * (`area:<slug>`), its runs, places, photo rulings and cuts in the city's
 * tables. This copies each such area and everything of it into `metro_areas`
 * and the `metro_area_*` tables, every row with the id it had, and turns its
 * boards into boards of kind `area` in place — so the film, its board on
 * /review and the run behind it go on as they were.
 *
 * It copies and never deletes: the old `cities` rows and their `city_*` rows
 * stay where they are until the owner says they may go; what is left behind
 * is printed. A row already copied is left as it is (the area's own tables are
 * the ones the pipeline writes from then on), so running it twice changes
 * nothing.
 *
 * Usage, from apps/web (source .env.local first), once the migration is applied:
 *   pnpm exec tsx ../../scripts/admin/move-areas-to-own-tables.ts            # dry: what would move
 *   pnpm exec tsx ../../scripts/admin/move-areas-to-own-tables.ts --apply
 *   pnpm area:seed --apply      # then: their Census code and counties, and the rest of the list
 *
 * Runs as service role from scripts/admin/, invoked by hand (CLAUDE.md §3).
 */
import { createClient } from '@supabase/supabase-js';
import {
  type CityRowOfArea,
  areaRowOf,
  areasAmong,
  asAreaRow,
  boardAsArea,
} from '../../apps/web/lib/cities/area-move';

const APPLY = process.argv.includes('--apply');
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key)
  throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
// biome-ignore lint/suspicious/noExplicitAny: tables are named by a variable here
const sb: any = createClient(url, key);

/** The city's working tables and the area's own, with what orders a paged read. */
const TABLES = [
  { from: 'city_tour_runs', to: 'metro_area_tour_runs', key: 'id', conflict: 'id' },
  { from: 'city_pois', to: 'metro_area_pois', key: 'poi_id', conflict: 'metro_area_id,poi_id' },
  {
    from: 'city_poi_photos',
    to: 'metro_area_poi_photos',
    key: 'poi_photo_id',
    conflict: 'metro_area_id,poi_photo_id',
  },
  // After the runs: a cut names its run.
  { from: 'city_tour_assemblies', to: 'metro_area_tour_assemblies', key: 'id', conflict: 'id' },
] as const;

/** Every row of `table` that is this place's, paged past the API's 1000. */
async function rowsOf(table: string, column: string, id: string, order: string) {
  const out: Array<Record<string, unknown>> = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await sb
      .from(table)
      .select('*')
      .eq(column, id)
      .order(order)
      .range(from, from + 499);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...(data ?? []));
    if ((data ?? []).length < 500) return out;
  }
}

async function countOf(table: string, column: string, id: string): Promise<number | null> {
  const { count, error } = await sb
    .from(table)
    .select('*', { count: 'exact', head: true })
    .eq(column, id);
  return error ? null : (count ?? 0);
}

async function main() {
  const { data: cities, error } = await sb.from('cities').select('*').like('geo_unit_id', 'area:%');
  if (error) throw new Error(`cities: ${error.message}`);
  const areas = areasAmong((cities ?? []) as CityRowOfArea[]);
  if (areas.length === 0) {
    console.log('no area is a row of `cities`: nothing to move');
    return;
  }
  const ready = !(await sb.from('metro_areas').select('id').limit(1)).error;
  if (!ready) {
    console.log('`metro_areas` is not there yet — apply the migration first (pnpm db:push).');
    if (APPLY) process.exit(1);
  }

  for (const area of areas) {
    console.log(`\n${area.name} (${area.slug}, ${area.id})`);
    const there = ready ? await countOf('metro_areas', 'id', area.id) : null;
    // A row of its slug under another id is not this area carried over: stop.
    const { data: other } = ready
      ? await sb.from('metro_areas').select('id').eq('slug', area.slug).neq('id', area.id)
      : { data: [] };
    if ((other ?? []).length > 0) {
      throw new Error(
        `metro_areas already holds ${area.slug} as another row (${other[0].id}) — remove that one first; nothing copied`,
      );
    }
    console.log(`  metro_areas            ${there ? 'already there' : 'to copy'}`);
    if (APPLY && !there) {
      const { error: e } = await sb
        .from('metro_areas')
        .upsert(areaRowOf(area), { onConflict: 'id', ignoreDuplicates: true });
      if (e) throw new Error(`metro_areas: ${e.message}`);
    }
    for (const t of TABLES) {
      const rows = await rowsOf(t.from, 'city_id', area.id, t.key);
      const before = ready ? await countOf(t.to, 'metro_area_id', area.id) : null;
      if (APPLY) {
        // A run's `step_results` is some hundreds of KB: a few rows a request.
        const step = t.from === 'city_tour_runs' ? 2 : 200;
        for (let i = 0; i < rows.length; i += step) {
          const { error: e } = await sb.from(t.to).upsert(
            rows.slice(i, i + step).map((r) => asAreaRow(r as { city_id: string })),
            { onConflict: t.conflict, ignoreDuplicates: true },
          );
          if (e) throw new Error(`${t.to}: ${e.message}`);
        }
      }
      const after = ready ? await countOf(t.to, 'metro_area_id', area.id) : null;
      console.log(
        `  ${t.from.padEnd(22)} ${String(rows.length).padStart(5)} row(s) → ${t.to}: ${before ?? '–'} before, ${after ?? '–'} ${APPLY ? 'after' : 'now'}`,
      );
      if (APPLY && after !== null && after < rows.length) {
        throw new Error(`${t.to}: ${after} of ${rows.length} row(s) there — stopped`);
      }
    }
    // The boards, every version of them, in place: after the area's row is there.
    const { data: boards, error: bErr } = await sb
      .from('film_boards')
      .select('id, version, state')
      .eq('city_id', area.id)
      .order('version');
    if (bErr) throw new Error(`film_boards: ${bErr.message}`);
    const moved = ready ? await countOf('film_boards', 'metro_area_id', area.id) : null;
    if (APPLY && (boards ?? []).length > 0) {
      const { error: e } = await sb
        .from('film_boards')
        .update(boardAsArea(area.id))
        .eq('city_id', area.id);
      if (e) throw new Error(`film_boards: ${e.message}`);
    }
    console.log(
      `  film_boards            ${String((boards ?? []).length).padStart(5)} board(s) of kind city ${APPLY ? 'made' : 'to make'} kind area (${moved ?? '–'} already): ${(
        boards ?? []
      )
        .map((b: { version: number; state: string }) => `v${b.version} ${b.state}`)
        .join(', ')}`,
    );
  }

  console.log(
    `\n${APPLY ? 'Copied' : 'Dry run — nothing written'}. Left where they are, for the owner's word:`,
  );
  for (const area of areas) {
    const left = await Promise.all(TABLES.map((t) => countOf(t.from, 'city_id', area.id)));
    console.log(
      `  cities ${area.slug} (${area.id}) and its ${TABLES.map((t, i) => `${left[i] ?? '?'} ${t.from}`).join(', ')}`,
    );
  }
  if (!APPLY) console.log('\n--apply copies them.');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
