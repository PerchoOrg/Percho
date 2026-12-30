/**
 * A film's shots are its own (phase1311): which file a shot plays, and what a
 * film cut again today would play instead of its own.
 *
 * `photo_clips` is one row per photo and engine, shared by every film that
 * shows the photo. Its file used to be one too — written over by whichever
 * film rendered last — so a film cut again took the lengths and moves of the
 * films that had planned since (memory: 2026-11-24, Cumming's city film lost
 * 5.5 s; counted 2026-12-25: 3,601 of 14,308 shots on show, 537 of 610 films).
 * Since this phase the render worker keeps every file under the key it was
 * rendered from and lists it in `photo_clip_files`; an assembly plays the kept
 * file of each shot's own engine, move and length, and `generate` turns a row
 * back to a kept file instead of rendering it again.
 *
 * This is the web's half of `scripts/render-worker/clip_files.py`, the same
 * rule in the same words: `tests/fixtures/clip_lookup_cases.json` there holds
 * both to the same answers. PURE but for the two readers at the foot.
 */
import { createHash } from 'node:crypto';
import { readByIds } from '@/lib/supabase/paginate';
import type { SupabaseClient } from '@supabase/supabase-js';

/** The engines the render worker renders, whose files are kept by key. */
export const LOCAL_ENGINES: readonly string[] = ['kenburns', 'depthflow', 'footage'];

/** A ready row of `photo_clips`, as far as the lookup reads it. */
export interface ClipRow {
  id?: string;
  photo_id: string;
  engine: string;
  storage_path: string | null;
  render_key: string | null;
  updated_at?: string | null;
}

/** A row of `photo_clip_files`. */
export interface KeptFile {
  photo_id: string;
  engine: string;
  render_key: string;
  storage_path: string;
  made_at: string;
}

/** What a cut stores of a shot. */
export interface CutShot {
  photo_id?: string | null;
  engine?: string | null;
  move?: string | null;
  duration_s?: number | null;
  skipped?: unknown;
}

/** `engine|move|seconds`: what makes two clips of one photo two different shots. */
export function variantOfKey(renderKey: string | null | undefined): string | null {
  const parts = new Map(
    (renderKey ?? '')
      .split('|')
      .filter((p) => p.includes('='))
      .map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]),
  );
  const engine = parts.get('e');
  const seconds = parts.get('d');
  return engine && seconds ? `${engine}|${parts.get('m') || '-'}|${seconds}` : null;
}

/** The variant a cut's shot asks for; null when it names no length. */
export function variantOfShot(shot: CutShot): string | null {
  if (typeof shot.duration_s !== 'number') return null;
  return `${shot.engine || 'kenburns'}|${shot.move || '-'}|${shot.duration_s.toFixed(2)}`;
}

/** Where a local clip's file lives in `clip-renders`: by the key it was rendered from. */
export function keptPath(photoId: string, engine: string, renderKey: string | null): string {
  if (!renderKey) return `clips/${photoId}-${engine}.mp4`;
  const hash = createHash('sha1').update(renderKey).digest('hex').slice(0, 12);
  return `clips/${photoId}-${engine}-${hash}.mp4`;
}

export type FoundHow = 'seedance' | 'kept' | 'row' | 'drift' | 'none';

/**
 * The clip a shot plays, and how it was found — `clip_for_shot` in the render
 * worker, which is the one that plays it. `ready` are the photo's ready rows,
 * `kept` its kept files.
 */
export function clipForShot(
  shot: CutShot,
  ready: readonly ClipRow[],
  kept: readonly KeptFile[],
  city: boolean,
): { path: string | null; how: FoundHow } {
  const engine = shot.engine || 'kenburns';
  // A paid clip first, whatever the shot names — but in a city film only
  // where the script named one (phase588).
  const seedance =
    !city || engine === 'seedance' ? ready.find((r) => r.engine === 'seedance') : undefined;
  if (seedance) return { path: seedance.storage_path || null, how: 'seedance' };

  const own = ready.find((r) => r.engine === engine);
  const wanted = variantOfShot(shot);
  if (wanted && LOCAL_ENGINES.includes(engine)) {
    const mine = kept.filter(
      (k) => k.engine === engine && k.storage_path && variantOfKey(k.render_key) === wanted,
    );
    if (mine.length > 0) {
      // The one the row holds now when it is this variant; else the last one made.
      const pick =
        mine.find((k) => own && k.render_key === own.render_key) ??
        mine.reduce((a, b) => (b.made_at > a.made_at ? b : a));
      return { path: pick.storage_path, how: 'kept' };
    }
  }
  const row = own ?? ready[0];
  if (!row?.storage_path) return { path: null, how: 'none' };
  const held = variantOfKey(row.render_key);
  const drifted =
    Boolean(wanted && held && held !== wanted) &&
    row.engine === engine &&
    LOCAL_ENGINES.includes(engine);
  return { path: row.storage_path, how: drifted ? 'drift' : 'row' };
}

export interface DriftedShot {
  /** Its place in the cut, from 0. */
  at: number;
  photo_id: string;
  /** What the cut asks for and what the row holds now, as `engine|move|seconds`. */
  wants: string;
  holds: string;
}

