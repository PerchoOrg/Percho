/**
 * Make every share cut the app has asked for (phase598).
 *
 * An agent taps "Share video"; `POST /api/mobile/agent/share-video` writes a
 * `share_cuts` row `requested` and the app asks again every two seconds.
 * launchd runs this every ten seconds (`com.percho.share-cuts.plist`); it
 * does nothing when no row is waiting. For each waiting row, oldest first:
 *
 *   1. the film as an MP4, from Stream's downloads API
 *   2. the mark and the closing card, drawn as HTML and shot by headless
 *      Chrome at the film's own size (`apps/web/lib/share/share-cut.ts`)
 *   3. ffmpeg: the film under the mark, then the card
 *   4. upload to `ai-videos/share-cuts/<film uid>/<agent id>.mp4`, row `ready`
 *
 * A cut takes about half a minute. One that fails is marked `failed` with the
 * reason and the app is given the film as it is; `--retry` asks for the
 * failed ones again.
 *
 * Usage, from apps/web:
 *   pnpm share-cuts            # whatever is waiting
 *   pnpm share-cuts --retry    # and the failed ones
 *
 * Runs with the service role from scripts/admin/ (CLAUDE.md §3).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { requestDownload } from '../../apps/web/lib/cloudflare/stream.js';
import {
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
      // Long enough for the agent's photo to arrive.
      '--virtual-time-budget=5000',
      `--screenshot=${png}`,
      `file://${page}`,
    ],
    { stdio: 'ignore', timeout: 60_000 },
  );
  if (!existsSync(png)) throw new Error(`chrome made no ${name}`);
  return png;
}

async function cut(row: { id: string; film_uid: string; agent_id: string }): Promise<string> {
  const { data: agent } = await sb
    .from('agents')
    .select('name,brokerage,phone,headshot_url')
    .eq('id', row.agent_id)
    .maybeSingle();
  if (!agent) throw new Error('no such agent');

  const dir = mkdtempSync(join(tmpdir(), 'share-cut-'));
  try {
    const film = join(dir, 'film.mp4');
    const res = await fetch(await filmUrl(row.film_uid));
    if (!res.ok) throw new Error(`film download ${res.status}`);
    writeFileSync(film, Buffer.from(await res.arrayBuffer()));

    const p = probe(film);
    const mark = shoot(markHtml(p), p, dir, 'mark');
    const card = shoot(
      endCardHtml(p, {
        name: agent.name,
        brokerage: agent.brokerage,
        phone: agent.phone,
        photoUrl: agent.headshot_url,
      }),
      p,
      dir,
      'card',
    );
    const out = join(dir, 'cut.mp4');
    execFileSync(
      'ffmpeg',
      ['-hide_banner', '-loglevel', 'error', ...cutArgs({ film, mark, card, out, ...p })],
      { stdio: ['ignore', 'ignore', 'inherit'], timeout: 600_000 },
    );

    const path = cutPath(row.film_uid, row.agent_id);
    const { error } = await sb.storage
      .from(BUCKET)
      .upload(path, readFileSync(out), { contentType: 'video/mp4', upsert: true });
    if (error) throw new Error(`upload: ${error.message}`);
    // The path is reused when a card changes; the query keeps a stale copy from being served.
    return `${sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main() {
  if (process.argv.includes('--retry')) {
    await sb
      .from('share_cuts')
      .update({ status: 'requested', error: null, requested_at: new Date().toISOString() })
      .eq('status', 'failed');
  }
  const { data: rows, error } = await sb
    .from('share_cuts')
    .select('id,film_uid,agent_id')
    .eq('status', 'requested')
    .order('requested_at');
  if (error) {
    console.error(`${stamp()} share_cuts unreadable: ${error.message}`);
    process.exit(1);
  }
  for (const row of rows ?? []) {
    const began = Date.now();
    try {
      const cutUrl = await cut(row);
      await sb
        .from('share_cuts')
        .update({ status: 'ready', url: cutUrl, error: null, ready_at: new Date().toISOString() })
        .eq('id', row.id);
      say(
        `cut ${row.film_uid} for ${row.agent_id} in ${Math.round((Date.now() - began) / 1000)} s`,
      );
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      await sb
        .from('share_cuts')
        .update({ status: 'failed', error: reason.slice(0, 500) })
        .eq('id', row.id);
      say(`FAILED ${row.film_uid} for ${row.agent_id}: ${reason}`);
    }
  }
}

void main();
