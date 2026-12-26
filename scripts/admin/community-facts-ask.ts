/**
 * Asks for the facts of communities alone — no places, no photos — and keeps
 * what is found in `community_facts` (phase1294).
 *
 * The pipeline asks as a community is taken to a film (the `facts` step,
 * `tour-steps/facts.ts`); this is for many that have their films, asked at
 * once. Each answer is put in plain words as it is kept (phase1316). The
 * newest answer is the one a page is made from, so a page follows with
 * `community:profile <slug…> --apply`. A city's and a metro area's are
 * `facts:ask`.
 *
 *   pnpm --filter @percho/web community:facts-ask inman-park ansley-park
 *   pnpm --filter @percho/web community:facts-ask inman-park --dry    # print, keep nothing
 *
 * One Codex run a community, on the plan, about 17k tokens and a minute.
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { askForFacts } from '../../apps/web/lib/communities/facts-ask.js';

const ARGS = process.argv.slice(2);
const DRY = ARGS.includes('--dry');
const SLUGS = ARGS.filter((a) => !a.startsWith('--'));
const AT_ONCE = 12;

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
    const { rows, seconds, tokens } = await askForFacts(sb, c, { keep: !DRY });
    console.log(`${slug}: ${rows.length} facts, ${seconds} s, ${tokens ?? '?'} tokens`);
    if (DRY)
      for (const r of rows)
        console.log(`    ${r.side === 'good' ? '+' : '−'} ${r.line} ← ${r.source}`);
  };
  await Promise.all(
    Array.from({ length: Math.min(AT_ONCE, queue.length) }, async () => {
      for (let slug = queue.shift(); slug; slug = queue.shift()) {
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