/**
 * The shots of a cut that, cut again today, would play a clip rendered for
 * another film's length or move — and the paid clips made since that a
 * community film would now play in a local shot's place. Empty: the film
 * comes out as it is.
 */
export function driftOfCut(
  shots: readonly CutShot[],
  rows: ReadonlyMap<string, readonly ClipRow[]>,
  kept: ReadonlyMap<string, readonly KeptFile[]>,
  city: boolean,
): { drifted: DriftedShot[]; nowSeedance: number; missing: number } {
  const drifted: DriftedShot[] = [];
  let nowSeedance = 0;
  let missing = 0;
  shots.forEach((shot, at) => {
    if (!shot.photo_id || shot.skipped) return;
    const ready = rows.get(shot.photo_id) ?? [];
    const found = clipForShot(shot, ready, kept.get(shot.photo_id) ?? [], city);
    if (found.how === 'none') missing += 1;
    else if (found.how === 'seedance' && (shot.engine || 'kenburns') !== 'seedance')
      nowSeedance += 1;
    else if (found.how === 'drift') {
      const own = ready.find((r) => r.engine === (shot.engine || 'kenburns'));
      drifted.push({
        at,
        photo_id: shot.photo_id,
        wants: variantOfShot(shot) ?? '',
        holds: variantOfKey(own?.render_key) ?? '',
      });
    }
  });
  return { drifted, nowSeedance, missing };
}

/**
 * A shot's file as the render worker names it, and nothing else does: by photo,
 * engine and key — or, before files were kept (2026-12-25), by photo and engine
 * alone. Not `footage`: a shot out of an agent's own material is theirs.
 */
const WORKERS_OWN = /^clips\/[0-9a-f-]{36}-(kenburns|depthflow)(-[0-9a-f]{12})?\.mp4$/;

/** A shot as `asked` in `prunable` knows it: `<photo>|<engine>|<move>|<seconds>`. */
export const askedOf = (shot: CutShot): string | null => {
  const variant = variantOfShot(shot);
  return shot.photo_id && variant ? `${shot.photo_id}|${variant}` : null;
};

/**
 * The kept files that can go: no shot of a cut that counts asks for their
 * variant (`asked`), no clip row holds them now (`held`, by path), they are
 * older than a film takes to be passed and cut, and they are files the render
 * worker made.
 *
 * A file named before files were kept was left alone until phase1479, as it
 * was not known what else reads it. Looked for on 2026-12-30: nothing does. No
 * path column but `photo_clips` and this table's, no stored shot list or
 * board, and no page we serve names one.
 *
 * What it guards is CLAUDE.md §3.8: only what the pipeline made is ever
 * deleted, and this can show that is what each one is. PURE.
 */
export function prunable(
  kept: readonly KeptFile[],
  asked: ReadonlySet<string>,
  held: ReadonlySet<string>,
  now: number,
  spareHours = 48,
): KeptFile[] {
  return kept.filter((k) => {
    if (!WORKERS_OWN.test(k.storage_path)) return false;
    if (held.has(k.storage_path)) return false;
    if (now - Date.parse(k.made_at) < spareHours * 3_600_000) return false;
    const variant = variantOfKey(k.render_key);
    return Boolean(variant) && !asked.has(`${k.photo_id}|${variant}`);
  });
}

// ─── the two reads ──────────────────────────────────────────────────────────

// biome-ignore lint/suspicious/noExplicitAny: read by the web's typed client and the scripts' untyped one
type Db = SupabaseClient<any>;

/**
 * The kept files of these photos, by photo. None on a failure — the table not
 * there yet, the network: a film then plays its rows' files, as before any
 * was kept, and `generate` renders where it could have reused.
 */
export async function keptFilesOf(
  sb: Db,
  photoIds: readonly string[],
): Promise<Map<string, KeptFile[]>> {
  const out = new Map<string, KeptFile[]>();
  try {
    const rows = await readByIds<KeptFile>([...new Set(photoIds)], (batch, from, to) =>
      sb
        .from('photo_clip_files')
        .select('photo_id, engine, render_key, storage_path, made_at')
        .in('photo_id', batch)
        .order('photo_id')
        .order('engine')
        .order('render_key')
        .range(from, to),
    );
    for (const k of rows) out.set(k.photo_id, [...(out.get(k.photo_id) ?? []), k]);
  } catch (err) {
    console.warn(`[clip-files] kept files not read: ${err instanceof Error ? err.message : err}`);
    return new Map();
  }
  return out;
}

/** The ready clip rows of these photos, by photo. Throws: a check that reads half is no check. */
export async function readyClipsOf(
  sb: Db,
  photoIds: readonly string[],
): Promise<Map<string, ClipRow[]>> {
  const out = new Map<string, ClipRow[]>();
  const rows = await readByIds<ClipRow>([...new Set(photoIds)], (batch, from, to) =>
    sb
      .from('photo_clips')
      .select('id, photo_id, engine, storage_path, render_key, updated_at')
      .eq('status', 'ready')
      .in('photo_id', batch)
      .order('id')
      .range(from, to),
  );
  for (const r of rows) out.set(r.photo_id, [...(out.get(r.photo_id) ?? []), r]);
  return out;
}
