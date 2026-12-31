/**
 * Make every share cut the app has asked for (phase598).
 *
 * An agent taps "Share video"; `POST /api/mobile/agent/share-video` writes a
 * `share_cuts` row `requested` — with the `details` the cut is drawn from —
 * and the app asks again every two seconds.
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
 *   1. the film as an MP4, from Stream's downloads API, taken off it again
 *   2. the mark and the closing card, drawn as HTML and shot by headless
 *      Chrome at the film's own size (`apps/web/lib/share/share-cut.ts`)
 *   3. ffmpeg: the film under the mark, less its own closing card, then the card
 *   4. upload to `ai-videos/share-cuts/<film uid>.mp4` — or
 *      `<film uid>/<agent>.mp4` when the card names an agent — row `ready`
 *
 * Steps 1 and 3's first half are done once per film (phase637): the film
 * under the mark and the cut's sound are kept in
 * `~/Library/Caches/percho-share-cuts/`, and a cut is the closing page drawn,
 * encoded (five seconds of a still) and joined to them without re-encoding.
 * So the first cut of a film takes about half a minute and every other —
 * each carded agent's — a few seconds. The kept parts are this job's own work and
 * may be deleted at any time; they are made again when missing. With every
 * `--fill` those of a film that has not played for a day are (phase1299).
 *
 * A first cut takes about half a minute. One that fails is marked `failed` with the
 * reason and the app is told to try later (the next ask after a minute
 * requests it again); `--retry` asks for the failed ones again.
 *
 * `--fill` (phase624) asks for the cut everyone shares of every film now
 * playing that has none in the current design, so an agent's first share of a
 * film does not wait. The forever loop does the same every ten minutes, which
 * is how a new film gets its cut.
 *
 * Usage, from apps/web:
 *   pnpm share-cuts --once     # whatever is waiting, then stop
 *   pnpm share-cuts --retry    # ask for the failed ones again, then as --once
 *   pnpm share-cuts --fill     # ask for every playing film's cut, then as --once
 *   pnpm share-cuts            # keep looking, for good (launchd)
 *
 * Runs with the service role from scripts/admin/ (CLAUDE.md §3).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import QRCode from 'qrcode';
import { deleteDownload, requestDownload } from '../../apps/web/lib/cloudflare/stream.js';
import { staleParts } from '../../apps/web/lib/share/kept-parts.js';
import {
  BODY_VERSION,
  type CutDetails,
  type Frame,
  VIDEO_DOWNLOADS,
  bodyArgs,
  cutKey,
  cutPath,
  cutQrUrl,
  endCardHtml,
  endCardTrim,
  joinArgs,
  markHtml,
  soundArgs,
  tailArgs,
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
  // Headless Chrome now and then exits at once when another is starting (seen 2026-12-03); once more.
  for (let tries = 0; ; tries++) {
    try {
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
      break;
    } catch (e) {
      // On a busy Mac Chrome draws the picture and then overruns its own time to
      // close, which is an error code and no fault in the picture (2026-12-25:
      // four cuts thrown away with their pictures made).
      if (existsSync(png)) break;
      if (tries >= 2) throw e;
      // Give whatever stopped it a moment before the next try.
      spawnSync('sleep', ['2']);
    }
  }
  if (!existsSync(png)) throw new Error(`chrome made no ${name}`);
  return png;
}

/** The sharer's picture as a data URI, so the card's page loads nothing; null when it cannot be had. */
async function photoData(photoUrl: string | null): Promise<string | null> {
  if (!photoUrl) return null;
  try {
    const res = await fetch(photoUrl);
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? 'image/jpeg';
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
  } catch {
    return null;
  }
}

type Waiting = { id: string; film_uid: string; agent_id: string | null; details: unknown };

const run = (args: string[]) =>
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args], {
    stdio: ['ignore', 'ignore', 'inherit'],
    timeout: 600_000,
  });

const KEPT = join(homedir(), 'Library', 'Caches', 'percho-share-cuts');

