/**
 * Re-read every live FMLS listing from the Bridge API and bring the Percho
 * listing into line: update what the feed changed, withdraw what may no
 * longer be shown.
 *
 * Why (phase545): FMLS listings were snapshots of the day they were imported.
 * FMLS's display rule (2026-12-01) lets only certain statuses be shown and
 * none whose Internet display flag is off, and VOW 12.3(h) dates every
 * listing by its last update from FMLS — both need a job that keeps reading.
 *
 * For each `listings` row with `source = 'fmls_bridge'` and `status = 'active'`:
 *   - still Active / Active Under Contract / Pending and displayable → price,
 *     beds, baths, area, remarks, listing agent and office, `home_details`
 *     rewritten from the feed, `fmls_synced_at` stamped. Rules in
 *     `apps/web/lib/mls/listing-refresh.ts`.
 *   - anything else, or gone from the feed → `status = 'inactive'`. The row,
 *     its photos and its films stay; nothing is deleted.
 *
 * What it does not do:
 *   - Bring a withdrawn listing back. It only reads active rows, so a home
 *     that returns to Active is re-listed by `import-bridge-listings.ts`.
 *   - Touch photos or films. A gallery the agent changed stays as imported.
 *   - Import new listings.
 *
 * Fail-safe: before any row is judged, the feed must look like the live
 * dataset (≥ MIN_LIVE_ACTIVE Active rows) — the token has fallen back to
 * FMLS's ~1,200-row test set before, where every live home reads as "gone".
 * And every listing is read before any is written: if all of several read as
 * gone, that is a wrong dataset, not that many withdrawals. A failed check
 * changes nothing; a failed request leaves that one listing as it was. Both
 * exit non-zero.
 *
 * Usage (repo-root .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 * BRIDGE_SERVER_TOKEN, BRIDGE_DATASET_ID):
 *   pnpm --filter @percho/web fmls:refresh
 *   pnpm --filter @percho/web fmls:refresh --apply
 *
 * DRY RUN BY DEFAULT. Scheduled by `com.percho.fmls-refresh.plist` (beside
 * this file), which passes --apply:
 *   cp scripts/admin/com.percho.fmls-refresh.plist ~/Library/LaunchAgents/
 *   launchctl load ~/Library/LaunchAgents/com.percho.fmls-refresh.plist
 *   launchctl kickstart gui/$(id -u)/com.percho.fmls-refresh   # run now
 *   tail ~/Library/Logs/percho-fmls-refresh.log
 */

import { existsSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { BridgeClient } from '../../apps/web/lib/mls/bridge-client.js';
import { type BridgeListingRow, decideRefresh } from '../../apps/web/lib/mls/listing-refresh.js';

const APPLY = process.argv.includes('--apply');
/** The live feed has ~39,000 Active rows; the test dataset ~1,200 rows in all. */
const MIN_LIVE_ACTIVE = 10_000;
const PAGE = 1000;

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
const sb = createClient(url, key, { auth: { persistSession: false } });
const bridge = new BridgeClient();

interface LiveListing {
  id: string;
  source_id: string;
  mls_number: string | null;
  price: number | null;
}

async function liveListings(): Promise<LiveListing[]> {
  const rows: LiveListing[] = [];
  // PostgREST answers at most 1000 rows a request; page until a short one.
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await sb
      .from('listings')
      .select('id, source_id, mls_number, price')
      .eq('source', 'fmls_bridge')
      .eq('status', 'active')
      .not('source_id', 'is', null)
      .order('id')
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`listings read failed: ${error.message}`);
    rows.push(...((data ?? []) as LiveListing[]));
    if (!data || data.length < PAGE) return rows;
  }
}

const labelOf = (l: LiveListing) => `#${l.mls_number ?? '?'} (${l.id.slice(0, 8)})`;

async function main() {
  const stamp = new Date().toISOString();
  const listings = await liveListings();
  console.log(`[${stamp}] ${listings.length} live FMLS listing(s)${APPLY ? '' : ' — DRY RUN'}`);
  if (listings.length === 0) return;

  const probe = await bridge.listProperties({ raw: "StandardStatus eq 'Active'" }, 1, 0);
  const activeInFeed = probe['@odata.count'] ?? 0;
  if (activeInFeed < MIN_LIVE_ACTIVE) {
    throw new Error(
      `feed has ${activeInFeed} Active rows (< ${MIN_LIVE_ACTIVE}) — not the live dataset; nothing changed`,
    );
  }

  // Read everything before writing anything: the answers are judged together.
  const read: Array<{ l: LiveListing; row: BridgeListingRow | null }> = [];
  let failed = 0;
  for (const l of listings) {
    try {
      const row = (await bridge.getProperty(l.source_id)) as unknown as BridgeListingRow | null;
      read.push({ l, row });
    } catch (e) {
      // This listing stays as it was; the next run reads it again.
      console.error(`  ${labelOf(l)}: FAILED — ${e instanceof Error ? e.message : e}`);
      failed++;
    }
  }
  if (read.length > 1 && read.every((r) => r.row === null)) {
    throw new Error(
      `all ${read.length} listings read as gone from the feed — wrong dataset, not ${read.length} withdrawals; nothing changed`,
    );
  }

  let updated = 0;
  let withdrawn = 0;
  for (const { l, row } of read) {
    const decision = decideRefresh(row);
    const change =
      decision.action === 'withdraw'
        ? { status: 'inactive' }
        : { ...decision.fields, fmls_synced_at: stamp };
    if (decision.action === 'withdraw') {
      console.log(`  ${labelOf(l)}: WITHDRAW — ${decision.reason}`);
      withdrawn++;
    } else {
      const { price } = decision.fields;
      const priceNote = price !== l.price ? `, price ${l.price ?? '—'} → ${price ?? '—'}` : '';
      console.log(`  ${labelOf(l)}: ${row?.StandardStatus}${priceNote}`);
      updated++;
    }
    if (!APPLY) continue;
    const { error } = await sb.from('listings').update(change).eq('id', l.id);
    if (error) {
      console.error(`  ${labelOf(l)}: WRITE FAILED — ${error.message}`);
      failed++;
    }
  }
  console.log(`  done: ${updated} updated, ${withdrawn} withdrawn, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
