/**
 * Add a city to the film pipeline (phase843) — the admin page's "Add city",
 * from a terminal. See `apps/web/lib/cities/add-city.ts`.
 *
 * Usage, from apps/web (source .env.local first):
 *   pnpm city:add "Roswell" GA
 *
 * Then: pnpm tour roswell-ga --city        (research → resolve → photos)
 *       pnpm city:photos roswell-ga topup  (more photos; then --steps tag)
 *       pnpm tour roswell-ga --city --steps profile,script,plan,generate,assemble --off-air
 *       pnpm film:review page <name> roswell-ga --city
 *
 * Runs as service role from scripts/admin/, invoked by hand (CLAUDE.md §3).
 */
import { createClient } from '@supabase/supabase-js';
import { addCity } from '../../apps/web/lib/cities/add-city';

async function main() {
  const [name, state] = process.argv.slice(2);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  if (!name || !state) throw new Error('Usage: pnpm city:add "<City>" <ST>');
  // biome-ignore lint/suspicious/noExplicitAny: the lib takes TourDb
  const result = await addCity(createClient(url, key) as any, { name, state });
  if ('error' in result) throw new Error(result.message);
  console.log(`${result.slug} added (inactive until its film is on show) — ${result.id}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
