/**
 * Says which of three heads — Perks, Good to know, Heads up — each of a
 * place's facts is drawn under, for the places whose facts were asked before
 * the ask did it itself (phase1564; `lib/communities/fact-tiers.ts`).
 *
 *   pnpm --filter @percho/web facts:tiers windward marietta-ga --dry   # print, keep nothing
 *   pnpm --filter @percho/web facts:tiers windward marietta-ga
 *   pnpm --filter @percho/web facts:tiers --missing                    # every place with a fact not sorted
 *   pnpm --filter @percho/web facts:tiers --missing --level=city --limit=20
 *
 * One Codex run a place, on the plan, about eight seconds: nothing is
 * searched and no fact is reworded. A place asked again is answered again.
 * A city's and a metro area's page reads its rows as it is asked for; a
 * community's is stored, so `community:profile <slug…> --apply` follows for
 * the ones printed as "on a page" (`--pages=<file>` writes their slugs down).
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { keepTiers, tierFacts, toTier } from '../../apps/web/lib/communities/fact-tiers.js';
import { FACTS_AT, newestAnswer, readFactsOf } from '../../apps/web/lib/communities/facts-store.js';
import type { FactsLevel } from '../../apps/web/lib/communities/wider-facts.js';
import { stamp } from '../../apps/web/lib/content/stamps.js';
import { RESEARCH_CODEX_MODEL } from '../../apps/web/lib/insights/codex.js';

const ARGS = process.argv.slice(2);
const DRY = ARGS.includes('--dry');
const MISSING = ARGS.includes('--missing');
const flagOf = (name: string) =>
  ARGS.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const LEVELS = (['community', 'city', 'area'] as const).filter(
  (l) => !flagOf('level') || flagOf('level') === l,
);
const LIMIT = Number(flagOf('limit') ?? Number.POSITIVE_INFINITY);
const PAGES = flagOf('pages');
const SLUGS = ARGS.filter((a) => !a.startsWith('--'));
const AT_ONCE = 8;
/** Each level's places. */
const PLACES: Record<FactsLevel, string> = {
  community: 'communities',
  city: 'cities',
  area: 'metro_areas',
};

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
  level: FactsLevel;
  id: string;
  slug: string;
  name: string;
  city?: string | null;
  state: string | null;
  /** A community's: its stored page prints facts, so it has to be written again. */
  onPage?: boolean;
}

