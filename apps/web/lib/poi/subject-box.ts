/**
 * The part of a photo a clip must keep on screen (phase600).
 *
 * Owner 2026-12-03: 「视频里渲染的照片丢失了主体部分 比如只播放一侧却丢了中间的门
 * 和字 用户就不知道是什么了」. The tour canvas (1080x1576) shows 46% of a 3:2
 * photo's width; until now a community clip was framed about the photo's
 * centre whatever was in it. Measured on the 56 films live that day: the
 * median photo shows 51% of its width, and 845 of 1,026 show under 60%.
 *
 * He asked for both ends at once (「同时都做 双保险」):
 *
 *   · a model proposes the subject — in the SAME call that tags the photo
 *     (`vision-tagger.ts`; owner, phase601: 「这部分可以和tag一起做吗 为啥要多花钱」),
 *     so a box costs nothing of its own. `findSubjectBoxes` is the catch-up
 *     for photos tagged before that: one small call each, once, run by the
 *     `generate` step for the photos of the cut;
 *   · a person can redraw it on the photo — `saveSubjectBox`, behind
 *     `POST /api/mobile/agent/subject-box`.
 *
 * Either way the box lands in `poi_photos.subject_box` ([x, y, w, h],
 * normalized to the original file) and the render worker hands it to
 * generate.py, which holds it inside the frame for the whole clip
 * (`keep_plan`). The box is part of a clip's render key, so a new box makes
 * exactly that photo's local clips stale.
 *
 * A person's box is never overwritten by a model. FMLS listing photos used in
 * a community film are tagged and boxed like any other (owner, phase601:
 * 「fmls的也要做tagging」, and of the model on those photos: 「可以做」).
 *
 * Saving a box does NOT re-cut anything (owner, phase601: the re-cut is
 * triggered by hand). `requeueClipsForBox` is that trigger: it sends the
 * photo's local clips back to the render worker, which cuts the films that
 * show them again once they are ready. Until then `boxAwaitsRecut` is true.
 *
 * Seedance clips are not re-rendered for a box: they are paid, and the rule is
 * that only a manual Regenerate calls that engine again.
 */

import { POI_PHOTO_BUCKET } from '@/lib/poi/entity-scope';
import { CANVAS_H, CANVAS_W } from '@/lib/poi/tour-orchestrator/scheduler';
import type { createServiceClient } from '@/lib/supabase/server';
import { extractJsonObject } from '@/lib/utils/extract-json';
import { mapLimit } from '@/lib/utils/map-limit';
import { renderKey } from './tour-steps/generate';

type Db = ReturnType<typeof createServiceClient>;

/** [x, y, w, h], normalized to the original photo, top-left origin. */
export type SubjectBox = [number, number, number, number];

const MODEL = process.env.GEMINI_VISION_MODEL ?? 'gemini-3.1-flash-lite';

/**
 * What "the subject" means, in the words both callers send: the tagger inside
 * its own prompt, the catch-up call on its own.
 */
export const SUBJECT_RULES = `The photograph will be shown in a tall, narrow video frame that shows only about half of its width at a time, so the frame has to be put on the right part of it.

Box the part of the photo that SHOWS the place it is named for — the thing a viewer must see to recognise it:
- a shop, restaurant or other business whose NAME is lettered on its front: the whole name, every letter, and nothing more than the name needs — the rest of the building does not have to be in the box;
- an entrance or monument sign of the place: the whole sign with all its lettering;
- a pool, a lake or pond, courts, a playground, a field, a pavilion or another park feature: ALL of it, edge to edge, as wide as it is — these are shown as a wide view;
- any other building: its main front, with its entrance.

Rules:
- The subject is the place itself, never a small notice, rules board, banner, parked car, lamp post or other incidental object, even if it has writing on it.
- Lettering is the subject only when it is the NAME of the place, large enough to read.
- Tight but complete: do not cut through the structure, its doorway or its name.
- If the photo is a general view with no single subject (a street, a trail, a lake, a lawn, a landscape, an aerial view, a row of houses, a room), the box is null. Do not invent a subject.

The box is [ymin, xmin, ymax, xmax], integers 0-1000.

Say also what the box holds: "text" if it is a sign or a name in lettering; "place" otherwise.`;

