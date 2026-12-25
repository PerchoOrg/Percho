/**
 * The kept clip files' two chores (phase1311; table `photo_clip_files`,
 * `apps/web/lib/poi/clip-files.ts`).
 *
 * 1. ONCE, the files there were before files were kept. Each ready local clip
 *    row's present file is listed under the row's key, so the film it was
 *    last rendered for finds it after another film has had the row rendered
 *    its own way:
 *
 *      pnpm --filter @percho/web exec tsx ../../scripts/admin/keep-clip-files.ts            # dry: the count
 *      pnpm --filter @percho/web exec tsx ../../scripts/admin/keep-clip-files.ts --apply
 *
 *    ONLY after every render worker runs phase1311's code. Those files are
 *    named by photo and engine alone, and a worker on the old code still
 *    writes over them: listed before that, a file would be played under a key
 *    it no longer is. `--apply` looks at the workers running on this Mac and
 *    refuses while one started before `clip_files.py` arrived (`--anyway`
 *    where it cannot see them). A row whose key does not say the length and
 *    move the row holds is passed over. Safe to run twice.
 *
 * 2. Now and then, the kept files no cut asks for any more:
 *
 *      … keep-clip-files.ts --prune            # dry: how many, how large
 *      … keep-clip-files.ts --prune --apply
 *
 *    A file goes only when no shot asks for its engine, move and length in
 *    the newest ready cut of any film (on air or off) or in a cut still being
 *    made, no clip row holds it, it is two days old, and its name carries a
 *    key — a file the render worker made since phase1311 and nothing else
 *    (`prunable`; CLAUDE.md §3.8: only what the pipeline made). The file,
 *    then its line in the table.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import {
  type CutShot,
  type KeptFile,
  LOCAL_ENGINES,
  askedOf,
  prunable,
  variantOfKey,
  variantOfShot,
} from '../../apps/web/lib/poi/clip-files.js';
import { OFF_AIR_AT } from '../../apps/web/lib/poi/tour-steps/assemble.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';

const here = dirname(fileURLToPath(import.meta.url));
const ARGS = process.argv.slice(2);
const APPLY = ARGS.includes('--apply');
const PRUNE = ARGS.includes('--prune');
const ANYWAY = ARGS.includes('--anyway');

for (const p of [join(here, '../../.env.local'), join(here, '../../apps/web/.env.local')]) {
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m?.[1] && !process.env[m[1]]) process.env[m[1]] = (m[2] ?? '').replace(/^["']|["']$/g, '');
  }
}

/**
 * The render workers on this Mac that started before the code that keeps
 * files arrived — in the folder each one runs from, which is not this
 * script's when it is run from another worktree.
 */
