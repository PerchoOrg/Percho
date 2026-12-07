/**
 * One re-cut for a community's film, applying every photo ruling at once
 * (phase611).
 *
 * Owner 2026-12-03, on the photo review in the app: 「recut button不是每张图片
 * 应该是全局的 在explore页面里显示」. He goes through a film's photos — approves a
 * framing, redraws one, deletes a duplicate or a blurred shot — and nothing
 * changes on screen until he asks once, for the whole film.
 *
 * What a re-cut does, and all it does:
 *
 *   · Shots whose photo has been rejected leave the cut. Nothing takes their
 *     place and nothing else moves: it is the shipped cut minus those shots,
 *     not a re-plan.
 *   · A narration line spoken over a removed shot is rewritten so it no longer
 *     names the place nobody sees (one small model call a line; the line is
 *     kept as it was if that fails). A line all of whose shots are gone is
 *     dropped.
 *   · Photos whose subject box is newer than their clip are rendered again
 *     (local engines only — a Seedance clip is never re-made).
 *   · When no shot was removed, the film keeps its sound track as it is
 *     (`audio_from`, phase613): the picture changes and nothing else.
 *
 * The new cut is written at once. If clips have to render first, the assembly
 * row waits as `held` and the render worker turns it `pending` when the last
 * of them is ready (`recut_films_after` in worker.py) — an assembly skips a
 * shot whose clip is not ready, so it must not start early.
 *
 * Only what he has ruled on (phase612: 「要approve 不然就不改」): a box he drew or
 * approved is applied; a model's box he has not looked at is left a proposal.
 *
 * A community's films or a city's film (phase612: 「city也一样」). A community's
 * are its own film and every Spotlight playing on its page (phase621): the
 * owner reviewed Nottingham Gate, which has two Spotlights and no film of
 * Percho's, and the bar had no button — it looked only for a film with
 * `agent_film_id` null. Each film a ruling touches gets its own cut.
 */

import { appliedBox, boxAwaitsRecut, requeueClipsForBox } from '@/lib/poi/subject-box';
import type { Json } from '@/lib/supabase/database.types';
import type { createServiceClient } from '@/lib/supabase/server';

type Db = ReturnType<typeof createServiceClient>;

const MODEL = process.env.GEMINI_MODEL ?? 'gemini-3.1-flash-lite';

interface Clip {
  photo_id?: string;
  poi_id?: string;
  poi_name?: string;
  label?: string;
  sort_order?: number;
  [k: string]: unknown;
}

interface Segment {
  text?: string;
  startClip?: number;
  endClip?: number;
  words?: number;
  [k: string]: unknown;
}

/**
 * The cut without some of its shots. PURE.
 *
 * `to[i]` is where clip `i` of the old cut sits in the new one, or -1.
 */
export function cutWithout(
  clips: readonly Clip[],
  removed: ReadonlySet<string>,
): { clips: Clip[]; to: number[] } {
  const out: Clip[] = [];
  const to = clips.map((c) => {
    if (c.photo_id && removed.has(c.photo_id)) return -1;
    out.push({ ...c, sort_order: out.length });
    return out.length - 1;
  });
  return { clips: out, to };
}

/**
 * The narration lines that have to change, and how. PURE.
 *
 * For each segment of the old narration: `drop` when every shot it was spoken
 * over is gone; `rewrite` with the place names it should stop mentioning when
 * a removed shot was the only one of its place under that line; otherwise it
 * stands. Indexes are into `segments`.
 */
