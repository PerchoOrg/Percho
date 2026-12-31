/**
 * Count what Percho covers and draw the map of it, for the site's Agents page:
 * the one row of `site_coverage` (phase1623). What each count is stands in the
 * migration; the map is `apps/web/lib/site/coverage-map.ts`.
 *
 * A place has a tour when its board is on show, and a photo card when it is in
 * `basic_card_places`, which leaves out those with a tour. A neighborhood
 * recorded as several plats is one (`oneACommunity`), as Search has it.
 *
 * Fail-safe: nothing is written when a count is under nine tenths of the one
 * kept. A read that came short looks like that, and the day's own changes do
 * not; `--force` writes it all the same.
 *
 * Usage (repo-root .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY):
 *   pnpm --filter @percho/web site:coverage                  # count, print
 *   pnpm --filter @percho/web site:coverage --apply          # …and write
 *   … --map /tmp/map.svg                                     # …and save the picture
 *
 * DRY RUN BY DEFAULT. Scheduled every night by `com.percho.site-coverage.plist`
 * (beside this file):
 *   cp scripts/admin/com.percho.site-coverage.plist ~/Library/LaunchAgents/
 *   launchctl load ~/Library/LaunchAgents/com.percho.site-coverage.plist
 *   tail ~/Library/Logs/percho-site-coverage.log
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { oneACommunity } from '../../apps/web/lib/basic-cards/found.js';
import { coverageMap } from '../../apps/web/lib/site/coverage-map.js';
import type { Database } from '../../apps/web/lib/supabase/database.types.js';
import { readAllPages, readByIds } from '../../apps/web/lib/supabase/paginate.js';
import { communityFactsSchema } from '../../apps/web/lib/zod/community-profile.js';

const APPLY = process.argv.includes('--apply');
const FORCE = process.argv.includes('--force');
const MAP = process.argv.includes('--map') ? process.argv[process.argv.indexOf('--map') + 1] : null;

// Fill missing vars from .env.local (run from apps/web, as the usage says).
for (const p of ['../../.env.local', '.env.local']) {
  if (!existsSync(p)) continue;
  for (const m of readFileSync(p, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not found in .env.local');
  process.exit(1);
}
const sb = createClient<Database>(url, key, {
  auth: { persistSession: false },
});

async function main() {
  const [shown, cards, facts] = await Promise.all([
    readAllPages((from, to) =>
      sb
        .from('film_boards')
        .select('id, community_id, city_id, metro_area_id')
        .eq('state', 'show')
        .order('id')
        .range(from, to),
    ),
    readAllPages((from, to) =>
      sb
        .from('basic_card_places')
        .select('level, place_id, name, city, state, lat, lng')
        .order('size', { ascending: false, nullsFirst: false })
        .order('place_id')
        .range(from, to),
    ),
    readAllPages((from, to) =>
      sb
        .from('communities')
        .select('id, facts:profile->facts')
        .not('profile->facts', 'is', null)
        .order('id')
        .range(from, to),
    ),
  ]);
  const ids = (of: 'community_id' | 'city_id' | 'metro_area_id') => [
    ...new Set(shown.flatMap((b) => b[of] ?? [])),
  ];
  const [filmed, filmedCities] = await Promise.all([
    readByIds(ids('community_id'), (batch, from, to) =>
      sb
        .from('communities')
        .select('id, name, city, lat, lng')
        .in('id', batch)
        .order('id')
        .range(from, to),
    ),
    readByIds(ids('city_id'), (batch, from, to) =>
      sb
        .from('cities')
        .select('id, name, state, lat, lng')
        .in('id', batch)
        .order('id')
        .range(from, to),
    ),
  ]);

  const carded = (level: string) =>
    cards.flatMap((c) => (c.level === level && c.name ? [{ ...c, name: c.name }] : []));
  const once = oneACommunity(carded('community'), filmed);
  const cityCards = carded('city');
  const counts = {
    neighborhoods: filmed.length + once.length,
    tours: filmed.length + filmedCities.length,
    facts: facts.reduce((n, p) => {
      const read = communityFactsSchema.safeParse(p.facts);
      return read.success ? n + read.data.good.length + read.data.watch.length : n;
    }, 0),
    cities: filmedCities.length + cityCards.length,
    areas: ids('metro_area_id').length + carded('area').length,
  };
  const placed = <T extends { lat: number | null; lng: number | null }>(rows: readonly T[]) =>
    rows.flatMap((r) =>
      r.lat !== null && r.lng !== null ? [{ ...r, lat: r.lat, lng: r.lng }] : [],
    );
  const map = coverageMap({
    tours: placed([...filmed, ...filmedCities]),
    cards: placed(once),
    cities: placed([...filmedCities, ...cityCards].filter((c) => c.state === 'GA')),
  });
  console.log(
    `[site-coverage] ${new Date().toISOString()}`,
    counts,
    `${filmed.length} neighborhoods and ${filmedCities.length} cities with a tour;`,
    `map ${Math.round(map.length / 1024)} KB`,
  );
  if (MAP) writeFileSync(MAP, map);

  if (APPLY) {
    const { data: kept, error } = await sb
      .from('site_coverage')
      .select('neighborhoods, tours, facts, cities, areas')
      .maybeSingle();
    if (error) throw new Error(`site_coverage: ${error.message}`);
    const short = kept
      ? (Object.keys(counts) as (keyof typeof counts)[]).filter((k) => counts[k] < kept[k] * 0.9)
      : [];
    if (short.length > 0 && !FORCE) {
      console.error('[site-coverage] not written, far under what is kept:', short, kept);
      process.exit(1);
    }
    const wrote = await sb
      .from('site_coverage')
      .upsert({ id: true, ...counts, map, made_at: new Date().toISOString() });
    if (wrote.error) throw new Error(`site_coverage: ${wrote.error.message}`);
    console.log('[site-coverage] written');
  }
}

main().catch((err) => {
  console.error('[site-coverage]', err instanceof Error ? err.message : err);
  process.exit(1);
});
