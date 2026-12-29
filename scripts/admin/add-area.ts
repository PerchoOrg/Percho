/**
 * Add one area by hand — a metro area, the level above a city — to the film
 * pipeline (phase1262). See `addArea` in `apps/web/lib/cities/add-city.ts`.
 * The country's list is seeded whole by `pnpm area:seed`; this is for an area
 * that is not on it. Its row is in `metro_areas` (phase1303).
 *
 * Usage, from apps/web (source .env.local first):
 *   pnpm area:add "Greater Atlanta" GA Atlanta
 *
 * Then: pnpm tour greater-atlanta-ga --area --steps film   (research … plan, and its board)
 *       pnpm tour greater-atlanta-ga --area --run <id> --steps generate,assemble --no-seedance
 *
 * Runs as service role from scripts/admin/, invoked by hand (CLAUDE.md §3).
 */
import { createClient } from '@supabase/supabase-js';
import { addArea } from '../../apps/web/lib/cities/add-city';

async function main() {
  const [name, state, core] = process.argv.slice(2);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  if (!name || !state || !core) throw new Error('Usage: pnpm area:add "<Area>" <ST> "<Core city>"');
  // biome-ignore lint/suspicious/noExplicitAny: the lib takes TourDb
  const result = await addArea(createClient(url, key) as any, { name, state, core });
  if ('error' in result) throw new Error(result.message);
  console.log(
    `${result.slug} added (an area: on no card until its film is put on show) — ${result.id}`,
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
