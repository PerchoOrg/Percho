/**
 * Give out the music again where it repeats (phase1276) — owner 2026-12-25:
 * 「改规则尽量避免重复」.
 *
 * The rule itself is in the plan (`chooseBgm`) and in the homes job
 * (`homeBgmPath`); this puts what was chosen before it right:
 *
 *   · films planned and not rendered — the boards on /review, and the passed
 *     ones whose render has not begun — choose again where their track is barred
 *     or another film of their city has it, one after another, each seeing the
 *     last one's choice. A film being rendered keeps its track, and so does a
 *     cut already on show.
 *   · homes for sale — a home whose track another home of its community has
 *     takes one that none of them has, where there is one.
 *
 * Nothing is rendered and nothing is paid for. What was there before is written
 * to ~/.config/percho/spread-music-<time>.json first.
 *
 * Usage, from apps/web (source .env.local first):
 *   pnpm exec tsx ../../scripts/admin/spread-music.ts [--films] [--homes] [--apply]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  type FilmMusic,
  placeKey,
  readFilmMusic,
  tracksInUse,
  tracksOf,
} from '../../apps/web/lib/bgm/in-use';
import type { BgmCandidate } from '../../apps/web/lib/bgm/select';
import { readBgmState } from '../../apps/web/lib/bgm/state-store';
import { BGM_BUCKET, BGM_VIBES, barredTracks } from '../../apps/web/lib/bgm/storage';
import { homeBgmPath } from '../../apps/web/lib/mls/community-homes';
import { chooseBgm } from '../../apps/web/lib/poi/tour-steps/plan';
import {
  type TourKind,
  cityTablesOf,
  runsTableOf,
  tourScopeOf,
} from '../../apps/web/lib/poi/tour-steps/scope';
import { type RunRow, asJson, getRun } from '../../apps/web/lib/poi/tour-steps/shared';
import { readAllPages } from '../../apps/web/lib/supabase/paginate';
import { createServiceClient } from '../../apps/web/lib/supabase/server';

const APPLY = process.argv.includes('--apply');
const sb = createServiceClient();
const before: { films: unknown[]; homes: unknown[] } = { films: [], homes: [] };

function backUp() {
  const dir = join(homedir(), '.config', 'percho');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `spread-music-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  writeFileSync(file, JSON.stringify(before, null, 1));
  console.log(`before: ${file}`);
}

/** The most-given tracks, for the log. */
function top(paths: Iterable<string>): string {
  const n = new Map<string, number>();
  for (const p of paths) n.set(p, (n.get(p) ?? 0) + 1);
  const most = [...n].sort((a, b) => b[1] - a[1]).slice(0, 3);
  return `${n.size} tracks, most: ${most.map(([p, k]) => `${p.split('/')[1]} ×${k}`).join(', ')}`;
}

/** Of these films, how many share a track with another film of their city. */
function sharing(music: readonly FilmMusic[], entities: ReadonlySet<string>): number {
  const newest = new Map<string, FilmMusic>();
  for (const m of music) {
    const cur = newest.get(m.entity);
    if (entities.has(m.entity) && (!cur || m.at > cur.at)) newest.set(m.entity, m);
  }
  return [...newest.values()].filter((m) => {
    const { near } = tracksInUse(music, m);
    return m.paths.some((p) => (near[p] ?? 0) > 0);
  }).length;
}

