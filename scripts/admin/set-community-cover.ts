/**
 * Give a filmed community a cover from its own film (phase564).
 *
 * The cover is the small photo beside the community's name — "You may also
 * like", search, saved, compare. Thirty-four of the first fifty-six were the
 * same tree-lined street, imported with the community; the rest were the
 * film's opening sign (owner 2026-12-02: 「3张preview照片总是很像」). New
 * films pick their own in the pipeline's `explore` step; this is for a
 * community that already has a cover and should have a better one.
 *
 * The shot is one of the community's own in its live film (Percho's film, not
 * an agent's Spotlight — that material is the agent's). Without `--shot` it
 * is the pipeline's pick; `--shot N` names the Nth own shot, as listed.
 *
 * Usage, from apps/web:
 *   pnpm community:cover edinburgh                 # list the own shots, and the pick
 *   pnpm community:cover edinburgh --apply         # set the pick
 *   pnpm community:cover edinburgh --shot 3 --apply
 *
 * The old file stays in the bucket; the line printed on `--apply` names it,
 * and `--path <old path> --apply` puts it back.
 *
 * Runs with the service role from scripts/admin/, invoked by hand (CLAUDE.md §3).
 */
import { existsSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { coverFromPhoto, coverPick } from './community-explore-step.js';

function flag(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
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

  const slug = process.argv[2];
  if (!slug || slug.startsWith('--')) throw new Error('Usage: pnpm community:cover <slug>');
  const apply = process.argv.includes('--apply');
  const { data: c } = await sb
    .from('communities')
    .select('id, cover_storage_path')
    .eq('slug', slug)
    .single();
  if (!c) throw new Error(`No community with slug "${slug}"`);

  let path = flag('--path');
  if (!path) {
    const { data: film } = await sb
      .from('tour_assemblies')
      .select('run_id')
      .eq('community_id', c.id)
      .eq('status', 'ready')
      .is('agent_film_id', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!film) throw new Error(`${slug} has no film of Percho's own`);
    const { shots, pick } = await coverPick(sb, film.run_id as string);
    const own = shots.filter((s) => s.bucket === 'amenities' && s.photo_id);
    const n = flag('--shot');
    const photoId = n === undefined ? pick : own[Number(n)]?.photo_id;
    if (!photoId) throw new Error(n === undefined ? 'the film has no shots' : `no own shot ${n}`);
    own.forEach((s, i) => {
      console.log(`${s.photo_id === photoId ? '>' : ' '} ${i}  ${s.label}  ${s.photo_id}`);
    });
    if (!apply) return;
    const copied = await coverFromPhoto(sb, c.id as string, photoId);
    if ('error' in copied) throw new Error(copied.error);
    path = copied.path;
  }
  if (!apply) return;
  const { error } = await sb
    .from('communities')
    .update({ cover_storage_path: path })
    .eq('id', c.id);
  if (error) throw new Error(error.message);
  console.log(`${slug}: ${c.cover_storage_path} -> ${path}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