/**
 * The stronger model for boxes (phase607). The owner, on the first library
 * run: 「新主体也不对」 — flash-lite, told to look for lettering and not told
 * what the photo was of, boxed rules boards and corner shop signs. On 27 such
 * photos, naming the place got flash-lite to about 16 right and this model to
 * about 25. It costs about $0.01 a photo against the tag call's $0.001
 * (measured 2026-12-03: it thinks before answering, and the thinking is
 * billed as output).
 *
 * Not asked by default (phase617). For a day `generate` asked it about every
 * photo in a cut; then two things changed. A box is now only a proposal — no
 * clip is framed by it until the owner approves it (phase612) — so a wrong
 * one costs him a redraw, not a film. And with the place named and the rules
 * rewritten, flash-lite agrees with this model on 18 of the same 27 hard
 * photos, as many as 3.8-flash and within two of 3.5-flash, both of which
 * think so much they cost as much as this one. Owner, shown that: 「改」. It
 * stays here for a run that names it: `findSubjectBoxes(…, { model, redo })`.
 */
export const SUBJECT_MODEL_STRONG = 'gemini-3.1-pro-preview';

/** The catch-up call's prompt: the film's name for the place, then the rules. */
const promptFor = (
  placeName: string,
) => `This photograph appears in a neighbourhood video as: "${placeName || 'a place near the community'}".

${SUBJECT_RULES}

JSON only, no prose:
{"subject": "<2-5 words>", "box_2d": [ymin, xmin, ymax, xmax], "kind": "text" | "place"}
or {"subject": null, "box_2d": null, "kind": null}`;

/**
 * What a box is a box of, which decides how hard a clip keeps it (phase602;
 * generate.py `sweeps`). Holding every box whole made 30% of all clips in the
 * 52 live films pans, and 13 of those 404 were signs.
 */
export type SubjectKind = 'text' | 'place';

/** The model's word for the kind. PURE. Anything unclear is a place: never panned. */
export function kindFromModel(value: unknown): SubjectKind {
  return value === 'text' ? 'text' : 'place';
}

/**
 * How a clip keeps a photo's box — the word the render worker sends to
 * generate.py, and part of the clip's render key. PURE.
 *
 *   always  a person drew it: shown whole, panned across whenever too wide
 *   text    a sign or lettered name: panned across when well wider than the frame
 *   place   a building, a pool, a playground: aimed at, never panned
 */
export function subjectKeep(p: {
  subject_box_source: string | null;
  subject_box_kind: string | null;
}): 'always' | 'text' | 'place' {
  if (p.subject_box_source === 'manual') return 'always';
  return p.subject_box_kind === 'text' ? 'text' : 'place';
}

/**
 * Will a clip of this photo pan across its box? PURE — generate.py `sweeps`,
 * for counting. Any box wider than the frame is panned (phase608): lettering
 * and a hand-drawn box end to end, a place slowly and as far as that reaches.
 * Only a place is never panned up and down.
 */
export function sweeps(
  box: SubjectBox,
  keep: 'always' | 'text' | 'place',
  width: number,
  height: number,
): boolean {
  if (!(width > 0 && height > 0)) return false;
  const ar = width / height;
  const frame = CANVAS_W / CANVAS_H;
  const wide = box[2] > Math.min(1, frame / ar);
  const tall = box[3] > Math.min(1, ar / frame);
  return wide || (tall && keep !== 'place');
}

/** Smallest side a box may have; anything thinner is a line, not a subject. */
const MIN_SIDE = 0.02;
/** A box this large says "the whole photo", which is what no box says. */
const WHOLE = 0.95;

const round4 = (n: number) => Math.round(n * 10_000) / 10_000;

/**
 * A box as stored, from four numbers in any order of corners. PURE.
 *
 * Null when it is not four finite numbers, is thinner than `MIN_SIDE`, or
 * covers the whole photo.
 */
export function normalizeBox(x0: number, y0: number, x1: number, y1: number): SubjectBox | null {
  if (![x0, y0, x1, y1].every(Number.isFinite)) return null;
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const [l, r] = [clamp(Math.min(x0, x1)), clamp(Math.max(x0, x1))];
  const [t, b] = [clamp(Math.min(y0, y1)), clamp(Math.max(y0, y1))];
  const w = r - l;
  const h = b - t;
  if (w < MIN_SIDE || h < MIN_SIDE) return null;
  if (w > WHOLE && h > WHOLE) return null;
  return [round4(l), round4(t), round4(w), round4(h)];
}