async function films() {
  const boards = await readAllPages<{
    id: string;
    kind: string;
    run_id: string;
    community_id: string | null;
    city_id: string | null;
    metro_area_id: string | null;
  }>((from, to) =>
    sb
      .from('film_boards')
      .select('id, kind, run_id, community_id, city_id, metro_area_id')
      .in('state', ['review', 'rendering'])
      .order('id')
      .range(from, to),
  );
  // Their old choices are the ones being made again, so they count for nothing.
  // `tagging` is a run at its plan; from there on its clips and its cut are made.
  const runs = new Map<string, RunRow>();
  for (const b of boards) {
    const run = await getRun(sb, b.run_id, tourScopeOf(b.kind as TourKind));
    if (run?.status === 'tagging') runs.set(b.id, run);
  }
  const planned = boards.filter((b) => runs.has(b.id));
  const placeOf = (b: (typeof boards)[number]) => b.community_id ?? b.city_id ?? b.metro_area_id;
  const waiting = new Set(planned.map((b) => `${b.kind} ${placeOf(b)}`));
  const all = await readFilmMusic(sb);
  const barred = barredTracks(await readBgmState());
  // A plan whose track is allowed and heard in no other film of its city keeps
  // it: choosing them all again sends every one to whatever is newest.
  const fine = new Set(
    all
      .filter((m) => !m.shipped && waiting.has(m.entity))
      .filter((m) => {
        const { near } = tracksInUse(all, m);
        return m.paths.every((p) => !barred.has(p) && !near[p]);
      })
      .map((m) => m.entity),
  );
  const music = all.filter((m) => m.shipped || !waiting.has(m.entity) || fine.has(m.entity));
  const was: string[] = [];
  const now: string[] = [];
  const writes: Array<{ board: string; run: string; kind: string; bgm: unknown }> = [];
  for (const b of planned) {
    const run = runs.get(b.id);
    const photos = run?.step_results.photos as { shots?: unknown[]; bgm?: unknown } | undefined;
    if (!run || !photos?.shots?.length) continue;
    if (fine.has(`${b.kind} ${placeOf(b)}`)) {
      was.push(...tracksOf(photos.bgm));
      now.push(...tracksOf(photos.bgm));
      continue;
    }
    const bgm = await chooseBgm(sb, run, photos.shots, music);
    if (!bgm) continue;
    const entity = `${b.kind} ${placeOf(b)}`;
    const place =
      b.kind === 'community'
        ? await sb.from('communities').select('city, state').eq('id', run.entity_id).single()
        : await sb
            .from(cityTablesOf(run.scope).place)
            .select('city:name, state')
            .eq('id', run.entity_id)
            .single();
    music.push({
      entity,
      film: entity,
      place: placeKey(place.data?.city, place.data?.state),
      at: new Date().toISOString(),
      paths: tracksOf(bgm),
      shipped: false,
    });
    was.push(...tracksOf(photos.bgm));
    now.push(...tracksOf(bgm));
    if (tracksOf(photos.bgm).join() === tracksOf(bgm).join()) continue;
    before.films.push({ board: b.id, run: run.id, kind: b.kind, bgm: photos.bgm ?? null });
    writes.push({ board: b.id, run: run.id, kind: b.kind, bgm });
  }
  console.log(`films not rendered yet: ${planned.length}, ${writes.length} change track`);
  console.log(`  before  ${top(was)}; ${sharing(all, waiting)} share with a film of their city`);
  console.log(`  after   ${top(now)}; ${sharing(music, waiting)} share with a film of their city`);
  return async () => {
    let done = 0;
    for (const w of writes) {
      // Boards are passed and rendered while this runs: a film whose render has
      // begun keeps the track it began with.
      const { data: board } = await sb
        .from('film_boards')
        .select('state')
        .eq('id', w.board)
        .single();
      const scope = tourScopeOf(w.kind as TourKind);
      const { data: row } = await sb
        .from(runsTableOf(scope))
        .select('status, step_results, updated_at')
        .eq('id', w.run)
        .single();
      if (row?.status !== 'tagging' || !['review', 'rendering'].includes(board?.state ?? '')) {
        continue;
      }
      const steps = row.step_results as Record<string, Record<string, unknown>>;
      const { data, error } = await sb
        .from(runsTableOf(scope))
        .update({ step_results: asJson({ ...steps, photos: { ...steps.photos, bgm: w.bgm } }) })
        .eq('id', w.run)
        .eq('updated_at', row.updated_at)
        .select('id');
      if (error) console.error(`  ${w.run}: WRITE FAILED — ${error.message}`);
      else done += data?.length ?? 0;
    }
    console.log(`films written: ${done} of ${writes.length}`);
  };
}

