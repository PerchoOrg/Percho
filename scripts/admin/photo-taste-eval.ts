/**
 * The tagger's "usable" against the owner's own hand (phase1066).
 *
 * On 2026-12-19 he went through 202 photos the old rules had rejected, sampled
 * by reason, and kept 60 (percho.co/demos/photo-rules-review-v1). Those labels
 * are `data/photo-taste-labels.json`; this runs the tagger's prompt on the same
 * stored files and prints where the two part. Run it before and after any
 * change to the prompt's PICTURE rule.
 *
 * Usage (from apps/web; reads the reference worktree's .env.local):
 *   pnpm tsx ../../scripts/admin/photo-taste-eval.ts [--group food]
 *
 * Reads only: nothing is written to `poi_photos`. 202 Gemini vision calls.
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import {
  VISION_MODEL,
  callVision,
  userPromptForPoi,
} from '../../apps/web/lib/poi/vision-tagger.js';
import { extractJsonObject } from '../../apps/web/lib/utils/extract-json.js';

const file = join(homedir(), 'Workspace', 'Percho', '.env.local');
if (existsSync(file)) {
  for (const m of readFileSync(file, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set');

interface Label {
  id: string;
  group: string;
  keep: boolean;
}
interface Verdict extends Label {
  usable: boolean | null;
  score: number | null;
  reason: string | null;
  description: string | null;
}

async function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  const only = process.argv.includes('--group')
    ? process.argv[process.argv.indexOf('--group') + 1]
    : null;
  const labels = (
    JSON.parse(readFileSync(join(here, 'data', 'photo-taste-labels.json'), 'utf8')) as Label[]
  ).filter((l) => !only || l.group === only);

  const sb = createClient(url as string, key as string, { auth: { persistSession: false } });
  // A hundred ids a request: PostgREST's headers stop near 16 KB.
  const photos: unknown[] = [];
  for (let i = 0; i < labels.length; i += 100) {
    const { data, error } = await sb
      .from('poi_photos')
      .select('id, storage_path, poi:pois(display_name, primary_type)')
      .in(
        'id',
        labels.slice(i, i + 100).map((l) => l.id),
      );
    if (error) throw error;
    photos.push(...(data ?? []));
  }
  const byId = new Map(
    (
      photos as unknown as Array<{
        id: string;
        storage_path: string;
        poi: { display_name: string; primary_type: string | null } | null;
      }>
    ).map((p) => [p.id, p]),
  );

  const out: Verdict[] = [];
  const judge = async (l: Label): Promise<Verdict> => {
    const p = byId.get(l.id);
    const none = { ...l, usable: null, score: null, reason: null, description: null };
    if (!p) return none;
    const { data: blob } = await sb.storage.from('listing-photos').download(p.storage_path);
    if (!blob) return none;
    try {
      const raw = await callVision({
        imageBase64: Buffer.from(await blob.arrayBuffer()).toString('base64'),
        mediaType: 'image/jpeg',
        userPrompt: userPromptForPoi({
          name: p.poi?.display_name ?? 'unknown',
          primary_type: p.poi?.primary_type ?? null,
          intent_bucket: null,
        }),
      });
      const j = JSON.parse(extractJsonObject(raw) ?? '{}') as {
        usable?: boolean;
        score?: number;
        reason?: string | null;
        description?: string;
      };
      return {
        ...l,
        usable: j.usable !== false,
        score: typeof j.score === 'number' ? j.score : null,
        reason: j.reason ?? null,
        description: j.description ?? null,
      };
    } catch (err) {
      return { ...none, reason: err instanceof Error ? err.message : String(err) };
    }
  };
  for (let i = 0; i < labels.length; i += 8) {
    out.push(...(await Promise.all(labels.slice(i, i + 8).map(judge))));
  }

  const judged = out.filter((v) => v.usable !== null);
  const groups = [...new Set(judged.map((v) => v.group))];
  console.log(`${VISION_MODEL} — ${judged.length} judged, ${out.length - judged.length} failed\n`);
  console.log(
    'group              his keep   kept by both   missed (he keeps)   let in (he leaves)',
  );
  for (const g of [...groups, 'ALL']) {
    const rows = judged.filter((v) => g === 'ALL' || v.group === g);
    const his = rows.filter((v) => v.keep).length;
    const both = rows.filter((v) => v.keep && v.usable).length;
    const missed = rows.filter((v) => v.keep && !v.usable).length;
    const letIn = rows.filter((v) => !v.keep && v.usable).length;
    console.log(
      `${g.padEnd(18)} ${`${his}/${rows.length}`.padEnd(10)} ${String(both).padEnd(14)} ${String(missed).padEnd(19)} ${letIn}`,
    );
  }
  const agree = judged.filter((v) => v.keep === v.usable).length;
  console.log(
    `\nagreement ${agree}/${judged.length} (${Math.round((100 * agree) / judged.length)}%)`,
  );
  for (const [title, test] of [
    ['MISSED — he keeps, the tagger refuses', (v: Verdict) => v.keep && v.usable === false],
    ['LET IN — he leaves, the tagger keeps', (v: Verdict) => !v.keep && v.usable === true],
  ] as const) {
    console.log(`\n${title}`);
    for (const v of judged.filter(test)) {
      console.log(
        `  ${v.id.slice(0, 8)} [${v.group}] ${v.score ?? '-'} ${(v.description ?? '').slice(0, 90)}${v.reason ? ` || ${v.reason.slice(0, 90)}` : ''}`,
      );
    }
  }
  if (process.env.PHOTO_TASTE_OUT) writeFileSync(process.env.PHOTO_TASTE_OUT, JSON.stringify(out));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
