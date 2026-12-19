/**
 * Gives an unincorporated community with no city the postal city its ZIP's
 * other unincorporated communities carry (phase1068.4).
 *
 * The `explore` step stops a film on a community with no city (phase527).
 * Inside a city's limits it sets the city itself (phase1034, `cityToCarry`);
 * outside every limit it keeps the row's city — the postal one, what people
 * there call it (Hamilton Mill, Dacula) — and a row with none stops. 630 did
 * on 2026-12-19 (Gwinnett, Cobb, DeKalb, Forsyth). Owner: 「都按照你建议的做」.
 *
 * The postal city is read from our own rows, not guessed: of the communities
 * in the same ZIP that are also outside every city's limits and have a city,
 * the one most of them carry. A row in a ZIP with no such neighbour is left
 * as it is and listed. Rows inside a city's limits are left to `explore`.
 *
 * Only rows with no city are written (`city is null` on the update too), so a
 * re-run never overwrites. Free: no outside call. `--apply` writes the ids it
 * changed to /tmp so the change can be taken back.
 * The 2026-12-19 run's ids, by city: `data/backfill-community-city-2026-12-19.json`.
 *
 *   pnpm --filter @percho/web exec tsx ../../scripts/admin/backfill-community-city.ts [--apply]
 *
 * Runs as service role from scripts/admin/, invoked by hand (CLAUDE.md §3).
 */
import { writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { type CityLimits, cityOfPoint } from '../../apps/web/lib/communities/city-of-point.js';

const PAGE = 1000;
const CHUNK = 200;

interface Row {
  id: string;
  name: string;
  city: string | null;
  zip: string | null;
  lat: number | null;
  lng: number | null;
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name}. Source .env.local first.`);
  return v;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const sb = createClient(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
  );

  const { data: limits, error: citiesError } = await sb.from('cities').select('name, boundary');
  if (citiesError) throw new Error(citiesError.message);
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await sb
      .from('communities')
      .select('id, name, city, zip, lat, lng')
      .order('id')
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < PAGE) break;
  }

  const outside = (r: Row) =>
    r.lat !== null && r.lng !== null && !cityOfPoint(r.lng, r.lat, (limits ?? []) as CityLimits[]);

  // What the ZIP's unincorporated communities are called.
  const votes = new Map<string, Map<string, number>>();
  for (const r of rows) {
    if (!r.city?.trim() || !r.zip || !outside(r)) continue;
    const byCity = votes.get(r.zip) ?? new Map<string, number>();
    byCity.set(r.city, (byCity.get(r.city) ?? 0) + 1);
    votes.set(r.zip, byCity);
  }

  const targets = rows.filter((r) => !r.city?.trim() && outside(r));
  const chosen = new Map<string, string[]>();
  const close: string[] = [];
  const left: string[] = [];
  for (const r of targets) {
    const ranked = [...(r.zip ? (votes.get(r.zip) ?? new Map<string, number>()) : [])].sort(
      (a, b) => b[1] - a[1],
    );
    const [top, second] = ranked;
    if (!top) {
      left.push(`${r.name} (${r.zip ?? 'no ZIP'})`);
      continue;
    }
    const total = ranked.reduce((s, [, n]) => s + n, 0);
    if (second && top[1] / total < 0.6)
      close.push(`${r.name} ${r.zip}: ${ranked.map(([c, n]) => `${c} ${n}`).join(', ')}`);
    chosen.set(top[0], [...(chosen.get(top[0]) ?? []), r.id]);
  }

  const filled = [...chosen.values()].reduce((s, ids) => s + ids.length, 0);
  console.log(
    `unincorporated with no city: ${targets.length}; filled: ${filled}; left: ${left.length}`,
  );
  console.log(
    [...chosen]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([c, ids]) => `${c} ${ids.length}`)
      .join(' · '),
  );
  if (close.length > 0)
    console.log(`\nunder 60% of the ZIP's votes (${close.length}):\n  ${close.join('\n  ')}`);
  if (left.length > 0)
    console.log(`\nleft, no neighbour to read (${left.length}):\n  ${left.join('\n  ')}`);
  if (!apply) {
    console.log('\ndry run — --apply to write');
    return;
  }

  for (const [city, ids] of chosen) {
    for (let i = 0; i < ids.length; i += CHUNK) {
      const { error } = await sb
        .from('communities')
        .update({ city })
        .in('id', ids.slice(i, i + CHUNK))
        .is('city', null);
      if (error) throw new Error(error.message);
    }
  }
  const file = `/tmp/backfill-community-city-${Date.now()}.json`;
  writeFileSync(file, JSON.stringify(Object.fromEntries(chosen), null, 1));
  console.log(`\nwritten; ids by city in ${file} (to take it back: set city null on them)`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