async function homes() {
  const state = await readBgmState();
  const blocked = barredTracks(state);
  const candidates: BgmCandidate[] = [];
  for (const vibe of BGM_VIBES) {
    const { data } = await sb.storage.from(BGM_BUCKET).list(vibe, { limit: 1000 });
    for (const obj of data ?? []) {
      const path = `${vibe}/${obj.name}`;
      if (!/\.mp3$/i.test(obj.name) || blocked.has(path)) continue;
      candidates.push({ path, meta: state.meta?.[path] });
    }
  }
  const rows = await readAllPages<{
    id: string;
    source_id: string | null;
    community_id: string | null;
    city: string | null;
    price: number | null;
    year_built: number | null;
    bgm_path: string | null;
  }>((from, to) =>
    sb
      .from('listings')
      .select('id, source_id, community_id, city, price, year_built, bgm_path')
      .eq('status', 'active')
      .not('bgm_path', 'is', null)
      .order('id')
      .range(from, to),
  );
  const allPrices = rows.flatMap((r) => (r.price === null ? [] : [r.price]));
  const usage: Record<string, number> = {};
  const near = new Map<string, Record<string, number>>();
  const add = (community: string | null, path: string, n: number) => {
    usage[path] = (usage[path] ?? 0) + n;
    const own = near.get(community ?? '') ?? {};
    own[path] = (own[path] ?? 0) + n;
    near.set(community ?? '', own);
  };
  const repeating = () =>
    [...near].filter(([id, own]) => id && Object.values(own).some((n) => n > 1)).length;
  for (const r of rows) if (r.bgm_path) add(r.community_id, r.bgm_path, 1);
  const repeatsBefore = repeating();
  const writes: Array<{ id: string; from: string; to: string }> = [];
  for (const r of rows) {
    if (!r.bgm_path || !r.community_id) continue;
    add(r.community_id, r.bgm_path, -1);
    const path =
      homeBgmPath({
        candidates,
        home: { id: r.source_id ?? r.id, price: r.price, yearBuilt: r.year_built },
        cityPrices: rows.flatMap((o) => (o.city === r.city && o.price !== null ? [o.price] : [])),
        allPrices,
        usage,
        near: near.get(r.community_id) ?? {},
        incumbent: r.bgm_path,
      }) ?? r.bgm_path;
    add(r.community_id, path, 1);
    if (path === r.bgm_path) continue;
    before.homes.push({ id: r.id, bgm_path: r.bgm_path });
    writes.push({ id: r.id, from: r.bgm_path, to: path });
  }
  console.log(`homes for sale: ${rows.length}, ${writes.length} change track`);
  console.log(`  communities with a repeat: ${repeatsBefore} → ${repeating()}`);
  return async () => {
    let done = 0;
    for (const w of writes) {
      const { data, error } = await sb
        .from('listings')
        .update({ bgm_path: w.to })
        .eq('id', w.id)
        .eq('bgm_path', w.from)
        .select('id');
      if (error) console.error(`  ${w.id}: WRITE FAILED — ${error.message}`);
      else done += data?.length ?? 0;
    }
    console.log(`homes written: ${done} of ${writes.length}`);
  };
}

async function main() {
  const both = !process.argv.includes('--films') && !process.argv.includes('--homes');
  const write: Array<() => Promise<void>> = [];
  if (both || process.argv.includes('--films')) write.push(await films());
  if (both || process.argv.includes('--homes')) write.push(await homes());
  if (!APPLY) return console.log('dry run — add --apply to write');
  backUp();
  for (const w of write) await w();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
