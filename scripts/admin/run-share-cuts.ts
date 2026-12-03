/**
 * Make every share cut the app has asked for (phase598).
 *
 * An agent taps "Share video"; `POST /api/mobile/agent/share-video` writes a
 * `share_cuts` row `requested` and the app asks again every two seconds.
 * launchd keeps this running (`com.percho.share-cuts.plist`): it looks every
 * three seconds and never ends, and each time something is waiting it runs
 * `pnpm share-cuts --once` as a process of its own — so the cutting is always
 * done by the code now in the reference worktree, and nobody restarts this
 * after a merge. (On this Mac launchd was found holding back every start it
 * was not asked for by hand — a ten-second `StartInterval` never fired and a
 * `KeepAlive` job that ended was not started again — so the job must not
 * depend on being restarted. After loading the plist: `launchctl kickstart
 * gui/$(id -u)/com.percho.share-cuts`.)
 * For each waiting row, oldest first:
 *
 *   1. the film as an MP4, from Stream's downloads API
 *   2. the mark and the closing card, drawn as HTML and shot by headless
 *      Chrome at the film's own size (`apps/web/lib/share/share-cut.ts`)
 *   3. ffmpeg: the film under the mark, then the card
 *   4. upload to `ai-videos/share-cuts/<film uid>.mp4`, row `ready`
 *
 * A cut takes about half a minute. One that fails is marked `failed` with the
 * reason and the app is given the film as it is; `--retry` asks for the
 * failed ones again.
 *
 * Usage, from apps/web:
 *   pnpm share-cuts --once     # whatever is waiting, then stop
 *   pnpm share-cuts --retry    # ask for the failed ones again, then as --once
 *   pnpm share-cuts            # keep looking, for good (launchd)
 *
 * Runs with the service role from scripts/admin/ (CLAUDE.md §3).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import QRCode from 'qrcode';
import { requestDownload } from '../../apps/web/lib/cloudflare/stream.js';
import {
  CUT_QR_URL,
  type Frame,
  cutArgs,
  cutPath,
  endCardHtml,
  markHtml,
} from '../../apps/web/lib/share/share-cut.js';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BUCKET = 'ai-videos';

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
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not found in .env.local');
  process.exit(1);
}
const sb = createClient(url, key);

const stamp = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const say = (line: string) => console.log(`${stamp()} ${line}`);
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The film's MP4 address, once Cloudflare has made it. */
async function filmUrl(uid: string): Promise<string> {
  for (let i = 0; i < 60; i++) {
    const d = await requestDownload(uid);
    if (d.url) return d.url;
    await wait(2000);
  }
  throw new Error('stream download not ready after 120 s');
}

function probe(film: string): Frame & { fps: number; hasAudio: boolean; durationS: number } {
  const out = JSON.parse(
    execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'stream=codec_type,width,height,r_frame_rate:format=duration',
        '-of',
        'json',
        film,
      ],
      { encoding: 'utf8' },
    ),
  ) as {
    streams: { codec_type: string; width?: number; height?: number; r_frame_rate?: string }[];
    format: { duration?: string };
  };
  const v = out.streams.find((s) => s.codec_type === 'video');
  if (!v?.width || !v.height) throw new Error('film has no picture');
  const [n, d] = (v.r_frame_rate ?? '30/1').split('/').map(Number);
  const fps = n && d ? Math.round(n / d) : 30;
  return {
    width: v.width,
    height: v.height,
    fps: fps > 0 && fps <= 60 ? fps : 30,
    hasAudio: out.streams.some((s) => s.codec_type === 'audio'),
    durationS: Number(out.format.duration ?? 0),
  };
}

/** A page as a PNG the size of the frame; the page's own background is kept (the mark's is clear). */
function shoot(html: string, frame: Frame, dir: string, name: string): string {
  const page = join(dir, `${name}.html`);
  const png = join(dir, `${name}.png`);
  writeFileSync(page, html);
  execFileSync(
    CHROME,
    [
      '--headless',
      '--disable-gpu',
      '--hide-scrollbars',
      '--default-background-color=00000000',
      '--force-device-scale-factor=1',
      `--window-size=${frame.width},${frame.height}`,
      `--screenshot=${png}`,
      `file://${page}`,
    ],
    { stdio: 'ignore', timeout: 60_000 },
  );
  if (!existsSync(png)) throw new Error(`chrome made no ${name}`);
  return png;
}

async function cut(row: { id: string; film_uid: string }): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'share-cut-'));
  try {
    const film = join(dir, 'film.mp4');
    const res = await fetch(await filmUrl(row.film_uid));
    if (!res.ok) throw new Error(`film download ${res.status}`);
    writeFileSync(film, Buffer.from(await res.arrayBuffer()));

    const p = probe(film);
    const mark = shoot(markHtml(p), p, dir, 'mark');
    const qr = await QRCode.toString(CUT_QR_URL, {
      type: 'svg',
      margin: 0,
      errorCorrectionLevel: 'M',
      color: { dark: '#111111', light: '#FFFFFF' },
    });
    const card = shoot(endCardHtml(p, qr), p, dir, 'card');
    const out = join(dir, 'cut.mp4');
    execFileSync(
      'ffmpeg',
      ['-hide_banner', '-loglevel', 'error', ...cutArgs({ film, mark, card, out, ...p })],
      { stdio: ['ignore', 'ignore', 'inherit'], timeout: 600_000 },
    );

    const path = cutPath(row.film_uid);
    const { error } = await sb.storage
      .from(BUCKET)
      .upload(path, readFileSync(out), { contentType: 'video/mp4', upsert: true });
    if (error) throw new Error(`upload: ${error.message}`);
    // The path is reused when the design changes; the query keeps a stale copy from being served.
    return `${sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Cut whatever is waiting; a failure is written on its row, not thrown. */
async function pass(): Promise<void> {
  const { data: rows, error } = await sb
    .from('share_cuts')
    .select('id,film_uid')
    .eq('status', 'requested')
    .order('requested_at');
  if (error) {
    console.error(`${stamp()} share_cuts unreadable: ${error.message}`);
    return;
  }
  for (const row of rows ?? []) {
    const began = Date.now();
    try {
      const cutUrl = await cut(row);
      await sb
        .from('share_cuts')
        .update({ status: 'ready', url: cutUrl, error: null, ready_at: new Date().toISOString() })
        .eq('id', row.id);
      say(`cut ${row.film_uid} in ${Math.round((Date.now() - began) / 1000)} s`);
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      await sb
        .from('share_cuts')
        .update({ status: 'failed', error: reason.slice(0, 500) })
        .eq('id', row.id);
      say(`FAILED ${row.film_uid}: ${reason}`);
    }
  }
}

const LOOK_EVERY_MS = 3000;

async function main() {
  const retry = process.argv.includes('--retry');
  if (retry) {
    await sb
      .from('share_cuts')
      .update({ status: 'requested', error: null, requested_at: new Date().toISOString() })
      .eq('status', 'failed');
  }
  if (retry || process.argv.includes('--once')) {
    await pass();
    return;
  }
  for (;;) {
    const { count } = await sb
      .from('share_cuts')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'requested');
    if (count) spawnSync('pnpm', ['--silent', 'share-cuts', '--once'], { stdio: 'inherit' });
    await wait(LOOK_EVERY_MS);
  }
}

void main();