export function narrationEdits(
  segments: readonly Segment[],
  clips: readonly Clip[],
  to: readonly number[],
): Array<{ at: number; drop: true } | { at: number; drop: false; without: string[] }> {
  const edits: ReturnType<typeof narrationEdits> = [];
  segments.forEach((s, at) => {
    if (typeof s.startClip !== 'number') return;
    const end = typeof s.endClip === 'number' ? s.endClip : s.startClip;
    const span = clips.map((c, i) => ({ c, i })).slice(s.startClip, end + 1);
    const gone = span.filter(({ i }) => to[i] === -1);
    if (gone.length === 0) return;
    const kept = span.filter(({ i }) => to[i] !== -1);
    if (kept.length === 0) {
      edits.push({ at, drop: true });
      return;
    }
    const still = new Set(kept.map(({ c }) => c.poi_id ?? c.poi_name));
    const without = [
      ...new Set(
        gone
          .filter(({ c }) => !still.has(c.poi_id ?? c.poi_name))
          .map(({ c }) => c.poi_name ?? c.label ?? '')
          .filter(Boolean),
      ),
    ];
    if (without.length > 0) edits.push({ at, drop: false, without });
  });
  return edits;
}

/**
 * The narration for the new cut. PURE.
 *
 * `rewritten` holds the new words of the lines `narrationEdits` asked to
 * rewrite (absent: the line keeps its words). Every surviving line is moved
 * onto the new clip indexes; a line whose first shot is gone starts on its
 * next surviving one.
 */
export function narrationFor(
  segments: readonly Segment[],
  to: readonly number[],
  edits: ReturnType<typeof narrationEdits>,
  rewritten: ReadonlyMap<number, string>,
): Segment[] {
  const dropped = new Set(edits.filter((e) => e.drop).map((e) => e.at));
  const out: Segment[] = [];
  segments.forEach((s, at) => {
    if (dropped.has(at)) return;
    if (typeof s.startClip !== 'number') {
      out.push({ ...s });
      return;
    }
    const end = typeof s.endClip === 'number' ? s.endClip : s.startClip;
    const kept = to.slice(s.startClip, end + 1).filter((i) => i !== -1);
    if (kept.length === 0) return;
    const text = rewritten.get(at) ?? s.text;
    out.push({
      ...s,
      text,
      words: typeof text === 'string' ? text.trim().split(/\s+/).length : s.words,
      startClip: kept[0],
      endClip: kept[kept.length - 1],
    });
  });
  return out;
}

/** One line, said again without the places that are no longer shown. Null on any failure. */
export async function lineWithout(text: string, places: string[]): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const prompt = `This is one line of narration from a short neighbourhood video:

"${text}"

The video no longer shows: ${places.map((p) => `"${p}"`).join(', ')}.

Rewrite the line so it does not mention ${places.length > 1 ? 'those places' : 'that place'}, changing as little as possible: keep every other place, the tone and the tense, and do not add anything new. It must not be longer than the original.

Answer with the rewritten line only, no quotes.`;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 200, temperature: 0 },
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const line = data.candidates?.[0]?.content?.parts
      ?.find((p) => p.text)
      ?.text?.trim()
      .replace(/^["“]|["”]$/g, '');
    if (!line || line.length > text.length + 20) return null;
    // A rewrite that still names a removed place has not done its job.
    if (places.some((p) => line.toLowerCase().includes(p.toLowerCase()))) return null;
    return line;
  } catch {
    return null;
  }
}

/** Whose films: a community's, or a city's (phase612). */
export type FilmScope = { kind: 'community' | 'city'; id: string };

interface FilmRow {
  id: string;
  run_id: string;
  cf_stream_uid: string | null;
  ordered_clips: Json;
  narration: Json | null;
  photos_dropped: Json;
  bgm: Json | null;
  narration_voice?: string | null;
  agent_film_id?: string | null;
  created_at: string;
}

const COMMUNITY_FILM =
  'id, run_id, cf_stream_uid, ordered_clips, narration, photos_dropped, bgm, narration_voice, agent_film_id, created_at';

/**
 * The films a re-cut reaches: a city's film; or a community's own film and
 * every Spotlight playing on its page (phase621). A Spotlight with a talking
 * portrait is left out — each assembly buys the portrait again, which is the
 * agent's to ask for (the render worker holds the same line).
 */
