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
 *
 * The new cut is written at once. If clips have to render first, the assembly
 * row waits as `held` and the render worker turns it `pending` when the last
 * of them is ready (`recut_films_after` in worker.py) — an assembly skips a
 * shot whose clip is not ready, so it must not start early.
 *
 * Percho's own film only (`agent_film_id` null). An agent's Spotlight is
 * theirs to re-make.
 */

import { asSubjectBox, boxAwaitsRecut, requeueClipsForBox } from '@/lib/poi/subject-box';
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
async function lineWithout(text: string, places: string[]): Promise<string | null> {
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

async function filmOnShow(sb: Db, communityId: string) {
  const { data } = await sb
    .from('tour_assemblies')
    .select('id, run_id, ordered_clips, narration, photos_dropped, bgm, narration_voice')
    .eq('community_id', communityId)
    .eq('status', 'ready')
    .is('agent_film_id', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

export interface FilmChanges {
  /** Shots whose photo has been deleted and are still in the film. */
  deleted: number;
  /** Shots whose clip was rendered before their photo's current box. */
  reframed: number;
  /** A re-cut is already on its way (held, pending or processing). */
  busy: boolean;
}

/** What a re-cut of this community's film would change right now. */
export async function pendingFilmChanges(sb: Db, communityId: string): Promise<FilmChanges> {
  const none = { deleted: 0, reframed: 0, busy: false };
  const film = await filmOnShow(sb, communityId);
  if (!film) return none;
  const clips = (Array.isArray(film.ordered_clips) ? film.ordered_clips : []) as Clip[];
  const ids = [...new Set(clips.map((c) => c.photo_id).filter((id): id is string => !!id))];
  if (ids.length === 0) return none;
  const [{ data: photos }, { data: queued }] = await Promise.all([
    sb.from('poi_photos').select('id, status, subject_box').in('id', ids),
    sb
      .from('tour_assemblies')
      .select('id')
      .eq('community_id', communityId)
      .is('agent_film_id', null)
      .in('status', ['held', 'pending', 'processing'])
      .limit(1),
  ]);
  const rejected = new Set((photos ?? []).filter((p) => p.status === 'rejected').map((p) => p.id));
  let reframed = 0;
  for (const p of photos ?? []) {
    if (rejected.has(p.id) || !asSubjectBox(p.subject_box)) continue;
    if (await boxAwaitsRecut(sb, p.id)) reframed += 1;
  }
  return {
    deleted: clips.filter((c) => c.photo_id && rejected.has(c.photo_id)).length,
    reframed,
    busy: (queued ?? []).length > 0,
  };
}

export type RecutResult =
  | { ok: true; removed: number; rendering: number; rewritten: number; assemblyId: string }
  | { ok: false; reason: 'no_film' | 'nothing_to_do' | 'busy' | 'too_few_shots' };

/** Re-cut a community's film with every ruling made on its photos. */
export async function recutFilm(sb: Db, communityId: string): Promise<RecutResult> {
  const film = await filmOnShow(sb, communityId);
  if (!film) return { ok: false, reason: 'no_film' };
  const changes = await pendingFilmChanges(sb, communityId);
  if (changes.busy) return { ok: false, reason: 'busy' };
  if (changes.deleted === 0 && changes.reframed === 0)
    return { ok: false, reason: 'nothing_to_do' };

  const old = (Array.isArray(film.ordered_clips) ? film.ordered_clips : []) as Clip[];
  const ids = [...new Set(old.map((c) => c.photo_id).filter((id): id is string => !!id))];
  const { data: photos } = await sb
    .from('poi_photos')
    .select('id, status, subject_box')
    .in('id', ids);
  const rejected = new Set((photos ?? []).filter((p) => p.status === 'rejected').map((p) => p.id));
  const { clips, to } = cutWithout(old, rejected);
  // The worker refuses a film of fewer than two clips.
  if (clips.length < 2) return { ok: false, reason: 'too_few_shots' };

  const narration = (film.narration ?? null) as { segments?: Segment[] } | null;
  let nextNarration: Json | null = film.narration;
  let rewrittenCount = 0;
  if (narration?.segments && rejected.size > 0) {
    const edits = narrationEdits(narration.segments, old, to);
    const rewritten = new Map<number, string>();
    for (const e of edits) {
      if (e.drop) continue;
      const text = narration.segments[e.at]?.text;
      const line = typeof text === 'string' ? await lineWithout(text, e.without) : null;
      if (line) rewritten.set(e.at, line);
    }
    rewrittenCount = rewritten.size;
    nextNarration = {
      ...narration,
      segments: narrationFor(narration.segments, to, edits, rewritten),
    } as Json;
  }

  // The cut first, held: a clip that finishes rendering looks for it.
  const { data: made, error } = await sb
    .from('tour_assemblies')
    .insert({
      community_id: communityId,
      run_id: film.run_id,
      status: 'held',
      ordered_clips: clips as unknown as Json,
      photos_dropped: film.photos_dropped,
      narration: nextNarration,
      bgm: film.bgm,
      narration_voice: film.narration_voice,
    })
    .select('id')
    .single();
  if (error || !made) throw new Error(`queue re-cut: ${error?.message ?? 'no row'}`);

  // Then the clips: each is flagged, and the worker releases the held cut
  // when the last of them is ready. With none to render it goes at once.
  let rendering = 0;
  for (const p of photos ?? []) {
    if (rejected.has(p.id) || !asSubjectBox(p.subject_box)) continue;
    rendering += await requeueClipsForBox(sb, p.id);
  }
  if (rendering === 0) {
    const { error: go } = await sb
      .from('tour_assemblies')
      .update({ status: 'pending', updated_at: new Date().toISOString() })
      .eq('id', made.id);
    if (go) throw new Error(`release re-cut: ${go.message}`);
  }
  return {
    ok: true,
    removed: old.length - clips.length,
    rendering,
    rewritten: rewrittenCount,
    assemblyId: made.id,
  };
}