/** The model's answer as a box. PURE. Null for "no subject" and for anything unreadable. */
export function parseSubjectBox(text: string): SubjectBox | null {
  const json = extractJsonObject(text);
  if (!json) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  return boxFromModel((parsed as { box_2d?: unknown }).box_2d);
}

/** A model's [ymin, xmin, ymax, xmax] in thousandths as a stored box. PURE. */
export function boxFromModel(value: unknown): SubjectBox | null {
  if (!Array.isArray(value) || value.length !== 4) return null;
  const [ymin, xmin, ymax, xmax] = value.map((n) =>
    typeof n === 'number' ? n / 1000 : Number.NaN,
  );
  return normalizeBox(xmin as number, ymin as number, xmax as number, ymax as number);
}

/** A stored value as a box, or null. PURE. */
export function asSubjectBox(value: unknown): SubjectBox | null {
  if (!Array.isArray(value) || value.length !== 4) return null;
  if (!value.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const [x, y, w, h] = value as SubjectBox;
  return normalizeBox(x, y, x + w, y + h);
}

interface PhotoForBox {
  footage: unknown;
  /** Who ruled on the box: set by a hand-drawn box and by an approval. */
  subject_box_by?: string | null;
  subject_box_model?: string | null;
  subject_box?: unknown;
  subject_box_kind?: string | null;
  subject_box_at: string | null;
  subject_box_source: string | null;
}

/**
 * May a model look at this photo for a box? PURE.
 *
 * Not an agent's video (the row stands for footage, not a still), and not a
 * photo somebody already answered — a person's box is final, and a model's
 * answer, including "no subject", is not asked for twice. The one exception:
 * a model's box from before it was asked what the box holds (phase600's, a
 * day's worth) is asked once more, for its kind.
 */
export function mayAskModel(p: PhotoForBox, model: string = MODEL): boolean {
  // A person's box, and a model's box a person approved, are final.
  if (p.subject_box_source === 'manual' || p.subject_box_by || p.footage) return false;
  if (!p.subject_box_at) return true;
  // The strong model is asked about a photo only the tag call has answered.
  if (model === SUBJECT_MODEL_STRONG) return p.subject_box_model !== SUBJECT_MODEL_STRONG;
  return p.subject_box != null && !p.subject_box_kind;
}

/**
 * Does a frame held on the photo's centre lose part of the box? PURE.
 *
 * What a clip did before boxes: used to count how many clips of a film a box
 * actually changes.
 */
export function centredFrameCuts(box: SubjectBox, width: number, height: number): boolean {
  if (!(width > 0 && height > 0)) return false;
  const share = Math.min(1, CANVAS_W / CANVAS_H / (width / height));
  const near = (1 - share) / 2;
  return box[0] < near || box[0] + box[2] > near + share;
}

async function askModel(
  bytes: Buffer,
  mimeType: string,
  key: string,
  placeName: string,
  model: string,
): Promise<{ box: SubjectBox | null; kind: SubjectKind | null }> {
  const call = () =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType, data: bytes.toString('base64') } },
              { text: promptFor(placeName) },
            ],
          },
        ],
        // The strong model thinks before it answers and the thinking counts.
        generationConfig: { maxOutputTokens: model === MODEL ? 200 : 2_000, temperature: 0 },
      }),
      signal: AbortSignal.timeout(90_000),
    });
  let res = await call();
  for (let attempt = 0; (res.status === 429 || res.status === 503) && attempt < 3; attempt += 1) {
    await new Promise((r) => setTimeout(r, 2_000 * 2 ** attempt));
    res = await call();
  }
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.find((p) => p.text)?.text;
  if (!text) throw new Error('Gemini returned no text');
  const box = parseSubjectBox(text);
  const kind = /"kind"\s*:\s*"text"/.test(text) ? 'text' : 'place';
  return { box, kind: box ? kind : null };
}

export interface SubjectBoxRun {
  /** Photos the model answered with a box. */
  found: number;
  /** Photos the model answered "no single subject". */
  none: number;
  /** Photos not sent: already answered (by the tagger or a person), or footage. */
  skipped: number;
  /** Photos whose call failed; they are asked again next time. */
  failed: number;
}