async function filmsOnShow(sb: Db, scope: FilmScope): Promise<FilmRow[]> {
  if (scope.kind === 'city') {
    const { data } = await sb
      .from('city_tour_assemblies')
      .select(
        'id, run_id, cf_stream_uid, ordered_clips, narration, photos_dropped, bgm, created_at',
      )
      .eq('city_id', scope.id)
      .eq('status', 'ready')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    return data ? [data] : [];
  }
  const [{ data: own }, { data: spotlights }] = await Promise.all([
    sb
      .from('tour_assemblies')
      .select(COMMUNITY_FILM)
      .eq('community_id', scope.id)
      .eq('status', 'ready')
      .is('agent_film_id', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    sb
      .from('agent_films')
      .select('assembly_id')
      .eq('community_id', scope.id)
      .eq('status', 'live')
      .eq('active', true),
  ]);
  const playing = (spotlights ?? []).flatMap((s) => (s.assembly_id ? [s.assembly_id] : []));
  const { data: cuts } =
    playing.length > 0
      ? await sb
          .from('tour_assemblies')
          .select(COMMUNITY_FILM)
          .in('id', playing)
          .eq('status', 'ready')
          .eq('portrait', false)
      : { data: [] };
  return [...(own ? [own] : []), ...(cuts ?? [])];
}

/**
 * Where a re-cut stands (phase623; owner: 「recut 之后要显示enum状态」).
 *
 *   rendering   the cut is written and waits for its re-framed clips (`held`)
 *   queued      clips ready, waiting for a worker to take it (`pending`)
 *   assembling  a worker is putting the film together (`processing`)
 *   failed      the last cut of a film on show failed and nothing replaced it
 *   idle        none of these
 */
export type RecutStage = 'idle' | 'rendering' | 'queued' | 'assembling' | 'failed';

/**
 * The one stage shown for a place's waiting cuts. PURE.
 *
 * Held cuts are released together, so any `held` means rendering. After that
 * the furthest cut speaks, so two films assembled one after the other do not
 * read as going backwards.
 */
export function stageOf(waiting: readonly string[], failed: boolean): RecutStage {
  if (waiting.includes('held')) return 'rendering';
  if (waiting.includes('processing')) return 'assembling';
  if (waiting.includes('pending')) return 'queued';
  return failed ? 'failed' : 'idle';
}

/** The stage of this place's re-cut, and the failed cuts a retry would send again. */
async function recutStage(
  sb: Db,
  scope: FilmScope,
  films: readonly FilmRow[],
): Promise<{ stage: RecutStage; failed: string[] }> {
  const statuses = ['held', 'pending', 'processing', 'failed'];
  const { data } =
    scope.kind === 'city'
      ? await sb
          .from('city_tour_assemblies')
          .select('id, status, created_at')
          .eq('city_id', scope.id)
          .in('status', statuses)
          .order('created_at', { ascending: false })
          .limit(50)
      : await sb
          .from('tour_assemblies')
          .select('id, status, created_at, agent_film_id')
          .eq('community_id', scope.id)
          .in('status', statuses)
          .order('created_at', { ascending: false })
          .limit(50);
  const rows: Array<{
    id: string;
    status: string;
    created_at: string;
    agent_film_id?: string | null;
  }> = data ?? [];
  // A failure counts only while it is newer than the cut its film is showing.
  const failed = rows
    .filter(
      (r) =>
        r.status === 'failed' &&
        films.some(
          (f) =>
            (f.agent_film_id ?? null) === (r.agent_film_id ?? null) && r.created_at > f.created_at,
        ),
    )
    .map((r) => r.id);
  return {
    stage: stageOf(
      rows.filter((r) => r.status !== 'failed').map((r) => r.status),
      failed.length > 0,
    ),
    failed,
  };
}

const IN_PROGRESS: readonly RecutStage[] = ['rendering', 'queued', 'assembling'];

export interface FilmChanges {
  /** Photos that have been deleted and are still in a film. */
  deleted: number;
  /** Photos whose approved box is newer than their clip. */
  reframed: number;
  /** Photos with a model's box nobody has ruled on — a re-cut leaves them as they are. */
  proposals: number;
  /** A re-cut is already on its way (held, pending or processing). */
  busy: boolean;
  /** Where that re-cut stands (phase623). */
  stage: RecutStage;
}

async function photosOf(sb: Db, ids: string[]) {
  const rows: Array<{
    id: string;
    status: string;
    subject_box: Json | null;
    subject_box_by: string | null;
  }> = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await sb
      .from('poi_photos')
      .select('id, status, subject_box, subject_box_by')
      .in('id', ids.slice(i, i + 100));
    rows.push(...(data ?? []));
  }
  return rows;
}

