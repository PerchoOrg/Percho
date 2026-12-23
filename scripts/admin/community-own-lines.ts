/**
 * Writes, for communities researched before phase1199, what each has that its
 * neighbours do not and what an owner lives with — the lines the side-by-side
 * prints under a place — into `scripts/admin/data/community-own-lines.json`.
 *
 * Why (phase1201): since phase1199 a community's research is asked for these
 * lines in the same call. The communities already filmed were researched
 * before that. Owner, 2026-12-23, asked whether to go over them: 「补」.
 *
 * One Codex call a community, on the plan (`runCodex`, in the ledger; a spent
 * allowance stops the run, nothing is bought instead). The request holds the
 * community's stored research answer, the words its residents use and, where
 * researched, what its dues cover — and no figure from the listing feed. What
 * comes back is held to `cleanOwnLines` before it is kept.
 *
 *   pnpm --filter @percho/web community:own-lines windward three-bridges
 *   pnpm --filter @percho/web community:own-lines --filmed          # every filmed community not in the file yet
 *   pnpm --filter @percho/web community:own-lines --filmed --redo   # those in the file too
 *   pnpm --filter @percho/web community:own-lines windward --dry    # print, write nothing
 *
 * A slug named on the line is always asked again; `--filmed` alone skips the
 * ones the file already holds, so a stopped run picks up where it left off.
 *
 * Runs as service role from scripts/admin/ (CLAUDE.md §3); reads only.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import {
  type OwnLines,
  buildOwnLinesPrompt,
  cleanOwnLines,
} from '../../apps/web/lib/communities/own-lines.js';
import { RESEARCH_CODEX_MODEL, runCodex } from '../../apps/web/lib/insights/codex.js';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = join(here, 'data/community-own-lines.json');
const ARGS = process.argv.slice(2);
const FILMED = ARGS.includes('--filmed');
const REDO = ARGS.includes('--redo');
const DRY = ARGS.includes('--dry');
const SLUGS = ARGS.filter((a) => !a.startsWith('--'));
/** Calls at once. Each is a few web searches and half a minute. */
const AT_ONCE = 4;

interface Stored {
  communities: Record<string, OwnLines & { asOf: string }>;
}