/**
 * Ask the model for the subject of each photo that has not been answered.
 *
 * Never throws: a film is not held up for a box. A failed photo is left
 * unstamped and is asked again on the next run.
 */
export async function findSubjectBoxes(
  sb: Db,
  photoIds: string[],
  opts: {
    /** Defaults to the tagger's model. */
    model?: string;
    /** Ask again about photos a model already answered. Never a person's box. */
    redo?: boolean;
  } = {},
): Promise<SubjectBoxRun> {
  const run: SubjectBoxRun = { found: 0, none: 0, skipped: 0, failed: 0 };
  const key = process.env.GEMINI_API_KEY;
  const ids = [...new Set(photoIds)];
  if (!key || ids.length === 0) return { ...run, skipped: ids.length };

  const rows: Array<
    PhotoForBox & { id: string; storage_path: string; poi: { display_name: string | null } | null }
  > = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await sb
      .from('poi_photos')
      .select(
        'id, storage_path, footage, subject_box, subject_box_kind, subject_box_at, subject_box_source, subject_box_by, subject_box_model, poi:pois(display_name)',
      )
      .in('id', ids.slice(i, i + 100));
    if (error) {
      console.warn('[subject-box] photos unreadable:', error.message);
      return { ...run, skipped: ids.length };
    }
    rows.push(...(data ?? []));
  }
  const ask = rows.filter((p) =>
    opts.redo
      ? p.subject_box_source !== 'manual' && !p.subject_box_by && !p.footage
      : mayAskModel(p, opts.model ?? MODEL),
  );
  run.skipped = ids.length - ask.length;

  // The strong model's per-minute allowance is small: 81 calls six at a time
  // ran into 429s that outlasted the retries (phase607).
  await mapLimit(ask, opts.model && opts.model !== MODEL ? 2 : 6, async (p) => {
    try {
      const { data: blob, error } = await sb.storage
        .from(POI_PHOTO_BUCKET)
        .download(p.storage_path);
      if (error || !blob) throw new Error(error?.message ?? 'no file');
      const { box, kind } = await askModel(
        Buffer.from(await blob.arrayBuffer()),
        blob.type || 'image/jpeg',
        key,
        p.poi?.display_name ?? '',
        opts.model ?? MODEL,
      );
      // The filter guards the write: a box somebody drew while the model was
      // looking stays.
      const { error: upErr } = await sb
        .from('poi_photos')
        .update({
          subject_box: box,
          subject_box_kind: kind,
          subject_box_model: opts.model ?? MODEL,
          subject_box_source: 'ai',
          subject_box_at: new Date().toISOString(),
        })
        .eq('id', p.id)
        .or('subject_box_source.is.null,subject_box_source.neq.manual')
        .is('subject_box_by', null);
      if (upErr) throw new Error(upErr.message);
      if (box) run.found += 1;
      else run.none += 1;
    } catch (e) {
      run.failed += 1;
      console.warn(`[subject-box] ${p.id}: ${e instanceof Error ? e.message : e}`);
    }
  });
  return run;
}

/**
 * The box a clip is rendered around: the photo's box, whoever set it. PURE.
 *
 * phase612 applied only a box a person had ruled on (「要approve 不然就不改」),
 * which left every new film framed without its model's boxes — the review
 * showed the video (red) apart from the proposal (green). Owner 2026-12-03
 * (phase644): 「绿线应该是默认的」, for every film (「全部」). A hand-drawn or
 * approved box still wins, because it replaces the model's in `subject_box`
 * and the tagger never overwrites it. The render worker applies the same rule.
 */
export function appliedBox(p: { subject_box: unknown }): SubjectBox | null {
  return asSubjectBox(p.subject_box);
}

