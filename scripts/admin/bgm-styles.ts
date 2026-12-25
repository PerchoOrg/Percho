/**
 * Music for the films, a style at a time (phase1277) — owner 2026-12-25: 「160」.
 *
 * Four steps, each safe to run again; files wait in ~/.config/percho/bgm-styles.
 *
 *   make   <style,…> [--count 12] [--from 0]   ask Lyria for the tracks not made yet ($0.10 each)
 *   hear   [style,…]                            measure each, and have a model listen for a voice or a jolt
 *   upload <style,…> [--only id,…]              what was heard and is fit, levelled, into the library as PENDING
 *   approve <file with paths to refuse, or ->   what was reviewed goes in, the refused are rejected
 *
 * Nothing reaches a film before `approve`: `pull-bgm.sh` and the plan both
 * leave pending tracks out, and the sidecar is written before the files are.
 *
 * Without --apply every step only says what it would do.
 * Usage, from apps/web (source .env.local first):
 *   pnpm exec tsx ../../scripts/admin/bgm-styles.ts make marimba --count 12 --apply
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { geminiGenerate } from '../../apps/web/lib/ai/gemini';
import { LYRIA_COST_USD } from '../../apps/web/lib/ai/prices';
import { buildStylePrompt, generateLyriaTrack } from '../../apps/web/lib/bgm/lyria';
import { readBgmState, writeBgmState } from '../../apps/web/lib/bgm/state-store';
import { BGM_BUCKET, type BgmTrackMeta } from '../../apps/web/lib/bgm/storage';
import {
  BGM_STYLES,
  type BgmStyle,
  TRACKS_PER_STYLE,
  styledTrack,
} from '../../apps/web/lib/bgm/styles';
import { createServiceClient } from '../../apps/web/lib/supabase/server';

const DIR = join(homedir(), '.config', 'percho', 'bgm-styles');
const HEARD = join(DIR, 'heard.json');
/** The longest community film is about 97 s; under this a track would loop. */
const MIN_SECONDS = 100;
const ASK_SECONDS = 115;
/** Every track in the library plays at this level (the home cards play the file as it is). */
const LEVEL = 'loudnorm=I=-16:TP=-1.5:LRA=11';
const LISTENER = process.env.GEMINI_VO_MODEL ?? 'gemini-3.5-flash';

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const num = (flag: string, or: number) =>
  args.includes(flag) ? Number(args[args.indexOf(flag) + 1]) : or;
const styles = (list: string | undefined): BgmStyle[] =>
  !list || list.startsWith('--')
    ? [...BGM_STYLES]
    : list.split(',').map((key) => {
        const s = BGM_STYLES.find((x) => x.key === key);
        if (!s) throw new Error(`no style ${key}: ${BGM_STYLES.map((x) => x.key).join(' ')}`);
        return s;
      });

interface Heard {
  seconds: number;
  lufs: number;
  range: number;
  voice: boolean;
  jolt: boolean;
  plays: string;
}
const heard = (): Record<string, Heard> =>
  existsSync(HEARD) ? JSON.parse(readFileSync(HEARD, 'utf8')) : {};
const idOf = (s: BgmStyle, n: number) => `${s.key}-${String(n).padStart(2, '0')}`;
const fileOf = (id: string) => join(DIR, `${id}.mp3`);

async function pooled<T>(items: readonly T[], width: number, job: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: width }, async () => {
      for (let i = next++; i < items.length; i = next++) await job(items[i] as T);
    }),
  );
}

async function make(list: BgmStyle[]) {
  const from = num('--from', 0);
  const jobs = list
    .flatMap((s) => Array.from({ length: num('--count', 12) }, (_, i) => ({ s, n: from + i })))
    .filter(({ s, n }) => !existsSync(fileOf(idOf(s, n))));
  console.log(`${jobs.length} track(s) to make, $${(jobs.length * LYRIA_COST_USD).toFixed(2)}`);
  if (!APPLY) return;
  let made = 0;
  await pooled(jobs, 6, async ({ s, n }) => {
    const id = idOf(s, n);
    try {
      const track = await generateLyriaTrack(
        buildStylePrompt(styledTrack(s, n).brief, ASK_SECONDS),
        { signal: AbortSignal.timeout(300_000) },
      );
      writeFileSync(fileOf(id), track.bytes);
      made++;
    } catch (e) {
      console.warn(`  ${id}: ${e instanceof Error ? e.message : e}`);
    }
  });
  console.log(`${made} made, $${(made * LYRIA_COST_USD).toFixed(2)} spent`);
}

function measure(file: string): Pick<Heard, 'seconds' | 'lufs' | 'range'> {
  const seconds = Number(
    execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file],
      { encoding: 'utf8' },
    ),
  );
  const log = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128', '-f', 'null', '-'],
    { encoding: 'utf8' },
  ).stderr;
  const sum = log.slice(log.lastIndexOf('Summary'));
  return {
    seconds: Math.round(seconds * 10) / 10,
    lufs: Number(/I:\s+(-?[\d.]+)/.exec(sum)?.[1]),
    range: Number(/LRA:\s+([\d.]+)/.exec(sum)?.[1]),
  };
}

const LISTEN = `Listen to this whole track. It will play quietly under a narrator.
JSON only:
{"voice": true if a human voice is heard anywhere (singing, humming, choir, speech, vocal samples), else false,
 "jolt": true if there is a sudden loud entrance, a drop, a build-up to a climax, a long silence, or noise or a glitch, else false,
 "plays": "the instruments you hear, the leading one first, in a few words"}`;

