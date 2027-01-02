/**
 * Works out each community's drive to the four places of work — Downtown
 * Atlanta, Buckhead, Perimeter Center, the airport — and keeps it in
 * `community_page_data` (`lib/communities/page-data.ts`), which
 * `upsert-community-profile.ts` turns into the profile's `commute` block.
 * Search's "Close to work" finds communities by it.
 *
 * Nothing here is bought and nothing is guessed: it is the drive over
 * OpenStreetMap's roads (`lib/communities/osrm.ts`) from the community's own
 * point. What is kept and why is `lib/communities/commute.ts`.
 *
 *   pnpm --filter @percho/web community:commute edinburgh windward
 *   pnpm --filter @percho/web community:commute --all          # every community
 *   pnpm --filter @percho/web community:commute --all --dry    # print, write nothing
 *
 * Re-running a slug replaces its entry. Then rebuild those profiles:
 *   pnpm --filter @percho/web community:profile edinburgh windward --apply
 */
import { existsSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { ANCHORS } from '../../apps/web/lib/cities/city-drives.js';
import { ANCHOR_PLACE, type Drives, drivesOf } from '../../apps/web/lib/communities/commute.js';
import { drivesTo } from '../../apps/web/lib/communities/osrm.js';
import { openPageData, readPlaced } from '../../apps/web/lib/communities/page-data.js';

const ARGS = process.argv.slice(2);
const ALL = ARGS.includes('--all');
const DRY = ARGS.includes('--dry');
const SLUGS = ARGS.filter((a) => !a.startsWith('--'));
/** Communities routed at once. */
const AT_ONCE = 8;

const PLACES = (ANCHORS.GA ?? []).flatMap((a) => {
  const place = ANCHOR_PLACE[a.name];
  return place ? [{ ...a, place }] : [];
});

function loadEnv() {
  const envPath = new URL('../../.env.local', import.meta.url);
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m?.[1] && m[2] !== undefined && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}

async function main() {
  if (SLUGS.length === 0 && !ALL) {
    console.error('Usage: community:commute <slug> [<slug> …] | --all  [--dry]');
    process.exit(1);
  }
  loadEnv();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required.');
    process.exit(1);
  }
  const sb = createClient(url, serviceKey, { auth: { persistSession: false } });
  const [communities, stored] = await Promise.all([
    readPlaced(sb, ALL ? null : SLUGS),
    openPageData<Drives>(sb, 'commute'),
  ]);

  let found = 0;
  const queue = [...communities];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let c = queue.pop(); c; c = queue.pop()) {
        const drives = drivesOf(
          PLACES.map((p) => p.place),
          await drivesTo(c, PLACES),
        );
        delete stored.communities[c.slug];
        const each = Object.entries(drives);
        if (each.length > 0) {
          stored.communities[c.slug] = drives;
          found += 1;
        }
        if (communities.length <= 10) {
          console.error(`  ${c.slug}: ${each.map(([p, d]) => `${p} ${d.offPeak}`).join(', ')}`);
        }
      }
    }),
  );
  console.error(`[commute] ${found} of ${communities.length} within reach of a place of work`);
  if (DRY) {
    console.error('[commute] dry run, nothing written.');
    return;
  }
  const saved = await stored.save();
  console.error(
    `[commute] ${saved.written} written, ${saved.removed} removed; ${Object.keys(stored.communities).length} kept`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
