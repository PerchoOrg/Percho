/**
 * Delete from Supabase storage the files no film needs any more (phase1479).
 *
 * Every film made again leaves its old files behind, and nothing took them
 * away: 384 GB on 2026-12-30, 241 of them from one week. Owner, told what was
 * in it and what could go: 「好 别删除错了」. What may go is decided in
 * `apps/web/lib/cleanup/stored-files.ts` and `lib/poi/clip-files.ts` (tested);
 * this file is the reads and the deleting. Two kinds, both our own jobs' work:
 *
 *   1. SHARE FILES (`ai-videos/share-cuts/`, made by `run-share-cuts.ts`) of
 *      films that are gone: Stream has no such video and no row names it. The
 *      row in `share_cuts` goes first, then the file.
 *
 *   2. SHOTS (`clip-renders/clips/`, made by the render worker) that no film
 *      asks for: not by its newest cut on show or off air, not by a cut still
 *      to be made, not by a run waiting on /review or being made, and held by
 *      no clip row. Three days old. Never a shot cut from an agent's footage,
 *      never a paid clip. In thousands:
 *      the files' lines are taken out of `photo_clip_files` first, so that no
 *      film can pick one up; a minute later everything is asked again, a line
 *      that is wanted after all is put back, and the other files go. A shot
 *      deleted and wanted later is rendered again, on the Mac, for nothing.
 *
 * What it never touches: photographs, enhanced or not, uploads, covers, music,
 * voices, and the film sections kept for a re-cut.
 *
 * It stops, and deletes nothing, when a read fails or when Stream's list does
 * not hold the films now on show: a list cut short would make every film look
 * gone.
 *
 * Dry by default. From apps/web:
 *   node_modules/.bin/tsx ../../scripts/admin/prune-stored-files.ts
 *   … --only share|shots     # one of the two
 *   … --limit 5              # that many files of each
 *   … --apply                # delete; each file is named in the output
 *
 * Every night, after the films themselves (`com.percho.prune-films`), by
 * `com.percho.prune-files.plist`:
 *   cp scripts/admin/com.percho.prune-files.plist ~/Library/LaunchAgents/
 *   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.percho.prune-files.plist
 *   tail ~/Library/Logs/percho-prune-files.log
 */
import { existsSync, readFileSync } from 'node:fs';
import { loadStreamRefs } from '@/lib/cleanup/refs';
import {
  type Cut,
  type StoredFile,
  countingCuts,
  filmOfShareFile,
  shareFilesToGo,
} from '@/lib/cleanup/stored-files';
import { listVideos } from '@/lib/cloudflare/stream';
import { type CutShot, type KeptFile, askedOf, prunable } from '@/lib/poi/clip-files';
import { isOffAir } from '@/lib/poi/tour-steps/assemble';
import { readAllPages, readByIds } from '@/lib/supabase/paginate';
import { createServiceClient } from '@/lib/supabase/server';