const clipsOf = (film: FilmRow) =>
  (Array.isArray(film.ordered_clips) ? film.ordered_clips : []) as Clip[];

/** The rulings made on these films' photos that no cut shows yet. */
async function rulingsOn(sb: Db, films: readonly FilmRow[]) {
  const ids = [
    ...new Set(
      films.flatMap((f) => clipsOf(f).map((c) => c.photo_id)).filter((id): id is string => !!id),
    ),
  ];
  const photos = await photosOf(sb, ids);
  const rejected = new Set(photos.filter((p) => p.status === 'rejected').map((p) => p.id));
  const reframed = new Set<string>();
  let proposals = 0;
  for (const p of photos) {
    if (rejected.has(p.id)) continue;
    // Every box is applied (phase644); one nobody has ruled on is still
    // counted, so the bar can say how many are left to review.
    if (!appliedBox(p)) continue;
    if (await boxAwaitsRecut(sb, p.id)) reframed.add(p.id);
    if (!p.subject_box_by) proposals += 1;
  }
  return { photos, rejected, reframed, proposals };
}

/** Does a ruling touch this cut — a shot to take out, or one to re-frame? PURE. */
export function cutChanges(
  clips: readonly Clip[],
  rejected: ReadonlySet<string>,
  reframed: ReadonlySet<string>,
): boolean {
  return clips.some((c) => !!c.photo_id && (rejected.has(c.photo_id) || reframed.has(c.photo_id)));
}

/** What a re-cut of this place's films would change right now. */
export async function pendingFilmChanges(sb: Db, scope: FilmScope): Promise<FilmChanges> {
  const films = await filmsOnShow(sb, scope);
  if (films.length === 0)
    return { deleted: 0, reframed: 0, proposals: 0, busy: false, stage: 'idle' };
  const [rulings, { stage }] = await Promise.all([
    rulingsOn(sb, films),
    recutStage(sb, scope, films),
  ]);
  return {
    deleted: rulings.rejected.size,
    reframed: rulings.reframed.size,
    proposals: rulings.proposals,
    busy: IN_PROGRESS.includes(stage),
    stage,
  };
}

export type RecutResult =
  | { ok: true; removed: number; rendering: number; rewritten: number; assemblyIds: string[] }
  | { ok: false; reason: 'no_film' | 'nothing_to_do' | 'busy' | 'too_few_shots' };

/**
 * Re-cut a place's films with every ruling made on their photos: deleted
 * shots out, approved framings in. A model's box he has not ruled on changes
 * nothing, and a film none of whose shots was ruled on is left as it is.
 */
