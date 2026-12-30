/**
 * Asks for the facts of communities alone — no places, no photos — and keeps
 * what is found in `community_facts` (phase1294).
 *
 * The pipeline asks as a community is taken to a film (the `facts` step,
 * `tour-steps/facts.ts`); this is for many that have their films, asked at
 * once. Each answer comes back in plain words, is held against its pages, and
 * is kept in place of whatever the community had: its facts are its newest
 * answer and no other (phase1342). A page follows with
 * `community:profile <slug…> --apply`. A city's and a metro area's are
 * `facts:ask`.
 *
 *   pnpm --filter @percho/web community:facts-ask inman-park ansley-park
 *   pnpm --filter @percho/web community:facts-ask inman-park --dry    # print, keep nothing
 *   pnpm --filter @percho/web community:facts-ask --batch < slugs.txt  # many: see below
 *
 * `--batch` reads the slugs from stdin, passes over the ones asked before, so
 * that a run that stopped is started again by the same command, asks for no
 * sections (`facts:sections --missing` does, once the column is there), and
 * takes no more places once the plan's week is at WEEK_NEARLY_SPENT.
 *
 * Two Codex runs a community, on the plan: the ask (about 22k tokens, two
 * minutes) and the check (about 9k, half a minute).
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { askForFacts, factsAsked } from '../../apps/web/lib/communities/facts-ask.js';
import { readCodexLimits } from '../../apps/web/lib/insights/codex.js';

const ARGS = process.argv.slice(2);
const DRY = ARGS.includes('--dry');
const BATCH = ARGS.includes('--batch');
const SLUGS = BATCH
  ? readFileSync(0, 'utf8').split(/\s+/).filter(Boolean)
  : ARGS.filter((a) => !a.startsWith('--'));
const AT_ONCE = 12;
/** The week's share past which a batch asks no more: the rest is the films'. */
const WEEK_NEARLY_SPENT = 85;
/** The plan is read again after this many places. */
const READ_EVERY = 20;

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

async function main() {
  if (SLUGS.length === 0) {
    console.error('Usage: community:facts-ask <slug> [<slug> …] [--dry]');
    process.exit(1);
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required.');
  const sb = createClient(url, serviceKey, { auth: { persistSession: false } });
  const queue = [...new Set(SLUGS)];
  const failed: string[] = [];
  const one = async (slug: string) => {
    const { data: c, error } = await sb
      .from('communities')
      .select('id, name, city, state, website')
      .eq('slug', slug)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!c) throw new Error('no such community');
    if (BATCH && (await factsAsked(sb, 'community', c.id))) {
      console.log(`${slug}: asked before`);
      return;
    }
    const { rows, seconds, tokens, checked } = await askForFacts(sb, c, {
      keep: !DRY,
      sections: !BATCH,
    });
    const held = checked
      ? `, check: ${checked.fixed} put right, ${checked.dropped} dropped, ${checked.closed} unread`
      : '';
    console.log(`${slug}: ${rows.length} facts, ${seconds} s, ${tokens ?? '?'} tokens${held}`);
    if (DRY)
      for (const r of rows)
        console.log(`    ${r.side === 'good' ? '+' : '−'} ${r.line} ← ${r.source}`);
  };
  /** Stops the batch once the plan's week is nearly spent. */
  const enoughLeft = async () => {
    const { primary, secondary, allowed } = await readCodexLimits();
    const used = Math.max(primary?.usedPercent ?? 0, secondary?.usedPercent ?? 0);
    console.log(`the Codex plan is at ${used}%, ${queue.length} places to go`);
    if (allowed !== false && used < WEEK_NEARLY_SPENT) return;
    console.warn(`stopped at ${used}%: ${queue.length} places not asked`);
    queue.length = 0;
  };
  if (BATCH) await enoughLeft();
  let taken = 0;
  await Promise.all(
    Array.from({ length: Math.min(AT_ONCE, queue.length) }, async () => {
      for (let slug = queue.shift(); slug; slug = queue.shift()) {
        taken += 1;
        if (BATCH && taken % READ_EVERY === 0) {
          await enoughLeft().catch((err) => console.warn('the plan was not read:', err));
        }
        try {
          await one(slug);
        } catch (err) {
          failed.push(slug);
          console.warn(`${slug}: FAILED ${err instanceof Error ? err.message : err}`);
        }
      }
    }),
  );
  if (failed.length > 0) throw new Error(`${failed.length} not asked: ${failed.join(' ')}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
