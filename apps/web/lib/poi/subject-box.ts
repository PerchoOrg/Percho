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
 *   · a model finds the subject — in the SAME call that tags the photo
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
export const SUBJECT_RULES = `The photograph will be shown in a tall, narrow video frame that shows only about half of its width at a time.

Find what the photo is ABOUT: the one thing a viewer must see to know what they are looking at. A sign with ALL of its lettering, a gate or entrance, a clubhouse or building front, a pool, a playground, a fountain.

Box it, tight but complete: never cut through lettering, a doorway or the structure itself.

If that thing is wider than half the photo, box only the part that identifies it: the name on the building together with its entrance, the lettering on the sign. A long plain wall, a parking lot or a hedge beside it is not part of the subject.

If the photo is a general view with no single subject (a street, a trail, a landscape, a lake, an aerial view, a row of houses, a lawn, a room), the box is null. Do not invent a subject.

The box is [ymin, xmin, ymax, xmax], integers 0-1000.`;

const PROMPT = `${SUBJECT_RULES}

JSON only, no prose:
{"subject": "<2-5 words>", "box_2d": [ymin, xmin, ymax, xmax]}
or {"subject": null, "box_2d": null}`;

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
  subject_box_at: string | null;
  subject_box_source: string | null;
}

/**
 * May a model look at this photo for a box? PURE.
 *
 * Not an agent's video (the row stands for footage, not a still), and not a
 * photo somebody already answered — a person's box is final, and a model's
 * answer, including "no subject", is not asked for twice.
 */
export function mayAskModel(p: PhotoForBox): boolean {
  if (p.subject_box_at) return false;
  if (p.subject_box_source === 'manual') return false;
  return !p.footage;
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

async function askModel(bytes: Buffer, mimeType: string, key: string): Promise<SubjectBox | null> {
  const call = () =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ inlineData: { mimeType, data: bytes.toString('base64') } }, { text: PROMPT }],
          },
        ],
        generationConfig: { maxOutputTokens: 200, temperature: 0 },
      }),
      signal: AbortSignal.timeout(60_000),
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
  return parseSubjectBox(text);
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
export async function findSubjectBoxes(sb: Db, photoIds: string[]): Promise<SubjectBoxRun> {
  const run: SubjectBoxRun = { found: 0, none: 0, skipped: 0, failed: 0 };
  const key = process.env.GEMINI_API_KEY;
  const ids = [...new Set(photoIds)];
  if (!key || ids.length === 0) return { ...run, skipped: ids.length };

  const rows: Array<PhotoForBox & { id: string; storage_path: string }> = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await sb
      .from('poi_photos')
      .select('id, storage_path, footage, subject_box_at, subject_box_source')
      .in('id', ids.slice(i, i + 100));
    if (error) {
      console.warn('[subject-box] photos unreadable:', error.message);
      return { ...run, skipped: ids.length };
    }
    rows.push(...(data ?? []));
  }
  const ask = rows.filter(mayAskModel);
  run.skipped = ids.length - ask.length;

  await mapLimit(ask, 6, async (p) => {
    try {
      const { data: blob, error } = await sb.storage
        .from(POI_PHOTO_BUCKET)
        .download(p.storage_path);
      if (error || !blob) throw new Error(error?.message ?? 'no file');
      const box = await askModel(
        Buffer.from(await blob.arrayBuffer()),
        blob.type || 'image/jpeg',
        key,
      );
      // `is null` guards the write: a box somebody drew while the model was
      // looking stays.
      const { error: upErr } = await sb
        .from('poi_photos')
        .update({
          subject_box: box,
          subject_box_source: 'ai',
          subject_box_at: new Date().toISOString(),
        })
        .eq('id', p.id)
        .is('subject_box_at', null);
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

/** A photo's local clips, each with the render key its current box asks for. */
async function clipsForBox(sb: Db, photoId: string) {
  const [{ data: photo }, { data: clips }] = await Promise.all([
    sb
      .from('poi_photos')
      .select('subject_box, outpainted_at, outpaint_status, enhanced_at, enhanced_status')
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
              subjectBox: asSubjectBox(photo.subject_box),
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
 * May this agent draw the box of this photo?
 *
 * An admin, on any photo. Anyone else only on a photo they uploaded — the
 * maker of a Spotlight on their own material. Not on Percho's photos even
 * when their film shows one: a photo's clip is shared by every film that uses
 * it, so the box would re-cut films that are not theirs.
 */
export async function mayEditBox(sb: Db, agent: { id: string }, photoId: string): Promise<boolean> {
  const [{ data: who }, { data: photo }] = await Promise.all([
    sb.from('agents').select('is_admin').eq('id', agent.id).maybeSingle(),
    sb.from('poi_photos').select('attribution, footage').eq('id', photoId).maybeSingle(),
  ]);
  // A row that stands for an agent's video has no still to draw on.
  if (!photo || photo.footage) return false;
  if (who?.is_admin) return true;
  return (photo.attribution as { agent_id?: unknown } | null)?.agent_id === agent.id;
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
): Promise<void> {
  const { error } = await sb
    .from('poi_photos')
    .update({
      subject_box: box,
      subject_box_source: 'manual',
      subject_box_by: agentId,
      subject_box_at: new Date().toISOString(),
    })
    .eq('id', photoId);
  if (error) throw new Error(`save subject box: ${error.message}`);
}