async function main() {
  if ((SLUGS.length === 0) === !MISSING || LEVELS.length === 0) {
    console.error(
      'Usage: facts:tiers <slug> [<slug> …] [--dry] | --missing [--level=community|city|area] [--limit=<n>] [--pages=<file>]',
    );
    process.exit(1);
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required.');
  const sb = createClient(url, serviceKey, { auth: { persistSession: false } });

  /** The places of a level, by a column. */
  const placesBy = async (level: FactsLevel, column: 'id' | 'slug', values: readonly string[]) => {
    const out: Place[] = [];
    const columns: string =
      level === 'community'
        ? 'id, slug, name, city, state, first:profile->facts->good->0->line, other:profile->facts->watch->0->line'
        : 'id, slug, name, state';
    for (let i = 0; i < values.length; i += 100) {
      const { data, error } = await sb
        .from(PLACES[level])
        .select(columns)
        .in(column, values.slice(i, i + 100));
      if (error) throw new Error(`${PLACES[level]}: ${error.message}`);
      for (const r of (data ?? []) as unknown as (Place & { first?: string; other?: string })[])
        out.push({
          level,
          id: r.id,
          slug: r.slug,
          name: r.name,
          city: r.city ?? null,
          state: r.state,
          onPage: Boolean(r.first ?? r.other),
        });
    }
    return out;
  };

  const places: Place[] = [];
  for (const level of LEVELS) {
    if (!MISSING) {
      places.push(...(await placesBy(level, 'slug', [...new Set(SLUGS)])));
      continue;
    }
    // Every place with a printed fact that has no head yet.
    const { table, id }: { table: string; id: string } = FACTS_AT[level];
    const ids = new Set<string>();
    for (let from = 0; ; from += 1000) {
      let printed = sb
        .from(table)
        .select(id)
        .is('tier', null)
        .is('left_out', null)
        .not('plain_line', 'is', null);
      // `filter`, not `is`: with one more `is` the type checker gives up (TS2589).
      if (level !== 'community') printed = printed.filter('dropped_at', 'is', null);
      if (level === 'area') printed = printed.filter('topic', 'not.is', null);
      const { data, error } = await printed
        .order(id)
        .order('answer')
        .order('side')
        .order('place')
        .range(from, from + 999);
      if (error) throw new Error(`${table}: ${error.message}`);
      for (const r of (data ?? []) as unknown as Record<string, string>[]) ids.add(r[id] as string);
      if (!data || data.length < 1000) break;
    }
    places.push(...(await placesBy(level, 'id', [...ids])));
  }
  const none = SLUGS.filter((s) => !places.some((p) => p.slug === s));
  if (none.length > 0) throw new Error(`no such place: ${none.join(' ')}`);

  const queue = places.slice(0, LIMIT);
  const count = (l: FactsLevel) => queue.filter((p) => p.level === l).length;
  console.log(
    `${count('community')} communities, ${count('city')} cities, ${count('area')} metro areas${DRY ? ', nothing kept' : ''}`,
  );
  const pages: string[] = [];
  const failed: string[] = [];
  const tally: Record<string, number> = {};
  const one = async (p: Place) => {
    const rows = newestAnswer(await readFactsOf(sb, p.level, p.id));
    const began = Date.now();
    const { asked, unanswered } = await tierFacts(p.level, p, rows);
    if (asked === 0) throw new Error('no facts on its page');
    if (!DRY) {
      await keepTiers(sb, p.level, p.id, rows);
      if (p.level === 'community' && p.onPage) pages.push(p.slug);
      if (unanswered === 0)
        await stamp(sb, { level: p.level, placeId: p.id, model: RESEARCH_CODEX_MODEL }, [
          'facts.tier',
        ]);
    }
    const facts = toTier(p.level, rows).map((f) => f.row);
    for (const r of facts) {
      const key = `${r.plain_side ?? r.side} → ${r.tier ?? '?'}`;
      tally[key] = (tally[key] ?? 0) + 1;
    }
    console.log(
      `${p.slug}: ${asked} facts, ${Math.round((Date.now() - began) / 1000)} s${unanswered ? `, ${unanswered} not answered` : ''}`,
    );
    if (!MISSING)
      for (const tier of ['perk', 'heads_up', 'know'] as const)
        for (const r of facts
          .filter((f) => f.tier === tier)
          .sort((a, b) => (a.tier_rank ?? 0) - (b.tier_rank ?? 0)))
          console.log(
            `    ${tier.padEnd(9)}${(r.plain_side ?? r.side) === 'good' ? '+' : '−'} ${r.plain_line}`,
          );
    if (unanswered > 0) throw new Error(`${unanswered} facts not answered`);
  };
  await Promise.all(
    Array.from({ length: Math.min(AT_ONCE, queue.length) }, async () => {
      for (let p = queue.shift(); p; p = queue.shift()) {
        try {
          await one(p);
        } catch (err) {
          failed.push(p.slug);
          console.warn(`${p.slug}: FAILED ${err instanceof Error ? err.message : err}`);
        }
      }
    }),
  );
  if (PAGES) writeFileSync(PAGES, pages.join('\n'));
  console.log(
    Object.entries(tally)
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `${k} ${n}`)
      .join(' · '),
  );
  if (!DRY) console.log(`${pages.length} communities on a page: community:profile <slug…> --apply`);
  if (failed.length > 0) throw new Error(`${failed.length} not done: ${failed.join(' ')}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
