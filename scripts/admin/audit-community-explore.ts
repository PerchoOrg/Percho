/**
 * Check that every filmed community's Explore page is complete (phase527).
 *
 * The same rules the pipeline's `explore` step applies before a film is cut
 * (`apps/web/lib/communities/explore-audit.ts`), run over communities whose
 * film is already out — a page can go stale after the fact: a profile rebuilt
 * from an old checkout, a table that lost a city, a site that moved.
 *
 * Read-only. Prints one line per community that has something to say and
 * exits 1 when any page has a blocking issue.
 *
 * Usage, from apps/web:
 *   pnpm community:audit                 # every community with a ready film
 *   pnpm community:audit rivermoore-park vickery
 *   pnpm community:audit --links         # also open every link (slow)
 *
 * `--links` reports a link as dead on 404 / 410 or no answer; a site that
 * refuses a script (403 / 429 — Redfin, Trulia, Zillow, some districts) is
 * counted, not failed.
 *
 * Runs with the service role from scripts/admin/, invoked by hand (CLAUDE.md §3).
 */
import { existsSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { exploreIssues } from '../../apps/web/lib/communities/explore-audit.js';
import { factsAskedAmong } from '../../apps/web/lib/communities/facts-ask.js';

const LINKS = process.argv.includes('--links');
const SLUGS = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

type Row = {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  cover_storage_path: string | null;
  profile: unknown;
};

/** The status a page answers with; 0 when it does not answer twice running. */
async function answer(url: string): Promise<number> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': UA, accept: 'text/html' },
        redirect: 'follow',
        signal: AbortSignal.timeout(20_000),
      });
      return res.status;
    } catch {
      await new Promise((r) => setTimeout(r, 3_000));
    }
  }
  return 0;
}

async function main() {
  const envPath = new URL('../../.env.local', import.meta.url);
  if (existsSync(envPath)) {
    for (const line of readFileSync(envPath, 'utf8').split('\n')) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (m?.[1] && m[2] !== undefined && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
    }
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required.');
    process.exit(1);
  }
  const sb = createClient(url, serviceKey);

  const columns = 'id, slug, name, city, cover_storage_path, profile';
  let rows: Row[];
  if (SLUGS.length > 0) {
    const { data, error } = await sb.from('communities').select(columns).in('slug', SLUGS);
    if (error) throw new Error(error.message);
    rows = (data ?? []) as Row[];
    const missing = SLUGS.filter((s) => !rows.some((r) => r.slug === s));
    if (missing.length > 0) throw new Error(`No community with slug "${missing.join('", "')}"`);
  } else {
    // Percho's own films; an agent's Spotlight plays on a page that has one.
    const { data: films, error } = await sb
      .from('tour_assemblies')
      .select('community_id')
      .eq('status', 'ready')
      .is('agent_film_id', null)
      .not('community_id', 'is', null);
    if (error) throw new Error(error.message);
    const ids = [...new Set((films ?? []).map((f) => f.community_id as string))];
    rows = [];
    for (let i = 0; i < ids.length; i += 100) {
      const { data, error: e } = await sb
        .from('communities')
        .select(columns)
        .in('id', ids.slice(i, i + 100));
      if (e) throw new Error(e.message);
      rows.push(...((data ?? []) as Row[]));
    }
  }
  rows.sort((a, b) => a.slug.localeCompare(b.slug));

  // A page with no facts is held only where the community was never asked (phase1307).
  const asked = await factsAskedAmong(
    sb,
    'community',
    rows.map((r) => r.id),
  );
  let held = 0;
  let warned = 0;
  for (const r of rows) {
    const { blocking, warnings } = exploreIssues(r, { factsAsked: asked.has(r.id) });
    if (blocking.length > 0) held += 1;
    if (warnings.length > 0) warned += 1;
    if (blocking.length > 0) console.log(`FAIL ${r.slug} — ${blocking.join('; ')}`);
    if (warnings.length > 0) console.log(`warn ${r.slug} — ${warnings.join('; ')}`);
  }

  let dead = 0;
  if (LINKS) {
    const where = new Map<string, string[]>();
    for (const r of rows) {
      for (const l of (r.profile as { links?: Array<{ url: string }> } | null)?.links ?? []) {
        where.set(l.url, [...(where.get(l.url) ?? []), r.slug]);
      }
    }
    const queue = [...where.keys()];
    let refused = 0;
    await Promise.all(
      Array.from({ length: 8 }, async () => {
        for (let u = queue.pop(); u; u = queue.pop()) {
          const status = await answer(u);
          if (status === 403 || status === 429) refused += 1;
          else if (status === 0 || status === 404 || status === 410) {
            dead += 1;
            const on = where.get(u) ?? [];
            console.log(
              `DEAD ${status || 'no answer'} ${u} — ${on.slice(0, 3).join(', ')}${on.length > 3 ? ` +${on.length - 3}` : ''}`,
            );
          }
        }
      }),
    );
    console.log(`${where.size} links opened: ${dead} dead, ${refused} refused a script`);
  }

  console.log(
    `${rows.length} communities: ${rows.length - held} complete, ${held} incomplete, ${warned} with warnings`,
  );
  if (held > 0 || dead > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