export async function recutFilm(sb: Db, scope: FilmScope): Promise<RecutResult> {
  const films = await filmsOnShow(sb, scope);
  if (films.length === 0) return { ok: false, reason: 'no_film' };
  const { stage, failed } = await recutStage(sb, scope, films);
  if (IN_PROGRESS.includes(stage)) return { ok: false, reason: 'busy' };
  const { photos, rejected, reframed } = await rulingsOn(sb, films);
  if (rejected.size === 0 && reframed.size === 0) {
    if (failed.length === 0) return { ok: false, reason: 'nothing_to_do' };
    // Nothing new to apply, but the last re-cut failed in assembly: its clips
    // are rendered, so the same cuts are handed to the worker again.
    const again = { status: 'pending', error: null, updated_at: new Date().toISOString() };
    const { error } =
      scope.kind === 'city'
        ? await sb.from('city_tour_assemblies').update(again).in('id', failed)
        : await sb.from('tour_assemblies').update(again).in('id', failed);
    if (error) throw new Error(`retry re-cut: ${error.message}`);
    return { ok: true, removed: 0, rendering: 0, rewritten: 0, assemblyIds: failed };
  }

  const cuts = films
    .filter((film) => cutChanges(clipsOf(film), rejected, reframed))
    .map((film) => {
      const old = clipsOf(film);
      return { film, old, ...cutWithout(old, rejected) };
    });
  // The worker refuses a film of fewer than two clips.
  if (cuts.some((c) => c.clips.length < 2)) return { ok: false, reason: 'too_few_shots' };

  const made: string[] = [];
  let removed = 0;
  let rewrittenCount = 0;
  for (const { film, old, clips, to } of cuts) {
    const narration = (film.narration ?? null) as { segments?: Segment[] } | null;
    let nextNarration: Json | null = film.narration;
    if (narration?.segments && clips.length < old.length) {
      const edits = narrationEdits(narration.segments, old, to);
      const rewritten = new Map<number, string>();
      // A community line lists the places under it and has to stop naming the
      // one that is gone. A city line is a claim with its proof: it keeps its
      // words while any of its photographs remain, and goes when none does
      // (`lib/cities/film.ts`: no photo, no line).
      if (scope.kind === 'community') {
        for (const e of edits) {
          if (e.drop) continue;
          const text = narration.segments[e.at]?.text;
          const line = typeof text === 'string' ? await lineWithout(text, e.without) : null;
          if (line) rewritten.set(e.at, line);
        }
      }
      rewrittenCount += rewritten.size;
      nextNarration = {
        ...narration,
        segments: narrationFor(narration.segments, to, edits, rewritten),
      } as Json;
    }

    // The cut first, held: a clip that finishes rendering looks for it.
    const cut = {
      run_id: film.run_id,
      status: 'held',
      ordered_clips: clips as unknown as Json,
      photos_dropped: film.photos_dropped,
      narration: nextNarration,
      bgm: film.bgm,
      // Nothing removed: every clip is as long as it was, so the film keeps the
      // sound it has — no voice model, no new take (phase613, owner: 「用旧的音轨
      // 就好」). With a shot gone the film is shorter and is voiced again.
      audio_from: clips.length === old.length ? film.cf_stream_uid : null,
    };
    const { data: row, error } =
      scope.kind === 'city'
        ? await sb
            .from('city_tour_assemblies')
            .insert({ ...cut, city_id: scope.id })
            .select('id')
            .single()
        : await sb
            .from('tour_assemblies')
            .insert({
              ...cut,
              community_id: scope.id,
              narration_voice: film.narration_voice ?? null,
              agent_film_id: film.agent_film_id ?? null,
            })
            .select('id')
            .single();
    if (error || !row) throw new Error(`queue re-cut: ${error?.message ?? 'no row'}`);
    made.push(row.id);
    removed += old.length - clips.length;
  }

  // Then the clips of the approved boxes: each is flagged, and the worker
  // releases the held cuts when the last of them is ready. With none to render
  // they go at once.
  let rendering = 0;
  for (const p of photos) {
    if (rejected.has(p.id) || !appliedBox(p)) continue;
    rendering += await requeueClipsForBox(sb, p.id);
  }
  if (rendering === 0) {
    const go = { status: 'pending', updated_at: new Date().toISOString() };
    const { error: goErr } =
      scope.kind === 'city'
        ? await sb.from('city_tour_assemblies').update(go).in('id', made)
        : await sb.from('tour_assemblies').update(go).in('id', made);
    if (goErr) throw new Error(`release re-cut: ${goErr.message}`);
  }
  return { ok: true, removed, rendering, rewritten: rewrittenCount, assemblyIds: made };
}
