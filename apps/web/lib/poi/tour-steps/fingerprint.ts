/**
 * `fingerprint` step — a picture fingerprint for every photo the tour can see
 * (phase859). City films; runs on the Mac, after the fetch steps.
 *
 * Owner 2026-12-09, after the comparison at /demos/dedupe-hash-v1: 「指纹是可以
 * 真正去掉相同的照片 文字是帮助决定同一个场景要不要取多个照片 去哪一个更好看 信息量
 * 更大」. The fingerprint (`poi_photos.dhash`) is what removes a copy; the
 * descriptions only group photos of one scene (`lib/cities/photo-pool.ts`).
 *
 * The hashing is Pillow's, in the render worker's Python on the Mac
 * (`scripts/admin/dhash.py`); a photo is hashed once and kept.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { askJson } from '@/lib/cities/ask';
import { readCityPhotoPool } from '@/lib/cities/photo-pool';
import { stamp } from '@/lib/content/stamps';
import { POI_PHOTO_BUCKET } from '../entity-scope';
import { tourPoiIds } from '../tour-poi-set';
import { cityTablesOf, filmedAsCity } from './scope';
import { type RunRow, type TourDb, saveStep } from './shared';

/** Where the repository's root is, from this file. */
const ROOT = resolve(__dirname, '../../../../..');

/**
 * The render worker's Python, which has Pillow: `PERCHO_PYTHON`, else the
 * checkout's own, else the main checkout's when this one is an agent's
 * worktree (`.claude/worktrees/<name>`, which has no virtualenv of its own).
 */
export function renderPython(): string | null {
  const candidates = [
    process.env.PERCHO_PYTHON,
    resolve(ROOT, '.venv-render/bin/python'),
    resolve(ROOT, '../../../.venv-render/bin/python'),
  ];
  return candidates.find((p): p is string => !!p && existsSync(p)) ?? null;
}

export async function runFingerprint(sb: TourDb, run: RunRow) {
  const resolved = (
    run.step_results.resolve as { resolved?: Array<{ place_id: string }> } | undefined
  )?.resolved;
  const poiIds = new Set(await tourPoiIds(sb, run.entity_id, resolved, run.scope));
  // A city's photo pool reads every place linked to it (`readCityPhotoPool`),
  // so every one is fingerprinted, or a copy filed under an older place hides.
  if (filmedAsCity(run.scope)) {
    const of = cityTablesOf(run.scope);
    const { data: links } = await sb
      .from(of.pois)
      .select('poi_id')
      .eq(of.id, run.entity_id)
      .neq('status', 'rejected');
    for (const l of links ?? []) poiIds.add(l.poi_id);
  }
  const ids = [...poiIds];
  const todo: Array<{ id: string; url: string }> = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await sb
      .from('poi_photos')
      .select('id, storage_path')
      .in('poi_id', ids.slice(i, i + 100))
      .is('dhash', null);
    for (const r of data ?? []) {
      if (!r.storage_path) continue;
      const { data: url } = sb.storage.from(POI_PHOTO_BUCKET).getPublicUrl(r.storage_path);
      todo.push({ id: r.id, url: url.publicUrl });
    }
  }
  let hashed = 0;
  let failed = 0;
  if (todo.length > 0) {
    const py = renderPython();
    if (!py) {
      const result = {
        error: 'no_python',
        message: 'no Python with Pillow here — the step runs on the Mac (set PERCHO_PYTHON)',
      };
      await saveStep(sb, run, 'fingerprint', result);
      return result;
    }
    const out = spawnSync(py, [resolve(ROOT, 'scripts/admin/dhash.py')], {
      input: todo.map((t) => JSON.stringify(t)).join('\n'),
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      timeout: 20 * 60_000,
    });
    if (out.status !== 0) {
      const result = {
        error: 'dhash_failed',
        message: (out.stderr || out.error?.message || '').slice(0, 300),
      };
      await saveStep(sb, run, 'fingerprint', result);
      return result;
    }
    for (const line of out.stdout.split('\n')) {
      if (!line.trim()) continue;
      const row = JSON.parse(line) as { id: string; dhash?: string; error?: string };
      if (!row.dhash) {
        failed += 1;
        continue;
      }
      const { error } = await sb.from('poi_photos').update({ dhash: row.dhash }).eq('id', row.id);
      if (error) failed += 1;
      else hashed += 1;
    }
  }
  // Scenes are grouped every time: the photos usable change with every fetch.
  const scenes = filmedAsCity(run.scope) ? await groupScenes(sb, run) : {};
  const result = { hashed, failed, scenes, grouped: Object.keys(scenes).length };
  await saveStep(sb, run, 'fingerprint', result);
  return { ok: true, hashed, failed, grouped: result.grouped };
}