// A workspace worktree has no .env.local of its own: the reference worktree's is read.
for (const file of [
  join(here, '../../.env.local'),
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

function load(): Stored {
  return existsSync(FILE)
    ? (JSON.parse(readFileSync(FILE, 'utf8')) as Stored)
    : { communities: {} };
}

/** Whole or not at all, keys in order: a stopped run leaves a file that reads. */
function save(stored: Stored) {
  const communities = Object.fromEntries(
    Object.entries(stored.communities).sort(([a], [b]) => a.localeCompare(b)),
  );
  writeFileSync(`${FILE}.tmp`, `${JSON.stringify({ communities }, null, 2)}\n`);
  renameSync(`${FILE}.tmp`, FILE);
}

/** The stored research answer as it was written — the first agent's that answered. */
function researchOf(stepResults: unknown): string | undefined {
  const agents = (stepResults as { agent_research?: { agents?: Record<string, unknown> } } | null)
    ?.agent_research?.agents;
  for (const a of Object.values(agents ?? {})) {
    const { ok, raw } = (a ?? {}) as { ok?: boolean; raw?: unknown };
    if (ok && typeof raw === 'string' && raw.length > 0) return raw;
  }
  return undefined;
}

async function main() {
  if (SLUGS.length === 0 && !FILMED) {
    console.error('Usage: community:own-lines <slug> [<slug> …] | --filmed  [--redo] [--dry]');
    process.exit(1);
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required.');
    process.exit(1);
  }
  const sb = createClient(url, serviceKey, { auth: { persistSession: false } });
  const stored = load();

  let slugs = SLUGS;
  if (FILMED) {
    const ids = new Set<string>();
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb
        .from('tour_assemblies')
        .select('community_id')
        .eq('status', 'ready')
        .order('id')
        .range(from, from + 999);
      if (error) throw new Error(`films: ${error.message}`);
      for (const f of data ?? []) if (f.community_id) ids.add(f.community_id);
      if (!data || data.length < 1000) break;
    }
    const found: string[] = [];
    const all = [...ids];
    for (let i = 0; i < all.length; i += 200) {
      const { data, error } = await sb
        .from('communities')
        .select('slug')
        .in('id', all.slice(i, i + 200));
      if (error) throw new Error(`communities: ${error.message}`);
      found.push(...(data ?? []).map((c) => c.slug));
    }
    const filmed = REDO ? found : found.filter((s) => !stored.communities[s]);
    slugs = [...new Set([...slugs, ...filmed.sort()])];
  }
  console.log(`${slugs.length} to ask${DRY ? ' (dry: nothing is written)' : ''}`);

  const asOf = new Date().toISOString().slice(0, 10);
  let spent = false;
  let done = 0;
  const queue = [...slugs];
  const worker = async () => {
    for (;;) {
      const slug = queue.shift();
      if (!slug || spent) return;
      try {
        const { data: c, error } = await sb
          .from('communities')
          .select('id, name, city, state, profile')
          .eq('slug', slug)
          .maybeSingle();
        if (error) throw new Error(error.message);
        if (!c) throw new Error('no such community');
        const { data: runs, error: runsError } = await sb
          .from('community_tour_runs')
          .select('step_results')
          .eq('community_id', c.id)
          .not('step_results->agent_research', 'is', null)
          .order('created_at', { ascending: false })
          .limit(1);
        if (runsError) throw new Error(runsError.message);
        const profile = (c.profile ?? {}) as {
          words?: { rows?: Array<{ word: string; pct: number }> };
          dues?: {
            display: string;
            period: string;
            included: Array<{ title: string; note?: string }>;
            separate: Array<{ title: string; note?: string }>;
          };
        };
        const named = (d: { title: string; note?: string }) =>
          `${d.title}${d.note ? ` (${d.note})` : ''}`;
        const research = researchOf(runs?.[0]?.step_results);
        const run = await runCodex(
          buildOwnLinesPrompt({
            name: c.name,
            city: c.city,
            state: c.state,
            ...(research ? { research } : {}),
            words: (profile.words?.rows ?? [])
              .map((r) => `${r.word} (said of ${r.pct}% of communities nearby)`)
              .join('; '),
            ...(profile.dues
              ? {
                  dues: `Dues ${profile.dues.display} ${profile.dues.period}. Included: ${profile.dues.included
                    .map(named)
                    .join('; ')}. Costs extra: ${profile.dues.separate.map(named).join('; ')}.`,
                }
              : {}),
          }),
          { model: RESEARCH_CODEX_MODEL, label: `own lines ${slug}`, place: c.name },
        );
        const start = run.text.indexOf('{');
        const end = run.text.lastIndexOf('}');
        if (start < 0 || end <= start) throw new Error('no JSON in the answer');
        const lines = cleanOwnLines(JSON.parse(run.text.slice(start, end + 1)));
        done += 1;
        console.log(
          `${slug} … ${lines.good.length} good, ${lines.watch.length} watch; ${run.seconds} s, ${run.tokens ?? '?'} tokens (${done}/${slugs.length})`,
        );
        if (DRY) {
          for (const l of lines.good) console.log(`    + ${l.line}  ← ${l.source}`);
          for (const l of lines.watch) console.log(`    − ${l.line}  ← ${l.source}`);
        } else {
          stored.communities[slug] = { asOf, ...lines };
          save(stored);
        }
      } catch (err) {
        const message = (err as Error).message;
        // The plan's allowance is spent: stop, and say so. Nothing is bought instead.
        if (/usage limit/i.test(message)) spent = true;
        console.error(`${slug} … FAILED ${message.slice(-200)}`);
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  if (spent) {
    console.error(`stopped: the Codex allowance is spent (${done} of ${slugs.length} written)`);
    process.exit(2);
  }
  console.log(`${done} of ${slugs.length} written${DRY ? ' (dry)' : ` → ${FILE}`}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