// Fill missing vars from .env.local (run from apps/web, as the usage says).
for (const p of ['../../.env.local', '.env.local']) {
  if (!existsSync(p)) continue;
  for (const m of readFileSync(p, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}

const argv = process.argv.slice(2);
const APPLY = argv.includes('--apply');
const after = (flag: string) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
const ONLY = after('--only');
if (ONLY !== undefined && ONLY !== 'share' && ONLY !== 'shots') {
  console.error('--only is share or shots');
  process.exit(1);
}
const LIMIT = argv.includes('--limit') ? Number(after('--limit')) : Number.POSITIVE_INFINITY;
if (!(LIMIT > 0)) {
  console.error('--limit is a number of files');
  process.exit(1);
}
const BATCH = 100;
/** Shots taken in one go: their lines, a minute, then their files. */
const ROUND = 1000;
const SETTLE_MS = 60_000;
const SPARE_HOURS = 72;

const sb = createServiceClient();
const gb = (bytes: number) => `${(bytes / 1e9).toFixed(1)} GB`;
const batches = <T>(all: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(all.length / size) }, (_, i) =>
    all.slice(i * size, (i + 1) * size),
  );

/** Delete files of a bucket; what storage says it removed, not what was asked. */
async function removeFiles(bucket: string, paths: string[]): Promise<{ n: number; bytes: number }> {
  let n = 0;
  let bytes = 0;
  for (const batch of batches(paths, BATCH)) {
    const { data, error } = await sb.storage.from(bucket).remove(batch);
    if (error) throw new Error(`${bucket}: ${error.message}`);
    const gone = new Set((data ?? []).map((f) => f.name));
    for (const f of data ?? []) bytes += Number(f.metadata?.size ?? 0);
    n += gone.size;
    for (const p of batch) console.log(`  ${gone.has(p) ? 'deleted' : 'NOT there'} ${p}`);
  }
  return { n, bytes };
}

// ─── the cuts ───────────────────────────────────────────────────────────────

const TABLES = [
  ['community', 'tour_assemblies', 'community_id', 'community_tour_runs'],
  ['city', 'city_tour_assemblies', 'city_id', 'city_tour_runs'],
  ['area', 'metro_area_tour_assemblies', 'metro_area_id', 'metro_area_tour_runs'],
] as const;

interface CutRow extends Cut {
  table: (typeof TABLES)[number][1];
  /** Its own videos: the film, and the film without its closing card. */
  uids: string[];
  /** The film it is about to take its sound or picture from, while it is still to be made. */
  sources: string[];
}

/** Every cut there is, without its shots. */
async function readCuts(): Promise<CutRow[]> {
  const out: CutRow[] = [];
  for (const [kind, table, owner] of TABLES) {
    const rows = (await readAllPages((from, to) =>
      sb
        .from(table)
        .select(
          `id, ${owner}, status, created_at, updated_at, cf_stream_uid, body_stream_uid, audio_from, picture_from${kind === 'community' ? ', agent_film_id' : ''}`,
        )
        .order('id')
        .range(from, to),
    )) as unknown as Array<Record<string, string | null>>;
    for (const r of rows) {
      out.push({
        table,
        id: String(r.id),
        film: r.agent_film_id ? `spotlight:${r.agent_film_id}` : `${kind}:${r[owner]}`,
        spotlight: Boolean(r.agent_film_id),
        status: String(r.status),
        created_at: String(r.created_at),
        updated_at: String(r.updated_at),
        uids: [r.cf_stream_uid, r.body_stream_uid].filter((u): u is string => Boolean(u)),
        sources:
          r.status === 'ready' || r.status === 'failed'
            ? []
            : [r.audio_from, r.picture_from].filter((u): u is string => Boolean(u)),
      });
    }
  }
  if (out.length === 0) throw new Error('no cut read: nothing is judged on that');
  return out;
}

// ─── 1. share files ─────────────────────────────────────────────────────────

async function listFolder(folder: string): Promise<StoredFile[]> {
  const out: StoredFile[] = [];
  const inside: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await sb.storage
      .from('ai-videos')
      .list(folder, { limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw new Error(`ai-videos/${folder}: ${error.message}`);
    for (const f of data ?? []) {
      // A folder — a film's cuts with an agent's card — has no id.
      if (!f.id) inside.push(`${folder}/${f.name}`);
      else
        out.push({
          path: `${folder}/${f.name}`,
          bytes: Number(f.metadata?.size ?? 0),
          createdAt: f.created_at ?? '',
        });
    }
    if ((data ?? []).length < 1000) break;
  }
  for (const f of inside) out.push(...(await listFolder(f)));
  return out;
}

async function pruneShareFiles(): Promise<void> {
  const files = await listFolder('share-cuts');
  const cuts = await readCuts();
  const refs = await loadStreamRefs(sb);
  // Stream last: a film uploaded while the rest was read is in it.
  const onStream = new Set((await listVideos()).map((v) => v.uid));

  const shown = new Map<string, CutRow>();
  for (const c of cuts) {
    if (c.status !== 'ready' || c.spotlight || isOffAir(c.created_at) || c.uids.length === 0)
      continue;
    const was = shown.get(c.film);
    if (!was || was.created_at < c.created_at) shown.set(c.film, c);
  }
  const lost = [...shown.values()].filter((c) => !c.uids.some((u) => onStream.has(u)));
  console.log(
    `share files: ${files.length}, ${gb(files.reduce((n, f) => n + f.bytes, 0))}; ` +
      `Stream lists ${onStream.size} videos, ${shown.size - lost.length} of the ${shown.size} films on show among them`,
  );
  if (shown.size === 0 || lost.length > shown.size * 0.01)
    throw new Error('Stream’s list does not hold the films on show; nothing deleted');

  const named = new Set([...cuts.flatMap((c) => [...c.uids, ...c.sources]), ...refs.keys()]);
  const all = shareFilesToGo(files, onStream, named, Date.now());
  const go = all.slice(0, LIMIT);
  console.log(
    `  ${all.length} of films that are gone, ${gb(all.reduce((n, f) => n + f.bytes, 0))}` +
      `${go.length < all.length ? `; ${go.length} this time` : ''}`,
  );
  if (!APPLY) {
    for (const f of go) console.log(`  would delete ${f.path}  of ${f.createdAt}`);
    return;
  }
  // A film's row goes only when all of its files do: with a limit, one may stay.
  const staying = new Set(
    files.filter((f) => !go.includes(f)).map((f) => filmOfShareFile(f.path) ?? ''),
  );
  const films = [...new Set(go.map((f) => filmOfShareFile(f.path) ?? ''))].filter(
    (u) => u && !staying.has(u),
  );
  for (const batch of batches(films, BATCH)) {
    const { error } = await sb.from('share_cuts').delete().in('film_uid', batch);
    if (error) throw new Error(`share_cuts: ${error.message}`);
  }
  const files_ = go.filter((f) => films.includes(filmOfShareFile(f.path) ?? ''));
  const { n, bytes } = await removeFiles(
    'ai-videos',
    files_.map((f) => f.path),
  );
  console.log(`share files deleted: ${n}, ${gb(bytes)}`);
}

// ─── 2. shots ───────────────────────────────────────────────────────────────

/** What is asked for and held at this moment. Throws when any of it cannot be read. */
async function wantedShots(): Promise<{ asked: Set<string>; held: Set<string> }> {
  const asked = new Set<string>();
  const ask = (shots: unknown) => {
    for (const shot of (Array.isArray(shots) ? shots : []) as CutShot[]) {
      const a = askedOf(shot);
      if (a) asked.add(a);
    }
  };
  // The runs first: a run becomes a cut, never the other way, so what leaves
  // the one list while this reads is in the next.
  for (const [, , , runs] of TABLES) {
    const rows = await readAllPages((from, to) =>
      sb
        .from(runs)
        .select('id, planned:step_results->photos->shots, queued:step_results->generate->shots')
        .neq('status', 'assembled')
        .order('id')
        .range(from, to),
    );
    for (const r of rows as unknown as Array<{ planned: unknown; queued: unknown }>) {
      ask(r.planned);
      ask(r.queued);
    }
  }
  const cuts = await readCuts();
  const counting = countingCuts(cuts, Date.now(), SPARE_HOURS);
  let read = 0;
  for (const [, table] of TABLES) {
    const ids = cuts.filter((c) => c.table === table && counting.has(c.id)).map((c) => c.id);
    const rows = await readByIds<{ ordered_clips: unknown }>(ids, (batch, from, to) =>
      sb.from(table).select('ordered_clips').in('id', batch).order('id').range(from, to),
    );
    read += rows.length;
    for (const r of rows) ask(r.ordered_clips);
  }
  if (read < counting.size)
    throw new Error(`${counting.size} cuts count and ${read} were read; nothing deleted`);

  const held = new Set<string>();
  for (const table of ['photo_clips', 'listing_photo_clips'] as const) {
    const rows = await readAllPages((from, to) =>
      sb
        .from(table)
        .select('storage_path')
        .not('storage_path', 'is', null)
        .order('id')
        .range(from, to),
    );
    for (const r of rows) if (r.storage_path) held.add(r.storage_path);
  }
  return { asked, held };
}

const keyOf = (k: KeptFile) => `${k.photo_id}|${k.engine}|${k.render_key}`;

async function pruneShots(): Promise<void> {
  const kept = (
    (await readAllPages((from, to) =>
      sb
        .from('photo_clip_files')
        .select('photo_id, engine, render_key, storage_path, made_at')
        .order('photo_id')
        .order('engine')
        .order('render_key')
        .range(from, to),
    )) as KeptFile[]
  )
    // A shot out of an agent's own footage is theirs to say about.
    .filter((k) => k.engine !== 'footage');
  const first = await wantedShots();
  const all = prunable(kept, first.asked, first.held, Date.now(), SPARE_HOURS);
  const go = all.slice(0, LIMIT);
  console.log(
    `shots: ${kept.length} kept files, ${first.asked.size} shots asked for; ` +
      `${all.length} files no film asks for${go.length < all.length ? `; ${go.length} this time` : ''}`,
  );
  if (!APPLY) {
    for (const k of go) console.log(`  would delete ${k.storage_path}  ${k.made_at}`);
    return;
  }

  let n = 0;
  let bytes = 0;
  for (const round of batches(go, ROUND)) {
    const now = await wantedShots();
    const out = new Map(
      prunable(round, now.asked, now.held, Date.now(), SPARE_HOURS).map((k) => [keyOf(k), k]),
    );
    try {
      for (const batch of batches([...out.values()], BATCH)) {
        // By path: a path is made of the photo, the engine and the key.
        const { error } = await sb
          .from('photo_clip_files')
          .delete()
          .in(
            'storage_path',
            batch.map((k) => k.storage_path),
          );
        if (error) throw new Error(`photo_clip_files: ${error.message}`);
      }
      // A film that had just read the lines has written its clip rows by then.
      await new Promise((done) => setTimeout(done, SETTLE_MS));
      const again = await wantedShots();
      const sure = prunable([...out.values()], again.asked, again.held, Date.now(), SPARE_HOURS);
      for (const batch of batches(sure, BATCH)) {
        // Off the list to put back before the ask: should it fail half done, a
        // file without its line harms nobody, a line without its file does.
        for (const k of batch) out.delete(keyOf(k));
        const gone = await removeFiles(
          'clip-renders',
          batch.map((k) => k.storage_path),
        );
        n += gone.n;
        bytes += gone.bytes;
      }
    } finally {
      // Wanted after all, or the run broke off: the files are there, and so are their lines.
      for (const batch of batches([...out.values()], BATCH)) {
        const { error } = await sb
          .from('photo_clip_files')
          .upsert(batch, { onConflict: 'photo_id,engine,render_key', ignoreDuplicates: true });
        if (error) console.error(`  ${batch.length} line(s) NOT put back: ${error.message}`);
        else console.log(`  ${batch.length} line(s) put back`);
      }
    }
  }
  console.log(`shots deleted: ${n}, ${gb(bytes)}`);
}

async function main() {
  console.log(`[${new Date().toISOString()}] ${APPLY ? 'deleting' : 'dry: nothing is deleted'}`);
  if (ONLY !== 'shots') await pruneShareFiles();
  if (ONLY !== 'share') await pruneShots();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