/** What the scenes are asked with: each set's photos as the tagger described them. */
export function scenesPrompt(
  city: { name: string } | null,
  asking: ReadonlyArray<
    ReadonlyArray<{
      id: string;
      place: string;
      width: number | null;
      height: number | null;
      description: string;
    }>
  >,
  short: (id: string) => string,
): string {
  return `Photos of places in ${city?.name ?? 'a city'}, as a tagger described them, in numbered SETS. Within each set, group the photos that show the SAME SCENE — the same subject from a similar viewpoint (the lake from the air, the entrance sign, the pool and clubhouse, the front of the building) — so a film would never use two of them side by side. A photo unlike the others is a group of its own; photos of two sets are never one group. In each group put the best first: the clearer, wider, more informative picture of the place.

${asking
  .map(
    (own, i) =>
      `SET ${i + 1} — ${[...new Set(own.map((p) => p.place))].join(', ')}\n${own
        .map((p) => `${short(p.id)} | ${p.width ?? '?'}x${p.height ?? '?'} | ${p.description}`)
        .join('\n')}`,
  )
  .join('\n\n')}

Return ONLY JSON: {"groups":[["id","id"],["id"]]} — every id once.`;
}

/**
 * Each place's usable photos grouped by the scene they show, best first — one
 * call for every place that has three or more (phase1300; a call a place
 * before), reading the tagger's descriptions (no image is sent). Owner 2026-12-09: 「文字是帮助决定同一个场景要
 * 不要取多个照片 去哪一个更好看 信息量更大」. Word overlap had left Martin's
 * Landing's four lake aerials as four scenes.
 */
async function groupScenes(sb: TourDb, run: RunRow) {
  const cityId = run.entity_id;
  const { data: city } = await sb
    .from(cityTablesOf(run.scope).place)
    .select('name')
    .eq('id', cityId)
    .maybeSingle();
  const pool = await readCityPhotoPool(sb, cityId, city?.name ?? '', undefined, run.scope);
  const byPlace = new Map<string, typeof pool>();
  for (const p of pool) if (p.usable) byPlace.set(p.poiId, [...(byPlace.get(p.poiId) ?? []), p]);
  // A beat's places are one set (phase859): the covered bridge was filed
  // under the machine shop, the bridge itself and the park, and grouped
  // place by place it was three scenes in one beat.
  const sets: Array<typeof pool> = [];
  const grouped = new Set<string>();
  const beatPlaces = (
    run.step_results.shots as { beat_places?: Record<string, string[]> } | undefined
  )?.beat_places;
  for (const poiIds of Object.values(beatPlaces ?? {})) {
    const set = poiIds.flatMap((id) => (grouped.has(id) ? [] : (byPlace.get(id) ?? [])));
    for (const id of poiIds) grouped.add(id);
    if (set.length > 0) sets.push(set);
  }
  for (const [poiId, own] of byPlace) if (!grouped.has(poiId)) sets.push(own);
  const scenes: Record<string, { scene: string; rank: number }> = {};
  const asking = sets.filter((own) => own.length >= 3);
  if (asking.length === 0) return scenes;
  const short = (id: string) => id.slice(0, 8);
  const asked = await askJson(scenesPrompt(city, asking, short), {
    label: 'scenes',
    place: city?.name ?? 'city',
    reasoning: 'low',
  });
  if (!asked.ok) return scenes;
  // Asked and answered now, by this wording (`content_stamps`, phase1310).
  await stamp(sb, { level: run.scope.kind, placeId: cityId, runId: run.id }, ['scenes']);
  const byShort = new Map(asking.flat().map((p) => [short(p.id), p.id]));
  for (const group of ((asked.value as { groups?: unknown }).groups ?? []) as unknown[]) {
    if (!Array.isArray(group)) continue;
    const ids = group.flatMap((g) => byShort.get(String(g)) ?? []);
    ids.forEach((id, i) => {
      if (!scenes[id]) scenes[id] = { scene: ids[0] as string, rank: i + 1 };
    });
  }
  return scenes;
}
