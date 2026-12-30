/**
 * Write again the sentence under every place on a page after a film
 * (`lib/poi/place-lines.ts`): what a buyer could do there.
 *
 * Owner 2026-12-27, of fifty drawn at random: 「全部重写」. The places are those
 * linked to a community or a city that a page may list, schools left out. Each
 * is written from everything any community's run has said of it, on the Codex
 * plan; what it had before is kept in `~/Workspace/Percho-backups/`.
 *
 * A run that stops goes on where it was: what is written is in
 * `~/.config/percho/place-lines-v<version>.json`.
 *
 *   pnpm place:lines                 # how many there are; asks for nothing
 *   pnpm place:lines --apply [--limit 60]
 *   pnpm place:lines --stamp         # every community and city whose places are all written
 *
 * The pages' other languages come with it: every page on show is looked over once
 * the sentences are written.
 *
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import type { PlaceToSay } from '../../apps/web/lib/ai/community-tour-prompt.js';
import { aroundKind } from '../../apps/web/lib/communities/around.js';
import { stamp } from '../../apps/web/lib/content/stamps.js';
import { currentVersion } from '../../apps/web/lib/content/versions.js';
import { knownLines, writePlaceLines } from '../../apps/web/lib/poi/place-lines.js';
import { isReligiousPlace } from '../../apps/web/lib/poi/religious-content.js';
import { readAllPages, readByIds } from '../../apps/web/lib/supabase/paginate.js';
import { translateEveryPage } from './translate-new.js';

const file = join(homedir(), 'Workspace', 'Percho', '.env.local');
if (existsSync(file)) {
  for (const m of readFileSync(file, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}

const APPLY = process.argv.includes('--apply');
const STAMP = process.argv.includes('--stamp');
const limitAt = process.argv.indexOf('--limit');
const LIMIT = limitAt > 0 ? Number(process.argv[limitAt + 1]) : Number.POSITIVE_INFINITY;
/** Written and saved this many at a time: a stop loses no more. */
const AT_A_TIME = 180;
const VERSION = currentVersion('around.notes');
const DONE = join(homedir(), '.config', 'percho', `place-lines-v${VERSION}.json`);
/** A community's newest runs, of which the first that has sentences is read. */
const RUNS_READ = 4;
const BACKUPS = join(homedir(), 'Workspace', 'Percho-backups', 'place-lines');

interface Poi {
  id: string;
  display_name: string;
  primary_type: string | null;
  types: string[] | null;
  note: string | null;
}
interface Link {
  poi_id: string;
  intent_bucket: string | null;
  owner: string;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  const sb = createClient(url, key, { auth: { persistSession: false } });

  // Who has a page: a community or a city with a film.
  const filmed = async (table: 'tour_assemblies' | 'city_tour_assemblies', owner: string) => {
    const rows = await readAllPages<Record<string, string>>(
      (from, to) =>
        sb
          .from(table)
          .select(owner)
          .eq('status', 'ready')
          .order('id')
          .range(from, to) as unknown as PromiseLike<{
          data: Record<string, string>[] | null;
          error: { message: string } | null;
        }>,
    );
    return [...new Set(rows.flatMap((r) => (r[owner] ? [r[owner]] : [])))];
  };
  const communities = await filmed('tour_assemblies', 'community_id');
  const cities = await filmed('city_tour_assemblies', 'city_id');

  const linksOf = (table: string, owner: string, ids: string[]) =>
    readByIds(
      ids,
      (batch, from, to) =>
        sb
          .from(table)
          .select(`poi_id, intent_bucket, owner:${owner}`)
          .in(owner, batch)
          .neq('status', 'rejected')
          .order(owner)
          .order('poi_id')
          .range(from, to) as unknown as PromiseLike<{
          data: Link[] | null;
          error: { message: string } | null;
        }>,
    );
  const links = [
    ...(await linksOf('community_pois', 'community_id', communities)),
    ...(await linksOf('city_pois', 'city_id', cities)),
  ].filter((l) => l.intent_bucket !== 'amenities');
  const pois = (await readByIds([...new Set(links.map((l) => l.poi_id))], (batch, from, to) =>
    sb
      .from('pois')
      .select('id, display_name, primary_type, types, note')
      .in('id', batch)
      .order('id')
      .range(from, to),
  )) as Poi[];
  const bucket = new Map(links.map((l) => [l.poi_id, l.intent_bucket ?? 'other']));
  const listed = pois.filter((p) => {
    const kind = aroundKind(
      p.primary_type,
      p.types ?? [],
      bucket.get(p.id) ?? 'other',
      p.display_name,
    );
    return (
      kind !== null &&
      kind !== 'schools' &&
      !isReligiousPlace({ name: p.display_name, primaryType: p.primary_type, types: p.types })
    );
  });

