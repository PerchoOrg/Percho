/**
 * Record every background track's length in the BGM sidecar (phase366.25).
 *
 * The plan leaves out a track shorter than the film it scores: the mux loops a
 * short track (`-stream_loop -1`), and two 118-second city films played their
 * 80- and 98-second tracks a second time from the top. It can only do that for
 * tracks whose length it knows — `BgmState.seconds`, which this fills.
 *
 * Downloads each track in the bucket, reads its length with ffprobe, and
 * writes the map back into `bgm/_state/state.json`, keeping everything else in
 * the sidecar as it was. Re-running is safe; it re-measures every track.
 *
 * `--level` also brings every track to one loudness (phase1277, owner
 * 2026-12-25: 「160」, on a plan that said so). The home cards play the file as
 * it is, and the files ran from −21 to −8 LUFS, so one home whispered and the
 * next one shouted; a film levels its own music and hears no difference. The
 * file as it was is copied to `_originals/<path>` first and never written over.
 *
 * Runs with the service role. CLAUDE.md §3 permits that here: this file lives
 * in scripts/admin/ and is invoked by hand.
 *
 * Usage, from apps/web (source .env.local first):
 *   pnpm exec tsx ../../scripts/admin/measure-bgm.ts [--level]
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { BGM_BUCKET, BGM_STATE_PATH, BGM_VIBES } from '../../apps/web/lib/bgm/storage';

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name}. Source .env.local first.`);
  return v;
}

/** Where every track plays; one within a unit of it is left as it is. */
const LEVEL_LUFS = -16;

function loudness(file: string): number {
  const log = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128', '-f', 'null', '-'],
    { encoding: 'utf8' },
  ).stderr;
  return Number(/I:\s+(-?[\d.]+)/.exec(log.slice(log.lastIndexOf('Summary')))?.[1]);
}

/** One gain for the whole track, so its own dynamics stay; peaks held under −1.5 dB. */
function levelled(file: string, dir: string): Buffer | null {
  const gain = LEVEL_LUFS - loudness(file);
  if (!Number.isFinite(gain) || Math.abs(gain) <= 1) return null;
  const out = join(dir, 'level.mp3');
  execFileSync('ffmpeg', [
    ...['-v', 'error', '-y', '-i', file, '-map', '0:a', '-map_metadata', '0'],
    ...['-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:level=false`, '-b:a', '192k', out],
  ]);
  return readFileSync(out);
}

async function main() {
  const LEVEL = process.argv.includes('--level');
  const sb = createClient(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
  );
  const dir = mkdtempSync(join(tmpdir(), 'bgm-'));
  const seconds: Record<string, number> = {};
  try {
    for (const vibe of BGM_VIBES) {
      const { data } = await sb.storage.from(BGM_BUCKET).list(vibe, { limit: 1000 });
      for (const obj of data ?? []) {
        if (!/\.mp3$/i.test(obj.name)) continue;
        const path = `${vibe}/${obj.name}`;
        const { data: blob, error } = await sb.storage.from(BGM_BUCKET).download(path);
        if (error || !blob) {
          console.warn(`skip ${path}: ${error?.message}`);
          continue;
        }
        const file = join(dir, 'track.mp3');
        writeFileSync(file, Buffer.from(await blob.arrayBuffer()));
        const out = execFileSync(
          'ffprobe',
          ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file],
          { encoding: 'utf8' },
        );
        const s = Math.round(Number(out.trim()) * 10) / 10;
        const bytes = LEVEL ? levelled(file, dir) : null;
        if (bytes) {
          const kept = await sb.storage.from(BGM_BUCKET).copy(path, `_originals/${path}`);
          // A copy that is there already is the original; anything else is a reason to stop.
          if (kept.error && !/exists|duplicate/i.test(kept.error.message)) {
            throw new Error(`original of ${path} not kept: ${kept.error.message}`);
          }
          const put = await sb.storage
            .from(BGM_BUCKET)
            .upload(path, bytes, { contentType: 'audio/mpeg', upsert: true });
          if (put.error) throw new Error(`${path} not written: ${put.error.message}`);
          console.log(`levelled ${path}`);
        }
        if (s > 0) seconds[path] = s;
        console.log(`${s.toFixed(1).padStart(6)}  ${path}`);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  // Read now, not at the start: a track may have been approved or refused since.
  const { data: stateBlob, error: stateErr } = await sb.storage
    .from(BGM_BUCKET)
    .download(BGM_STATE_PATH);
  if (stateErr || !stateBlob) throw new Error(`cannot read the sidecar: ${stateErr?.message}`);
  const state = JSON.parse(await stateBlob.text()) as Record<string, unknown>;
  const body = JSON.stringify({ ...state, seconds, updated_at: new Date().toISOString() }, null, 2);
  const { error } = await sb.storage
    .from(BGM_BUCKET)
    .upload(BGM_STATE_PATH, new Blob([body], { type: 'application/json' }), {
      contentType: 'application/json',
      upsert: true,
    });
  if (error) throw new Error(`sidecar write failed: ${error.message}`);
  console.log(`recorded ${Object.keys(seconds).length} track lengths`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
