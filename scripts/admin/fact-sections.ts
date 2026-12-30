/**
 * Says which section of the Explore page each of a community's facts goes
 * under, for communities whose facts were asked before the ask did it itself
 * (phase1530; `lib/communities/fact-sections.ts`).
 *
 *   pnpm --filter @percho/web facts:sections windward vickery --dry   # print, keep nothing
 *   pnpm --filter @percho/web facts:sections windward vickery
 *   pnpm --filter @percho/web facts:sections --missing                # every community with a fact not asked about
 *
 * One Codex run a community, on the plan, about six seconds: nothing is
 * searched and no fact is reworded. A community asked again is answered again.
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { keepSections, sortFacts, toSort } from '../../apps/web/lib/communities/fact-sections.js';
import { newestAnswer, readFactsOf } from '../../apps/web/lib/communities/facts-store.js';
import { stamp } from '../../apps/web/lib/content/stamps.js';
import { RESEARCH_CODEX_MODEL } from '../../apps/web/lib/insights/codex.js';

const ARGS = process.argv.slice(2);
const DRY = ARGS.includes('--dry');
const MISSING = ARGS.includes('--missing');
/** With --dry: where to write what was answered, as JSON. */
const OUT = ARGS.find((a) => a.startsWith('--out='))?.slice(6);
const SLUGS = ARGS.filter((a) => !a.startsWith('--'));
const AT_ONCE = 8;

// A workspace worktree has no .env.local of its own: the reference worktree's is read.
for (const file of [
  join(process.cwd(), '../../.env.local'),
  join(homedir(), 'Workspace', 'Percho', '.env.local'),
]) {
  if (!existsSync(file)) continue;
  for (const m of readFileSync(file, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^["']|["']$/g, '');
    }
  }
}

interface Place {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  state: string | null;
}

async function main() {
  if (SLUGS.length === 0 && !MISSING) {
    console.error(
      'Usage: facts:sections <slug> [<slug> …] [--dry [--out=<file.json>]] | --missing',
    );
    process.exit(1);
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required.');
  const sb = createClient(url, serviceKey, { auth: { persistSession: false } });

  const places: Place[] = [];
  if (MISSING) {
    // Every community with a printed fact that has no section yet.
    const ids = new Set<string>();
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb
        .from('community_facts')
        .select('community_id')
        .is('section', null)
        .is('left_out', null)
        .not('plain_line', 'is', null)
        .order('community_id')
        .order('answer')
        .order('side')
        .order('place')
        .range(from, from + 999);
      if (error) throw new Error(error.message);
      for (const r of data ?? []) ids.add(r.community_id as string);
      if (!data || data.length < 1000) break;
    }
    const all = [...ids];
    for (let i = 0; i < all.length; i += 200) {
      const { data, error } = await sb
        .from('communities')
        .select('id, slug, name, city, state')
        .in('id', all.slice(i, i + 200));
      if (error) throw new Error(error.message);
      places.push(...((data ?? []) as Place[]));
    }
  } else {
    const { data, error } = await sb
      .from('communities')
      .select('id, slug, name, city, state')
      .in('slug', [...new Set(SLUGS)]);
    if (error) throw new Error(error.message);
    places.push(...((data ?? []) as Place[]));
    const none = SLUGS.filter((s) => !places.some((p) => p.slug === s));
    if (none.length > 0) throw new Error(`no such community: ${none.join(' ')}`);
  }
  console.log(`${places.length} communities${DRY ? ', nothing kept' : ''}`);

  const queue = [...places];
  const failed: string[] = [];
  const found: Record<string, unknown> = {};
  const tally: Record<string, number> = {};
  const one = async (c: Place) => {
    const rows = newestAnswer(await readFactsOf(sb, 'community', c.id));
    const began = Date.now();
    const { asked, unanswered } = await sortFacts(c, rows);
    if (asked === 0) throw new Error('no facts on its page');
    if (!DRY) {
      await keepSections(sb, c.id, rows);
      if (unanswered === 0)
        await stamp(sb, { level: 'community', placeId: c.id, model: RESEARCH_CODEX_MODEL }, [
          'facts.section',
        ]);
    }
    const facts = toSort(rows);
    for (const f of facts) tally[f.row.section ?? '?'] = (tally[f.row.section ?? '?'] ?? 0) + 1;
    console.log(
      `${c.slug}: ${asked} facts, ${Math.round((Date.now() - began) / 1000)} s${unanswered ? `, ${unanswered} not answered` : ''}`,
    );
    if (DRY || !MISSING)
      for (const f of facts)
        console.log(
          `    ${(f.row.section ?? '?').padEnd(15)}${f.side === 'good' ? '+' : '−'} ${f.line}`,
        );
    found[c.slug] = {
      name: c.name,
      city: c.city,
      facts: facts.map(({ row, ...f }) => ({
        ...f,
        section: row.section ?? null,
      })),
    };
    if (unanswered > 0) throw new Error(`${unanswered} facts not answered`);
  };
  await Promise.all(
    Array.from({ length: Math.min(AT_ONCE, queue.length) }, async () => {
      for (let c = queue.shift(); c; c = queue.shift()) {
        try {
          await one(c);
        } catch (err) {
          failed.push(c.slug);
          console.warn(`${c.slug}: FAILED ${err instanceof Error ? err.message : err}`);
        }
      }
    }),
  );
  if (OUT) writeFileSync(OUT, JSON.stringify(found, null, 1));
  console.log(
    Object.entries(tally)
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `${k} ${n}`)
      .join(' · '),
  );
  if (failed.length > 0) throw new Error(`${failed.length} not done: ${failed.join(' ')}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
