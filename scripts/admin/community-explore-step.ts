/**
 * The pipeline's `explore` step (phase527): everything a filmed community's
 * Explore page and feed card are built from, then the check that it is all
 * there. It runs BEFORE `assemble`, so a film whose page is incomplete is
 * never cut and never reaches the feed.
 *
 * Owner 2026-12-02: 「要在管线里加一道explore page步骤 而不是每次单独跑」. Until
 * then the card data was four commands a person (or the batch's last lines)
 * had to remember; the first thirty-film batch skipped them and shipped pages
 * with one link and no Safety.
 *
 * What it does, for one community:
 *   1. `community:values`, `:highway`, `:safety` — the three data files
 *   2. `community:profile --apply`
 *   3. a cover from the film's first shot when the community has none
 *   4. `exploreIssues` — a blocking issue fails the step
 *
 * The data files are shared JSON, so the batch's parallel tours take turns
 * through a lock directory. A county whose parcel service refuses
 * (`community:values`, Gwinnett since 2026-12-02) costs the estimate, which
 * the check reports as a warning, not the page.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import { exploreIssues } from '../../apps/web/lib/communities/explore-audit.js';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '../../apps/web');
const LOCK = '/tmp/percho-explore-step.lock';
/** A lock older than this was left by a run that died. */
const STALE_MS = 15 * 60_000;

async function withLock<T>(work: () => Promise<T>): Promise<T> {
  for (;;) {
    try {
      mkdirSync(LOCK);
      break;
    } catch {
      try {
        if (Date.now() - statSync(LOCK).mtimeMs > STALE_MS) rmSync(LOCK, { recursive: true });
      } catch {
        // Released between the two calls; try again.
      }
      await new Promise((r) => setTimeout(r, 2_000));
    }
  }
  try {
    return await work();
  } finally {
    rmSync(LOCK, { recursive: true, force: true });
  }
}

function script(name: string, args: string[]): { ok: boolean; tail: string } {
  const r = spawnSync('pnpm', ['--silent', name, ...args], { cwd: WEB, encoding: 'utf8' });
  const lines = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n');
  return {
    ok: r.status === 0,
    tail: lines
      .filter((l) => !/^\s+at /.test(l))
      .slice(-2)
      .join(' '),
  };
}

/**
 * The film's first shot becomes the cover when the community has none (the
 * feed skips a coverless row). Copied byte for byte from the photos bucket
 * into the public covers bucket.
 */
export async function ensureCover(sb: SupabaseClient, communityId: string): Promise<string> {
  const { data: c } = await sb
    .from('communities')
    .select('cover_storage_path')
    .eq('id', communityId)
    .single();
  if (c?.cover_storage_path) return 'already has one';
  const { data: runRow } = await sb
    .from('community_tour_runs')
    .select('step_results')
    .eq('community_id', communityId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();
  const first = (
    runRow?.step_results as { photos?: { shots?: Array<{ photo_id: string }> } } | undefined
  )?.photos?.shots?.[0]?.photo_id;
  if (!first) return 'no shots';
  const { data: p } = await sb
    .from('poi_photos')
    .select('storage_path, enhanced_path')
    .eq('id', first)
    .single();
  const src = (p?.enhanced_path ?? p?.storage_path) as string | null | undefined;
  if (!src) return 'first shot has no file';
  const { data: blob, error: dl } = await sb.storage.from('listing-photos').download(src);
  if (dl || !blob) return `download failed: ${dl?.message}`;
  const ext = (src.split('.').pop() ?? 'jpg').toLowerCase();
  const target = `${communityId}/${crypto.randomUUID()}.${ext}`;
  const { error: up } = await sb.storage.from('community-covers').upload(target, blob, {
    contentType: blob.type || `image/${ext === 'jpg' ? 'jpeg' : ext}`,
  });
  if (up) return `upload failed: ${up.message}`;
  await sb
    .from('communities')
    .update({ cover_storage_path: target })
    .eq('id', communityId)
    .is('cover_storage_path', null);
  return target;
}

export type ExploreResult =
  | { links: number; warnings: string[] }
  | { error: 'explore_incomplete'; message: string };

export async function runExplore(sb: SupabaseClient, slug: string): Promise<ExploreResult> {
  const notes: string[] = [];
  const applied = await withLock(async () => {
    for (const name of ['community:values', 'community:highway', 'community:safety']) {
      const r = script(name, [slug]);
      if (!r.ok) notes.push(`${name} failed: ${r.tail.slice(0, 120)}`);
    }
    return script('community:profile', [slug, '--apply']);
  });
  if (!applied.ok)
    return { error: 'explore_incomplete', message: `community:profile failed: ${applied.tail}` };

  const { data: c } = await sb
    .from('communities')
    .select('id, name, city, cover_storage_path, profile')
    .eq('slug', slug)
    .single();
  if (!c) return { error: 'explore_incomplete', message: `no community "${slug}"` };
  if (!c.cover_storage_path) {
    const cover = await ensureCover(sb, c.id as string);
    if (/failed|no shots|no file/.test(cover)) notes.push(`cover: ${cover}`);
    else c.cover_storage_path = cover;
  }
  const { blocking, warnings } = exploreIssues(c as Parameters<typeof exploreIssues>[0]);
  if (blocking.length > 0)
    return { error: 'explore_incomplete', message: [...blocking, ...notes].join('; ') };
  const links = (c.profile as { links?: unknown[] } | null)?.links?.length ?? 0;
  return { links, warnings: [...warnings, ...notes] };
}