  const done: Record<string, string> = existsSync(DONE)
    ? JSON.parse(readFileSync(DONE, 'utf8'))
    : {};
  const left = listed.filter((p) => done[p.id] === undefined);
  console.log(
    `${communities.length} communities and ${cities.length} cities with a film; ${listed.length} places a page may list, ${left.length} to write`,
  );

  if (STAMP) {
    const wanted = new Set(listed.map((p) => p.id));
    const late = new Set(left.map((p) => p.id));
    for (const [level, ids] of [
      ['community', communities],
      ['city', cities],
    ] as const) {
      let n = 0;
      for (const placeId of ids) {
        const its = links.filter((l) => l.owner === placeId && wanted.has(l.poi_id));
        if (its.length === 0 || its.some((l) => late.has(l.poi_id))) continue;
        await stamp(sb, { level, placeId }, ['around.notes']);
        n += 1;
      }
      console.log(`stamped ${n} of ${ids.length} (${level})`);
    }
    return;
  }
  if (!APPLY) return;

  // Everything any run has said of a place, the newest run of each community.
  const says = new Map<string, string[]>();
  // The heads first: a run's results are large, and asking the database which
  // of them hold sentences reads every one.
  const heads = await readAllPages<{ id: string; community_id: string | null }>((from, to) =>
    sb
      .from('community_tour_runs')
      .select('id, community_id')
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to),
  );
  const newest = new Map<string, string[]>();
  for (const h of heads) {
    if (!h.community_id) continue;
    const its = newest.get(h.community_id) ?? [];
    if (its.length < RUNS_READ) newest.set(h.community_id, [...its, h.id]);
  }
  const ids = [...newest.values()].flat();
  const said = new Map<string, Record<string, unknown>>();
  for (let i = 0; i < ids.length; i += 25) {
    const { data, error } = await sb
      .from('community_tour_runs')
      .select('id, said:step_results->around->highlights')
      .in('id', ids.slice(i, i + 25));
    if (error) throw new Error(`runs read failed: ${error.message}`);
    for (const r of data) if (r.said) said.set(r.id, r.said as Record<string, unknown>);
  }
  for (const its of newest.values()) {
    const run = its.map((id) => said.get(id)).find((r) => r !== undefined);
    for (const [id, line] of Object.entries(run ?? {}))
      if (typeof line === 'string') says.set(id, [...(says.get(id) ?? []), line]);
  }

  mkdirSync(BACKUPS, { recursive: true });
  const backup = join(BACKUPS, `notes-before-v${VERSION}.json`);
  if (!existsSync(backup))
    writeFileSync(backup, JSON.stringify(Object.fromEntries(pois.map((p) => [p.id, p.note]))));

  const todo = left.slice(0, LIMIT);
  let empty = 0;
  for (let i = 0; i < todo.length; i += AT_A_TIME) {
    const part = todo.slice(i, i + AT_A_TIME);
    const { lines, refused } = await writePlaceLines(
      part.map(
        (p): PlaceToSay => ({
          id: p.id,
          name: p.display_name,
          type: p.primary_type?.replace(/_/g, ' ') ?? null,
          known: knownLines([...(says.get(p.id) ?? []), p.note]),
        }),
      ),
      'all places',
    );
    for (const [id, note] of lines) {
      const { error } = await sb.from('pois').update({ note }).eq('id', id);
      if (error) throw new Error(`note of ${id} not written: ${error.message}`);
      done[id] = note;
      if (note === '') empty += 1;
    }
    writeFileSync(DONE, JSON.stringify(done));
    for (const r of refused) console.log(`  – ${r.name}: ${r.why} | ${r.line}`);
    console.log(
      `${Math.min(i + AT_A_TIME, todo.length)} of ${todo.length}: ${lines.size} answered, ${refused.length} refused`,
    );
    if (lines.size === 0) throw new Error('nothing answered: stopped');
  }
  console.log(`written; ${empty} with nothing worth saying`);
  if (todo.length > 0) translateEveryPage();
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