async function hear(list: BgmStyle[]) {
  const all = heard();
  const ids = list
    .flatMap((s) => Array.from({ length: TRACKS_PER_STYLE }, (_, n) => idOf(s, n)))
    .filter((id) => existsSync(fileOf(id)) && !all[id]);
  console.log(`${ids.length} track(s) to hear`);
  if (!APPLY) return;
  await pooled(ids, 4, async (id) => {
    const answer = await geminiGenerate(
      LISTENER,
      {
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: 'audio/mp3',
                  data: readFileSync(fileOf(id)).toString('base64'),
                },
              },
              { text: LISTEN },
            ],
          },
        ],
        generationConfig: { maxOutputTokens: 2048, responseMimeType: 'application/json' },
      },
      { label: 'bgm-hear', timeoutMs: 120_000, retries: 3 },
    );
    if (!answer.ok || !answer.text) return console.warn(`  ${id}: not heard`);
    try {
      const said = JSON.parse(answer.text) as Partial<Heard>;
      all[id] = {
        ...measure(fileOf(id)),
        voice: said.voice === true,
        jolt: said.jolt === true,
        plays: String(said.plays ?? ''),
      };
    } catch {
      console.warn(`  ${id}: answer not readable`);
    }
  });
  writeFileSync(HEARD, JSON.stringify(all, null, 1));
  for (const s of list) {
    for (let n = 0; n < TRACKS_PER_STYLE; n++) {
      const h = all[idOf(s, n)];
      if (!h) continue;
      console.log(
        `${fit(h) ? 'ok  ' : 'OUT '} ${idOf(s, n).padEnd(20)} ${h.seconds}s ${h.lufs} LUFS range ${h.range}${h.voice ? ' VOICE' : ''}${h.jolt ? ' JOLT' : ''}  ${h.plays}`,
      );
    }
  }
}

/** Long enough, nobody singing, nothing sudden, and level throughout. */
const fit = (h: Heard) => h.seconds >= MIN_SECONDS && !h.voice && !h.jolt && h.range <= 9;

async function upload(list: BgmStyle[]) {
  const all = heard();
  const sb = createServiceClient();
  const state = await readBgmState();
  const held = new Set(Object.values(state.meta ?? {}).map((m) => m.title));
  const jobs: Array<{ id: string; path: string; meta: BgmTrackMeta }> = [];
  for (const s of list) {
    const good = Array.from({ length: TRACKS_PER_STYLE }, (_, n) => n).filter((n) => {
      const h = all[idOf(s, n)];
      return h && fit(h);
    });
    const only = args.includes('--only') ? args[args.indexOf('--only') + 1]?.split(',') : null;
    for (const n of good.filter((g) => !only || only.includes(idOf(s, g)))) {
      const title = styledTrack(s, n).title;
      if (held.has(title)) continue;
      jobs.push({
        id: idOf(s, n),
        path: `acoustic/ai-${s.key}-${title.toLowerCase().replace(/ /g, '-')}.mp3`,
        meta: {
          title,
          vibe: 'acoustic',
          role: 'bed',
          energy: s.energy,
          tags: [s.key],
          style: s.key,
          source: 'lyria',
          created_at: new Date().toISOString(),
        },
      });
    }
    console.log(`${s.key}: ${good.length} fit`);
  }
  console.log(`${jobs.length} track(s) to put in the library, pending`);
  if (!APPLY || jobs.length === 0) return;
  // The sidecar first: a file it has never heard of counts as approved.
  await writeBgmState({
    ...state,
    pending: [...new Set([...(state.pending ?? []), ...jobs.map((j) => j.path)])].sort(),
    meta: { ...state.meta, ...Object.fromEntries(jobs.map((j) => [j.path, j.meta])) },
    seconds: {
      ...state.seconds,
      ...Object.fromEntries(jobs.map((j) => [j.path, all[j.id]?.seconds ?? 0])),
    },
  });
  for (const j of jobs) {
    const out = join(DIR, `${j.id}.level.mp3`);
    execFileSync('ffmpeg', [
      ...['-v', 'error', '-y', '-i', fileOf(j.id), '-af', LEVEL, '-ar', '48000'],
      ...['-b:a', '192k', out],
    ]);
    const { error } = await sb.storage
      .from(BGM_BUCKET)
      .upload(j.path, readFileSync(out), { contentType: 'audio/mpeg', upsert: true });
    if (error) console.warn(`  ${j.path}: ${error.message}`);
  }
  console.log('uploaded; they wait for a review');
}

async function approve(refusedFile: string | undefined, list: BgmStyle[]) {
  const refused = new Set(
    !refusedFile || refusedFile === '-'
      ? []
      : readFileSync(refusedFile, 'utf8').split('\n').filter(Boolean),
  );
  const state = await readBgmState();
  const keys = new Set(list.map((s) => s.key));
  const seen = (state.pending ?? []).filter((p) => keys.has(state.meta?.[p]?.style ?? ''));
  const out = seen.filter((p) => refused.has(p));
  console.log(`${seen.length} reviewed: ${seen.length - out.length} in, ${out.length} refused`);
  if (!APPLY) return;
  await writeBgmState({
    ...state,
    pending: (state.pending ?? []).filter((p) => !seen.includes(p)),
    rejected: [...new Set([...state.rejected, ...out])].sort(),
  });
}

async function main() {
  mkdirSync(DIR, { recursive: true });
  const [step, what, more] = args;
  if (step === 'make') await make(styles(what));
  else if (step === 'hear') await hear(styles(what));
  else if (step === 'upload') await upload(styles(what));
  else if (step === 'approve') await approve(what, styles(more));
  else throw new Error('make | hear | upload | approve');
  if (!APPLY) console.log('dry run — add --apply');
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