function workersOnOldCode(): string[] {
  const ps = execFileSync('ps', ['-axo', 'pid=,lstart=,command='], { encoding: 'utf8' });
  return ps.split('\n').flatMap((l) => {
    const m = l.trim().match(/^(\d+)\s+(\w{3}\s+\w{3}\s+\d+\s+[\d:]+\s+\d{4})\s+(.*)$/);
    const script = (m?.[3] ?? '').split(/\s+/).find((w) => w.endsWith('render-worker/worker.py'));
    if (!m?.[1] || !m[2] || !script) return [];
    const code = script.startsWith('/')
      ? join(dirname(script), 'clip_files.py')
      : join(here, '../render-worker/clip_files.py');
    const old = !existsSync(code) || Date.parse(m[2]) < statSync(code).mtimeMs;
    return old ? [`${m[1]} (since ${m[2]})`] : [];
  });
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  const sb = createClient(url, key, { auth: { persistSession: false } });

  const rows = (await readAllPages((from, to) =>
    sb
      .from('photo_clips')
      .select('photo_id, engine, status, render_key, storage_path, duration_s, move, updated_at')
      .in('engine', [...LOCAL_ENGINES])
      .order('id')
      .range(from, to),
  )) as unknown as Array<{
    photo_id: string;
    engine: string;
    status: string;
    render_key: string | null;
    storage_path: string | null;
    duration_s: number | null;
    move: string | null;
    updated_at: string;
  }>;
  const kept = (await readAllPages((from, to) =>
    sb
      .from('photo_clip_files')
      .select('photo_id, engine, render_key, storage_path, made_at')
      .order('photo_id')
      .order('engine')
      .order('render_key')
      .range(from, to),
  )) as unknown as KeptFile[];

  if (!PRUNE) {
    const listed = new Set(kept.map((k) => `${k.photo_id}|${k.engine}|${k.render_key}`));
    const ready = rows.filter((r) => r.status === 'ready' && r.storage_path);
    const noKey = ready.filter((r) => !r.render_key);
    // The key must say what the row holds: one that does not is a row another
    // film wrote its length onto, and what its file is cannot be told.
    const untold = ready.filter(
      (r) =>
        r.render_key &&
        variantOfKey(r.render_key) !==
          variantOfShot({ engine: r.engine, move: r.move, duration_s: Number(r.duration_s) }),
    );
    const toList = ready.filter(
      (r) =>
        r.render_key &&
        !untold.includes(r) &&
        !listed.has(`${r.photo_id}|${r.engine}|${r.render_key}`),
    );
    console.log(
      `${ready.length} ready local clips: ${toList.length} to list, ` +
        `${ready.length - toList.length - noKey.length - untold.length} listed already, ` +
        `${noKey.length} with no key and ${untold.length} whose key does not say what the row holds passed over`,
    );
    if (!APPLY) {
      console.log('dry run — --apply lists them (after every render worker runs the new code)');
      return;
    }
    const old = ANYWAY ? [] : workersOnOldCode();
    if (old.length > 0)
      throw new Error(
        `${old.length} render worker(s) started before the code that keeps files: ${old.join(', ')}. Restart them first (date -u > ~/.config/percho/render-drain), or a file listed now may be written over.`,
      );
    for (let i = 0; i < toList.length; i += 500) {
      const { error } = await sb.from('photo_clip_files').upsert(
        toList.slice(i, i + 500).map((r) => ({
          photo_id: r.photo_id,
          engine: r.engine,
          render_key: r.render_key,
          storage_path: r.storage_path,
          made_at: r.updated_at,
        })),
        { onConflict: 'photo_id,engine,render_key', ignoreDuplicates: true },
      );
      if (error) throw new Error(`photo_clip_files: ${error.message}`);
    }
    console.log(`listed ${toList.length}`);
    return;
  }

  // ── prune ──────────────────────────────────────────────────────────────────
  const asked = new Set<string>();
  for (const [table, owner] of [
    ['tour_assemblies', 'community_id'],
    ['city_tour_assemblies', 'city_id'],
    ['metro_area_tour_assemblies', 'metro_area_id'],
  ] as const) {
    const cuts = (await readAllPages((from, to) =>
      sb
        .from(table)
        .select(
          `id, ${owner}, status, created_at, updated_at, ordered_clips${table === 'tour_assemblies' ? ', agent_film_id' : ''}`,
        )
        .in('status', ['ready', 'pending', 'processing', 'held'])
        .order('id')
        .range(from, to),
    )) as unknown as Array<Record<string, unknown>>;
    // A film's newest ready cut on air and its newest off air (a trial waiting
    // for a look) count, and every cut still being made.
    const newest = new Map<string, Record<string, unknown>>();
    const counts: Array<Record<string, unknown>> = [];
    for (const c of cuts) {
      if (c.status !== 'ready') {
        counts.push(c);
        continue;
      }
      const offAir = Date.parse(String(c.created_at)) === Date.parse(OFF_AIR_AT);
      const k = `${c[owner]}|${c.agent_film_id ?? ''}|${offAir ? 'off' : 'on'}`;
      const at = String(offAir ? c.updated_at : c.created_at);
      const was = newest.get(k);
      if (!was || String(offAir ? was.updated_at : was.created_at) < at) newest.set(k, c);
    }
    for (const c of [...counts, ...newest.values()])
      for (const shot of (Array.isArray(c.ordered_clips) ? c.ordered_clips : []) as CutShot[]) {
        const a = askedOf(shot);
        if (a) asked.add(a);
      }
  }
  const held = new Set(rows.flatMap((r) => (r.storage_path ? [r.storage_path] : [])));
  const go = prunable(kept, asked, held, Date.now());
  console.log(
    `${kept.length} kept files; ${go.length} are asked for by no cut, held by no row, two days old and the worker's own`,
  );
  if (!APPLY) {
    console.log('dry run — --prune --apply removes them: the file, then its line');
    return;
  }
  let gone = 0;
  for (let i = 0; i < go.length; i += 100) {
    const batch = go.slice(i, i + 100);
    const { error } = await sb.storage
      .from('clip-renders')
      .remove(batch.map((k) => k.storage_path));
    if (error) throw new Error(`clip-renders: ${error.message}`);
    for (const k of batch) {
      const { error: e } = await sb
        .from('photo_clip_files')
        .delete()
        .eq('photo_id', k.photo_id)
        .eq('engine', k.engine)
        .eq('render_key', k.render_key);
      if (e) throw new Error(`photo_clip_files: ${e.message}`);
      gone += 1;
    }
  }
  console.log(`removed ${gone}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