/** A photo's local clips, each with the render key its applied box asks for. */
async function clipsForBox(sb: Db, photoId: string) {
  const [{ data: photo }, { data: clips }] = await Promise.all([
    sb
      .from('poi_photos')
      .select(
        'subject_box, subject_box_by, subject_box_source, subject_box_kind, outpainted_at, outpaint_status, enhanced_at, enhanced_status',
      )
      .eq('id', photoId)
      .maybeSingle(),
    sb
      .from('photo_clips')
      .select('id, engine, move, duration_s, status, render_key')
      .eq('photo_id', photoId)
      .in('engine', ['kenburns', 'depthflow']),
  ]);
  if (!photo) return [];
  // The same "version" `plannedRenderKeys` computes, so the next `generate`
  // finds these rows current instead of rendering them a second time.
  const stamps: string[] = [];
  if (photo.outpaint_status === 'ready' && photo.outpainted_at) stamps.push(photo.outpainted_at);
  if (photo.enhanced_status === 'approved' && photo.enhanced_at) stamps.push(photo.enhanced_at);
  const photoVersion = stamps.sort().at(-1) ?? '';
  return (clips ?? []).flatMap((c) =>
    c.duration_s == null
      ? []
      : [
          {
            ...c,
            wanted: renderKey({
              engine: c.engine,
              move: c.move,
              duration_s: c.duration_s,
              photoVersion,
              subjectBox: appliedBox(photo),
              subjectKeep: subjectKeep(photo),
            }),
          },
        ],
  );
}

/**
 * Is a clip of this photo still the one rendered before its current box?
 * True from Save until somebody triggers the re-cut.
 */
export async function boxAwaitsRecut(sb: Db, photoId: string): Promise<boolean> {
  const clips = await clipsForBox(sb, photoId);
  return clips.some((c) => c.status === 'ready' && c.render_key !== c.wanted);
}

/**
 * The re-cut, triggered by hand: send a photo's local clips back to the
 * render worker with its current box, and have the films that show it cut
 * again once they are ready.
 *
 * Seedance rows are left alone (paid — manual Regenerate only), so are clips
 * mid-render and clips already rendered with this box. Returns how many clips
 * were requeued.
 */
export async function requeueClipsForBox(sb: Db, photoId: string): Promise<number> {
  let requeued = 0;
  for (const c of await clipsForBox(sb, photoId)) {
    if (c.status === 'processing') continue;
    if (c.status === 'ready' && c.render_key === c.wanted) continue;
    const { error } = await sb
      .from('photo_clips')
      .update({
        status: 'pending',
        error: null,
        recut_on_ready: true,
        render_key: c.wanted,
        updated_at: new Date().toISOString(),
      })
      .eq('id', c.id);
    if (error) throw new Error(`requeue clip ${c.id}: ${error.message}`);
    requeued += 1;
  }
  return requeued;
}

/**
 * May this agent rule on this photo — its box, or whether it stays?
 *
 * The owner only (`agents.super_admin`). phase600 let any admin in, and an
 * agent on their own uploads; then he reviewed in the app and said the review
 * is his alone (phase611: 「这个审核页面只有我能看」). A ruling re-frames or
 * removes a shot in every film that shows the photo.
 */
export async function mayEditBox(
  sb: Db,
  agent: { id: string; super_admin?: boolean | null },
  photoId: string,
): Promise<boolean> {
  if (!agent.super_admin) return false;
  const { data: photo } = await sb
    .from('poi_photos')
    .select('footage')
    .eq('id', photoId)
    .maybeSingle();
  // A row that stands for an agent's video has no still to rule on.
  return !!photo && !photo.footage;
}

export type BoxVerdict = 'approved' | 'redrawn' | 'none' | 'deleted';

/** Thrown by `deletePhoto` for a photo another person uploaded. */
export class UploadedByOther extends Error {
  constructor() {
    super('uploaded_by_other');
  }
}

/**
 * Is this a photo somebody other than the caller uploaded? PURE.
 *
 * Owner 2026-12-03 (phase616): 「所有我 用户或者agents上传的video和照片永远不能删
 * 除非他们明确说要删」. The review's Delete only marks a photo rejected — no file
 * is removed — but that still takes an agent's own material out of use on
 * somebody else's say-so, so it is refused: their upload leaves when they
 * remove it. What Percho gathered itself (Google, a community's site, a
 * listing gallery) is his to take out, and so is his own upload.
 */
export function uploadedBySomeoneElse(
  photo: { source: string | null; attribution: unknown },
  agentId: string,
): boolean {
  if (!photo.source || !/upload|contribution/i.test(photo.source)) return false;
  return (photo.attribution as { agent_id?: unknown } | null)?.agent_id !== agentId;
}

