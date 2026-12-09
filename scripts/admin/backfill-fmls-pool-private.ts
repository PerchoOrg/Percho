/**
 * Records `attribution.fmls.pool_private` on FMLS gallery photos ingested
 * before the `listings` step wrote it (phase840), so the plan's
 * `isPrivatePoolPhoto` sees them too. Metadata only: no photo's status, file
 * or row changes otherwise. One feed read per listing.
 *
 * Usage, from apps/web:
 *   pnpm exec tsx ../../scripts/admin/backfill-fmls-pool-private.ts [--dry]
 */
import { createClient } from '@supabase/supabase-js';
import { BridgeClient } from '../../apps/web/lib/mls/bridge-client';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY)
  throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
const sb = createClient(URL, KEY);
const DRY = process.argv.includes('--dry');

type Row = {
  id: string;
  attribution: { fmls?: Record<string, unknown> } & Record<string, unknown>;
};

async function main() {
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from('poi_photos')
      .select('id, attribution')
      .not('attribution->fmls', 'is', null)
      .order('id')
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as Row[]));
    if ((data ?? []).length < 1000) break;
  }
  const todo = rows.filter((r) => r.attribution.fmls && !('pool_private' in r.attribution.fmls));
  const byListing = new Map<string, Row[]>();
  for (const r of todo) {
    const key = String(r.attribution.fmls?.listing_key ?? '');
    if (!key) continue;
    byListing.set(key, [...(byListing.get(key) ?? []), r]);
  }
  console.log(
    `${rows.length} FMLS photos, ${todo.length} without the flag, ${byListing.size} listings`,
  );

  const feed = new BridgeClient();
  let updated = 0;
  let privatePools = 0;
  for (const [key, photos] of byListing) {
    const listing = await feed.getProperty(key);
    const value = listing ? (listing.PoolPrivateYN ?? null) : null;
    if (value === true) privatePools += photos.length;
    if (DRY) continue;
    for (const p of photos) {
      const attribution = {
        ...p.attribution,
        fmls: { ...p.attribution.fmls, pool_private: value },
      };
      const { error } = await sb.from('poi_photos').update({ attribution }).eq('id', p.id);
      if (error) throw new Error(`${p.id}: ${error.message}`);
      updated += 1;
    }
  }
  console.log(
    `${DRY ? 'would update' : 'updated'} ${DRY ? todo.length : updated}; on listings with a private pool: ${privatePools}`,
  );
}

main();
