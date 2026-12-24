/**
 * Give the film targets that had no Percho row a row each (phase1223).
 *
 * Owner 2026-12-24, told that 96 phase-1 targets could not be researched
 * because Percho had no such community: 「做1」 — make the rows. Every other
 * row came from the Nextdoor seed or a county's plats; these are subdivisions,
 * new communities and buildings that FMLS sells homes in and neither names.
 *
 * The rows are the list in `data/target-communities.json`, written once from
 * the targets and read by a person: the target's name (its "At" / "On" put
 * right), a free slug, its city and county, and the middle of its FMLS sales
 * as its place. Ten targets had a row of another name standing where they are
 * (The Realm Master Condo for Realm, Village at Brooks for Brooks Village,
 * Summerhill Tract …). The owner left those to me (「名字你来定」, phase1224):
 * eight get a row under the name FMLS sells them by — the other row is a
 * county's name for a building or a tract, or a part of the place — and two,
 * whose own row stands a few kilometres from their sales, are `pinned` to it.
 *
 * A row is `source: 'agent'` (made by hand, as Fripp Island's), active, with
 * no boundary. It is not added when its slug is taken, or when a row of its
 * name already stands within three kilometres. `community:profile <slug…>
 * --apply` writes its page; `research-loop.ts` and `board-loop.ts` take it
 * from there by themselves.
 *
 * Usage (from apps/web; the environment is the reference worktree's):
 *   pnpm community:add-targets                    # what would be added; writes nothing
 *   pnpm community:add-targets --apply            # add them all
 *   pnpm community:add-targets soleil-belmont-park --apply
 *
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { communityNameIssue } from '../../apps/web/lib/communities/explore-audit.js';
import { normalizeSubdivision } from '../../apps/web/lib/fmls-stats/build.js';
import { SAME_COMMUNITY_KM, kmBetween } from '../../apps/web/lib/fmls-stats/target-queue.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';
import { targetDb } from './target-queue-rows.js';

interface TargetCommunity {
  rank: number;
  fmls_key: string;
  name: string;
  slug: string;
  city: string;
  county: string;
  form: string | null;
  lat: number;
  lng: number;
}

const here = dirname(fileURLToPath(import.meta.url));
const list = JSON.parse(readFileSync(join(here, 'data', 'target-communities.json'), 'utf8')) as {
  communities: TargetCommunity[];
};
const argv = process.argv.slice(2);
const apply = argv.includes('--apply');
const only = new Set(argv.filter((a) => !a.startsWith('--')));
const sb = targetDb();

async function main() {
  const rows = (await readAllPages((from, to) =>
    sb.from('communities').select('id, slug, name, lat, lng').order('id').range(from, to),
  )) as Array<{ slug: string; name: string; lat: number | null; lng: number | null }>;
  const bySlug = new Set(rows.map((r) => r.slug));
  let added = 0;
  for (const t of list.communities) {
    if (only.size > 0 && !only.has(t.slug)) continue;
    const head = `#${t.rank} ${t.name} (${t.city}) → ${t.slug}`;
    if (bySlug.has(t.slug)) {
      console.log(`there ${head}`);
      continue;
    }
    const same = rows.find(
      (r) =>
        r.lat !== null &&
        r.lng !== null &&
        normalizeSubdivision(r.name) === t.fmls_key &&
        // A plat's row is a tract of the place, not the place (Summerhill Tract).
        !communityNameIssue(r.name) &&
        kmBetween(t.lat, t.lng, r.lat, r.lng) <= SAME_COMMUNITY_KM,
    );
    if (same) {
      console.log(`held  ${head} — "${same.name}" (${same.slug}) stands there`);
      continue;
    }
    if (apply) {
      const { error } = await sb.from('communities').insert({
        name: t.name,
        slug: t.slug,
        city: t.city,
        county: t.county,
        state: 'GA',
        lat: t.lat,
        lng: t.lng,
        source: 'agent',
        kind: 'subdivision',
        status: 'active',
      });
      if (error) {
        console.log(`FAIL  ${head} — ${error.message}`);
        continue;
      }
    }
    added += 1;
    console.log(`${apply ? 'added' : 'would add'} ${head}`);
  }
  console.log(`\n${added} ${apply ? 'added' : 'to add (dry run: --apply writes them)'}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