/**
 * Take a photo out (phase611): a duplicate, an unclear one, one that says
 * nothing. The photo is rejected for every film, the way an editorial
 * rejection is (`scripts/admin/reject-photos.ts`); the films that show it lose
 * the shot at their next re-cut (`film-recut.ts`), not before.
 */
export async function deletePhoto(
  sb: Db,
  photoId: string,
  agentId: string,
  reason?: string,
): Promise<void> {
  const { data } = await sb
    .from('poi_photos')
    .select('subject_box, source, attribution')
    .eq('id', photoId)
    .maybeSingle();
  if (data && uploadedBySomeoneElse(data, agentId)) throw new UploadedByOther();
  await recordRuling(sb, photoId, agentId, 'deleted', asSubjectBox(data?.subject_box), reason);
  const { error } = await sb
    .from('poi_photos')
    .update({
      status: 'rejected',
      rejection_reason: `editorial: ${reason || 'removed in the app review'}`,
      reviewed_at: new Date().toISOString(),
      reviewed_by: agentId,
    })
    .eq('id', photoId);
  if (error) throw new Error(`delete photo: ${error.message}`);
}

/**
 * Write down a person's ruling on a photo's box, with the box as it stood
 * before (phase606). Append-only; the newest row is the photo's review state,
 * and the reasons are what the model's instructions are revised from.
 */
async function recordRuling(
  sb: Db,
  photoId: string,
  agentId: string,
  verdict: BoxVerdict,
  boxAfter: SubjectBox | null,
  reason: string | undefined,
): Promise<void> {
  const { data: before } = await sb
    .from('poi_photos')
    .select('subject_box, subject_box_kind, subject_box_source')
    .eq('id', photoId)
    .maybeSingle();
  const { error } = await sb.from('subject_box_reviews').insert({
    photo_id: photoId,
    agent_id: agentId,
    verdict,
    box_before: before?.subject_box ?? null,
    kind_before: before?.subject_box_kind ?? null,
    source_before: before?.subject_box_source ?? null,
    box_after: boxAfter,
    reason: reason || null,
  });
  if (error) throw new Error(`record ruling: ${error.message}`);
}

/**
 * "The proposed box is right." Nothing about the box changes — it keeps its
 * kind, so a building a model boxed is still aimed at rather than panned —
 * only the ruling is written. The caller has already checked who is asking.
 */
export async function approveSubjectBox(
  sb: Db,
  photoId: string,
  agentId: string,
  reason?: string,
): Promise<void> {
  const { data } = await sb
    .from('poi_photos')
    .select('subject_box')
    .eq('id', photoId)
    .maybeSingle();
  await recordRuling(sb, photoId, agentId, 'approved', asSubjectBox(data?.subject_box), reason);
  // Marked as ruled on, so no later model run replaces what a person approved.
  const { error } = await sb
    .from('poi_photos')
    .update({ subject_box_by: agentId })
    .eq('id', photoId);
  if (error) throw new Error(`approve subject box: ${error.message}`);
}

/** The newest ruling on a photo's box, or null when nobody has looked. */
export async function latestRuling(
  sb: Db,
  photoId: string,
): Promise<{ verdict: BoxVerdict; reason: string | null; at: string } | null> {
  const { data } = await sb
    .from('subject_box_reviews')
    .select('verdict, reason, created_at')
    .eq('photo_id', photoId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data
    ? { verdict: data.verdict as BoxVerdict, reason: data.reason, at: data.created_at }
    : null;
}

/**
 * A person's box for a photo — or `null` to say it has no single subject, so
 * the clip goes back to its ordinary framing. Nothing is rendered or cut:
 * that is `requeueClipsForBox`, when the person asks for it.
 *
 * The caller has already checked who is asking.
 */
export async function saveSubjectBox(
  sb: Db,
  photoId: string,
  box: SubjectBox | null,
  agentId: string,
  reason?: string,
): Promise<void> {
  // Before the write: the ruling records the box as it stood.
  await recordRuling(sb, photoId, agentId, box ? 'redrawn' : 'none', box, reason);
  const { error } = await sb
    .from('poi_photos')
    .update({
      subject_box: box,
      subject_box_kind: null,
      subject_box_model: null,
      subject_box_source: 'manual',
      subject_box_by: agentId,
      subject_box_at: new Date().toISOString(),
    })
    .eq('id', photoId);
  if (error) throw new Error(`save subject box: ${error.message}`);
}