type Body = ReturnType<typeof probe> & { dir: string };

/**
 * The parts of a cut that are the same whoever shares it — the film under
 * the mark (`body.mp4`), the sound (`sound.m4a`), a picture of the place
 * (`place.jpg`) — made once and kept. Built beside its place and moved in
 * whole, so a half-made one is never read.
 */
async function body(filmUid: string, trimS: number): Promise<Body> {
  const dir = join(KEPT, `${filmUid}-b${BODY_VERSION}-t${trimS}`);
  const facts = join(dir, 'probe.json');
  if (existsSync(facts)) return { ...JSON.parse(readFileSync(facts, 'utf8')), dir };

  mkdirSync(KEPT, { recursive: true });
  const work = mkdtempSync(join(KEPT, 'making-'));
  try {
    const film = join(work, 'film.mp4');
    const res = await fetch(await filmUrl(filmUid));
    if (!res.ok) throw new Error(`film download ${res.status}`);
    writeFileSync(film, Buffer.from(await res.arrayBuffer()));
    // Stream's file has no mark on it and anyone may fetch it: it goes as soon as it is here.
    await deleteDownload(filmUid);
    const p = probe(film);
    const mark = shoot(markHtml(p), p, work, 'mark');
    run(bodyArgs({ film, mark, out: join(work, 'body.mp4'), ...p, trimS }));
    run(soundArgs({ film, out: join(work, 'sound.m4a'), ...p, trimS }));
    // The picture beside the place's name: the film a second in, past any fade.
    spawnSync('ffmpeg', [
      ...['-y', '-v', 'error', '-ss', '1', '-i', film],
      ...['-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '4', join(work, 'place.jpg')],
    ]);
    for (const made of ['film.mp4', 'mark.html', 'mark.png'])
      rmSync(join(work, made), { force: true });
    writeFileSync(join(work, 'probe.json'), JSON.stringify(p));
    rmSync(dir, { recursive: true, force: true });
    renameSync(work, dir);
    return { ...p, dir };
  } catch (e) {
    rmSync(work, { recursive: true, force: true });
    throw e;
  }
}

async function cut(row: Waiting): Promise<string> {
  const details = row.details as CutDetails | null;
  if (!details?.place) throw new Error('row has no details');
  const kept = await body(row.film_uid, details.trimS);
  const dir = mkdtempSync(join(tmpdir(), 'share-cut-'));
  try {
    const qr = await QRCode.toString(cutQrUrl(details.sharer?.slug), {
      type: 'svg',
      margin: 0,
      errorCorrectionLevel: 'M',
      color: { dark: '#111111', light: '#FFFFFF' },
    });
    const photo = await photoData(details.sharer?.photoUrl ?? null);
    const still = join(kept.dir, 'place.jpg');
    const placePhoto = existsSync(still)
      ? `data:image/jpeg;base64,${readFileSync(still).toString('base64')}`
      : null;
    const card = shoot(endCardHtml(kept, qr, details, photo, placePhoto), kept, dir, 'card');
    const tail = join(dir, 'tail.mp4');
    run(tailArgs({ card, out: tail, ...kept, trimS: details.trimS }));
    const list = join(dir, 'parts.txt');
    writeFileSync(list, `file '${join(kept.dir, 'body.mp4')}'\nfile '${tail}'\n`);
    const out = join(dir, 'cut.mp4');
    run(joinArgs({ list, sound: join(kept.dir, 'sound.m4a'), out }));

    const path = cutPath(row.film_uid, row.agent_id);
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

/** Every row of a read, a thousand at a time (PostgREST stops at 1,000). */
async function all<T>(
  read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await read(from, from + 999);
    if (error) throw new Error(`read failed: ${JSON.stringify(error)}`);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

type Assembly = { place_id: string; cf_stream_uid: string | null; ordered_clips: unknown };

/** The newest finished film of each place: `rows` come newest first. */
function newest(rows: Assembly[]): Map<string, Assembly> {
  const by = new Map<string, Assembly>();
  for (const r of rows) if (r.cf_stream_uid && !by.has(r.place_id)) by.set(r.place_id, r);
  return by;
}

/**
 * Ask for the cut everyone shares of every film now playing — a community's
 * newest finished film of Percho's own, a city's newest — where there is no
 * row in the current design. Returns how many were asked for: none while no
 * film may be had as a file (phase1627).
 */
async function fill(): Promise<number> {
  if (!VIDEO_DOWNLOADS) return 0;
  const wanted: { uid: string; details: CutDetails }[] = [];

  const communities = await all<{ id: string; name: string; city: string | null; state: string }>(
    (from, to) =>
      sb.from('communities').select('id,name,city,state').eq('status', 'active').range(from, to),
  );
  // Only communities with a film matter; read the films first and look the places up in a map.
  const communityFilms = newest(
    (
      await all<{ community_id: string; cf_stream_uid: string | null; ordered_clips: unknown }>(
        (from, to) =>
          sb
            .from('tour_assemblies')
            .select('community_id,cf_stream_uid,ordered_clips')
            .eq('status', 'ready')
            .is('agent_film_id', null)
            .order('created_at', { ascending: false })
            .order('id')
            .range(from, to),
      )
    ).map((r) => ({ ...r, place_id: r.community_id })),
  );
  const communityById = new Map(communities.map((c) => [c.id, c]));
  for (const [id, film] of communityFilms) {
    const c = communityById.get(id);
    if (!c || !film.cf_stream_uid) continue;
    wanted.push({
      uid: film.cf_stream_uid,
      details: {
        place: c.name,
        sub: c.city ? `${c.city}, ${c.state}` : null,
        trimS: endCardTrim(film.ordered_clips),
        sharer: null,
      },
    });
  }

  const { data: cities, error: citiesError } = await sb
    .from('cities')
    .select('id,name,state')
    .eq('status', 'active');
  if (citiesError) throw new Error(`cities: ${citiesError.message}`);
  const cityFilms = newest(
    (
      await all<{ city_id: string; cf_stream_uid: string | null; ordered_clips: unknown }>(
        (from, to) =>
          sb
            .from('city_tour_assemblies')
            .select('city_id,cf_stream_uid,ordered_clips')
            .eq('status', 'ready')
            .order('created_at', { ascending: false })
            .order('id')
            .range(from, to),
      )
    ).map((r) => ({ ...r, place_id: r.city_id })),
  );
  for (const c of cities ?? []) {
    const film = cityFilms.get(c.id);
    if (!film?.cf_stream_uid) continue;
    wanted.push({
      uid: film.cf_stream_uid,
      details: {
        place: `${c.name}, ${c.state}`,
        sub: null,
        trimS: endCardTrim(film.ordered_clips),
        sharer: null,
      },
    });
  }

  const have = new Map(
    (
      await all<{ id: string; film_uid: string; card: string; status: string }>((from, to) =>
        sb
          .from('share_cuts')
          .select('id,film_uid,card,status')
          .is('agent_id', null)
          .order('id')
          .range(from, to),
      )
    ).map((r) => [r.film_uid, r]),
  );
  let asked = 0;
  for (const w of wanted) {
    const key = cutKey(w.details);
    const row = have.get(w.uid);
    if (row?.card === key) continue;
    const ask = {
      status: 'requested',
      card: key,
      details: w.details,
      url: null,
      error: null,
      requested_at: new Date().toISOString(),
      ready_at: null,
    };
    const { error } = row
      ? await sb.from('share_cuts').update(ask).eq('id', row.id)
      : await sb.from('share_cuts').insert({ film_uid: w.uid, agent_id: null, ...ask });
    if (error) say(`fill: ${w.uid} not asked: ${error.message}`);
    else asked++;
  }
  return asked;
}

/** Take away the kept parts of films that no longer play (`staleParts`). */
async function prune(): Promise<void> {
  if (!existsSync(KEPT)) return;
  const films = await all<{ cf_stream_uid: string | null; place: string }>((from, to) =>
    sb
      .from('tour_assemblies')
      .select('cf_stream_uid, community_id, agent_film_id')
      .eq('status', 'ready')
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to)
      .then(({ data, error }) => ({
        data:
          data?.map((r) => ({
            cf_stream_uid: r.cf_stream_uid,
            // Every cut of a Spotlight stays: the one it plays is the voice its agent chose, not the newest.
            place: r.agent_film_id ? r.cf_stream_uid : r.community_id,
          })) ?? null,
        error,
      })),
  );
  const cities = await all<{ cf_stream_uid: string | null; place: string }>((from, to) =>
    sb
      .from('city_tour_assemblies')
      .select('cf_stream_uid, place:city_id')
      .eq('status', 'ready')
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to),
  );
  const playing = new Set<string>();
  const seen = new Set<string>();
  for (const f of [...films, ...cities]) {
    if (!f.cf_stream_uid || seen.has(f.place)) continue;
    seen.add(f.place);
    playing.add(f.cf_stream_uid);
  }
  // A read that came back with nothing is not a reason to clear everything.
  if (playing.size === 0) return;
  const folders = readdirSync(KEPT).map((name) => ({
    name,
    at: statSync(join(KEPT, name)).mtimeMs,
  }));
  const stale = staleParts(folders, playing, Number(BODY_VERSION), Date.now());
  for (const name of stale) rmSync(join(KEPT, name), { recursive: true, force: true });
  if (stale.length > 0) say(`prune: parts of ${stale.length} film(s) that no longer play`);
}

/** Cut whatever is waiting; a failure is written on its row, not thrown. */
async function pass(): Promise<void> {
  // One at a time, looked up afresh each time: a cut an agent is waiting for
  // (it names them) goes before the ones `--fill` asked for, however many of
  // those are left. On 2026-12-03 the owner's own share waited behind five
  // background cuts on a busy Mac and the app gave up.
  const tried = new Set<string>();
  for (;;) {
    const { data: rows, error } = await sb
      .from('share_cuts')
      .select('id,film_uid,agent_id,details')
      .eq('status', 'requested')
      .order('agent_id', { ascending: true, nullsFirst: false })
      .order('requested_at')
      .limit(20);
    if (error) {
      console.error(`${stamp()} share_cuts unreadable: ${error.message}`);
      return;
    }
    const row = (rows ?? []).find((r) => !tried.has(r.id));
    if (!row) return;
    tried.add(row.id);
    const began = Date.now();
    try {
      const cutUrl = await cut(row);
      await sb
        .from('share_cuts')
        .update({ status: 'ready', url: cutUrl, error: null, ready_at: new Date().toISOString() })
        .eq('id', row.id);
      say(
        `cut ${row.film_uid}${row.agent_id ? ' (carded)' : ''} in ${Math.round((Date.now() - began) / 1000)} s`,
      );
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
const FILL_EVERY_MS = 10 * 60_000;

async function main() {
  const retry = process.argv.includes('--retry');
  if (retry) {
    await sb
      .from('share_cuts')
      .update({ status: 'requested', error: null, requested_at: new Date().toISOString() })
      .eq('status', 'failed');
  }
  const fillNow = process.argv.includes('--fill');
  if (fillNow) {
    say(`fill: asked for ${await fill()} cut(s)`);
    await prune();
  }
  if (retry || fillNow || process.argv.includes('--once')) {
    await pass();
    return;
  }
  let filled = 0;
  for (;;) {
    if (Date.now() - filled > FILL_EVERY_MS) {
      filled = Date.now();
      // A failed look must not stop the cutting; it is tried again in ten minutes.
      spawnSync('pnpm', ['--silent', 'share-cuts', '--fill'], { stdio: 'inherit' });
    }
    const { count } = await sb
      .from('share_cuts')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'requested');
    if (count) spawnSync('pnpm', ['--silent', 'share-cuts', '--once'], { stdio: 'inherit' });
    await wait(LOOK_EVERY_MS);
  }
}

void main();
