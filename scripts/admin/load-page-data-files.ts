/**
 * Put the four files a community's page was computed from into the database,
 * once (phase1306; table `community_page_data`, `lib/communities/page-data.ts`).
 *
 * `community-safety.json`, `-values.json`, `-highway.json` and `-commute.json`
 * were written where the importers ran. The current ones were uncommitted
 * files in the reference checkout, several times the size of git's — run this
 * THERE, so it reads those:
 *
 *   pnpm --filter @percho/web exec tsx ../../scripts/admin/load-page-data-files.ts            # dry: counts
 *   pnpm --filter @percho/web exec tsx ../../scripts/admin/load-page-data-files.ts --apply
 *   … --dir <folder>      read the files from another folder (a backup)
 *
 * A row already in the table is left as it is unless the file's differs, and
 * nothing is removed: a community in the table and not in a file stays. A slug
 * no community has is reported and passed over. Safe to run twice.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { PAGE_DATA_KINDS, openPageData } from '../../apps/web/lib/communities/page-data.js';

const here = dirname(fileURLToPath(import.meta.url));
const ARGS = process.argv.slice(2);
const APPLY = ARGS.includes('--apply');
const at = ARGS.indexOf('--dir');
const DIR = at >= 0 && ARGS[at + 1] ? (ARGS[at + 1] as string) : join(here, 'data');

for (const p of [join(here, '../../.env.local'), join(here, '../../apps/web/.env.local')]) {
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m?.[1] && !process.env[m[1]]) process.env[m[1]] = (m[2] ?? '').replace(/^["']|["']$/g, '');
  }
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  const sb = createClient(url, key, { auth: { persistSession: false } });

  const known = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from('communities')
      .select('slug')
      .order('slug')
      .range(from, from + 999);
    if (error) throw new Error(`communities: ${error.message}`);
    for (const c of data ?? []) known.add(c.slug as string);
    if ((data ?? []).length < 1000) break;
  }

  console.log(`from ${DIR}${APPLY ? '' : ' (dry: nothing is written)'}`);
  for (const kind of PAGE_DATA_KINDS) {
    const file = join(DIR, `community-${kind}.json`);
    if (!existsSync(file)) {
      console.log(`${kind}: no ${file} — passed over`);
      continue;
    }
    const stored = JSON.parse(readFileSync(file, 'utf8')) as {
      asOf?: string;
      communities: Record<string, unknown>;
    };
    const kept = await openPageData<unknown>(sb, kind);
    const before = Object.keys(kept.communities).length;
    const strangers: string[] = [];
    let differ = 0;
    for (const [slug, facts] of Object.entries(stored.communities)) {
      if (!known.has(slug)) {
        strangers.push(slug);
        continue;
      }
      if (JSON.stringify(kept.communities[slug]) !== JSON.stringify(facts)) differ += 1;
      kept.communities[slug] = facts;
    }
    const inFile = Object.keys(stored.communities).length;
    const odd =
      strangers.length > 0
        ? `; ${strangers.length} of no community: ${strangers.slice(0, 8).join(', ')}${strangers.length > 8 ? ' …' : ''}`
        : '';
    console.log(
      `${kind}: ${inFile} in the file (as of ${stored.asOf ?? '—'}), ${before} in the table, ${differ} to write${odd}`,
    );
    if (!APPLY) continue;
    // The day the file was last written, where it says: a drive's "as of" is printed.
    const asOf = /^\d{4}-\d{2}-\d{2}$/.test(stored.asOf ?? '')
      ? `${stored.asOf}T00:00:00Z`
      : undefined;
    const { written } = await kept.save({ asOf });
    console.log(`  wrote ${written}; ${Object.keys(kept.communities).length} in the table now`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
