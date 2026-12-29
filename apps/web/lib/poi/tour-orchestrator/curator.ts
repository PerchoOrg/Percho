/**
 * Curator — per-photo semantic annotation for a community tour (Phase 2).
 *
 * One call for the whole batch, images plus metadata. Batch-level, not
 * per-photo, because three of the fields only mean anything across a set:
 * "at most one opener", "at most one closer", and the wide→close pairing.
 *
 * The Curator decides NOTHING about rendering. It says what each photo is; the
 * Scheduler derives engine, move, order and duration from that plus the pixel
 * size. Keeping the split means every field here is enumerable, so it can be
 * scored against a human annotation pass (spec §9 Phase 2: ≥85% agreement on
 * dominant_subject / people_prominence / brand signage — the three that drive
 * the Guard's downgrades).
 *
 * Transport: the Files API, not inline base64. A 14-photo Peachtree Corners
 * batch is 25.5 MB of JPEG — 34 MB once base64-encoded, well past the ~20 MB
 * inline request ceiling. Files are uploaded once and referenced by URI, which
 * keeps "one generateContent call for the batch" true at any batch size.
 */

import { geminiGenerate } from '@/lib/ai/gemini';
import { mapLimit } from '@/lib/utils/map-limit';
import { normalizeAnnotations } from './annotations';
import type { PhotoAnnotation, PlanWarning } from './types';

export const CURATOR_MODEL =
  process.env.GEMINI_CURATOR_MODEL ?? process.env.GEMINI_VISION_MODEL ?? 'gemini-3.1-flash-lite';

/**
 * Generation of the prompt + field set below. Annotations are cached per photo
 * (poi_photos.curator_tags) and reused until this number moves, so **bump it
 * in the same commit as any change to CURATOR_PROMPT or the annotation
 * schema** — otherwise cached rows keep answering a question that is no longer
 * being asked.
 *
 * 1 — initial four-layer Curator
 * 2 — institution names count as brand signage; nature vs open_space narrowed
 * 3 — has_overlay_text added (camera watermarks)
 * 4 — no line of narration is asked for (phase1305): nothing spoke it — the
 *     lines are written by the script — and it was a third of every answer.
 *     Every field a plan reads is asked as in 3, so a reading kept under 3
 *     still stands (`CURATOR_READS_FROM`): nothing is read again for this.
 *
 * The numbers are the `curate` track's (`lib/content/versions.ts`).
 */
export const CURATOR_VERSION = 4;
/** The oldest generation whose kept reading answers what is asked today. */
export const CURATOR_READS_FROM = 3;

const FILES_UPLOAD_URL = 'https://generativelanguage.googleapis.com/upload/v1beta/files';

/** ~230 output tokens per photo, plus headroom for a long batch. */
const MAX_OUTPUT_TOKENS = 8192;
/** Photos per Curator call — well inside what MAX_OUTPUT_TOKENS can answer. */
export const CURATOR_CHUNK = 30;

/** Split a batch into Curator-sized calls. PURE. */
export function curatorChunks<T>(photos: T[], size = CURATOR_CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < photos.length; i += size) out.push(photos.slice(i, i + size));
  return out;
}

export interface CuratorPhoto {
  photo_id: string;
  poi_name: string;
  /** Tour bucket of the POI — context only, the Curator does not reorder. */
  bucket: string;
  width_px: number;
  height_px: number;
  bytes: Uint8Array;
  mime_type: string;
}

export interface CuratorResult {
  annotations: PhotoAnnotation[];
  warnings: PlanWarning[];
  /** Requested photos the model returned nothing for. */
  missing: string[];
  /** Ids the model invented, dropped before normalization. */
  unknown: string[];
  /** 1 when the first reply parsed, 2 when the retry was needed. */
  attempts: number;
  model: string;
  raw: string;
}

// ─── prompt ─────────────────────────────────────────────────────────────────

/**
 * Owner's Prompt A, verbatim. Field semantics live in the prompt rather than
 * in code comments on purpose: this text is the contract the annotations are
 * scored against, and paraphrasing it would silently move the agreement bar.
 */
export const CURATOR_PROMPT = `You are a video curator for a real-estate community tour. You will receive a
batch of approved photos for a single neighborhood. For each photo, produce a
structured annotation.

CRITICAL: You do NOT choose the render engine, the camera move, the clip order,
or the duration. Those are computed downstream. Your job is to describe what
each photo IS, accurately and conservatively.

Return ONLY a JSON array. No preamble, no markdown fences, no commentary.

For each photo, emit an object with exactly these keys:

{
  "photo_id": string,

  "has_natural_motion": boolean,
    // True ONLY if the photo contains elements that genuinely move in reality
    // and are visible here: water surface, foliage in wind, clouds, flags,
    // flowing traffic, string lights. False for static built environments.

  "motion_hint": string,
    // If has_natural_motion, name the moving elements in 3-10 words,
    // e.g. "ripples on the lake, leaves swaying". Else "".

  "dominant_subject": one of
    ["nature","building_facade","street_perspective","interior_close",
     "open_space","signage"],
    // building_facade = a building is the main subject and its walls/windows
    //   define the frame. street_perspective = receding road or sidewalk lines.
    // Both force conservative rendering downstream, so classify honestly
    // rather than generously.
    // When an open-air retail street or plaza fills the frame and no single
    //   building dominates it, that is street_perspective, not building_facade.
    // A footpath or trail through greenery is nature, not street_perspective —
    //   street_perspective exists for BUILT streets, whose receding lines are
    //   what a generative model bends.
    // nature means water, trees or sky dominate the frame. A park with play
    //   structures, courts, benches or fitness equipment is open_space: what
    //   was installed in it is what the frame is about.

  "has_visible_people": boolean,
  "people_prominence": one of ["none","background","midground","foreground"],
    // "none" means the frame is empty of people. Be strict: a single distant
    // figure is "background", not "none".

  "has_readable_brand_signage": boolean,
    // True if any storefront name, logo, or trademark is legible.
    // A school, park, or other institution name on a building or sign counts
    //   too: the downstream risk is a generative model redrawing that text,
    //   and a name board carries that risk exactly like a shop sign does.

  "has_overlay_text": boolean,
    // True if text was STAMPED ONTO the photo rather than photographed in the
    // scene: a camera watermark ("Shot on OnePlus | HASSELBLAD", "Shot on
    // Galaxy"), a date stamp, a photographer credit, a stock-photo mark, an
    // app logo in a corner. Look at all four corners.
    // This is NOT scene text — a shop sign, a street sign or a menu board on
    // a wall is has_readable_brand_signage, not this.
    // A photo with overlay text is dropped from the tour entirely, so err
    // toward true only when you can actually read stamped-on characters.

  "has_rigid_geometry": boolean,
    // True if the frame contains regular repeating structures that would look
    // broken if distorted: running track lanes, parking stripes, window grids,
    // fence rails, brick coursing.

  "narrative_role": one of ["opener","establishing","detail","closer","filler"],
    // opener: calm, wide, sets a mood, works with no prior context.
    // establishing: introduces a POI at wide framing.
    // detail: a close view that only makes sense after an establishing shot
    //         of the same POI.
    // closer: warm, ideally evening, emotionally resonant, works as an ending.
    // filler: usable but not load-bearing.
    // Assign at most ONE opener and at most ONE closer across the batch.

  "time_of_day": integer 0-100,
    // 0=dawn 25=morning 50=midday 75=golden hour 85=dusk 100=night.
    // Judge from the light in the image, not from the caption.

  "emotional_weight": float 0-1,
    // How much a viewer would want to linger. Wide scenic and evening
    // atmosphere score high; utilitarian interiors score low.

  "poi_pair_with": string or null,
    // If another photo in this batch shows the SAME poi_name and the two form
    // a natural wide -> close pair, put that photo_id here. Both photos in a
    // pair must reference each other. Otherwise null.

  "pair_role": "wide" | "close" | null,

  "chip_label": string
    // On-screen label, max 24 chars, usually the POI name.
}

Photos:
{{PHOTO_BATCH}}`;

/** The metadata half of the batch; the images follow, each labelled by id. */
export function renderPhotoBatch(photos: CuratorPhoto[]): string {
  return photos
    .map(
      (p, i) =>
        `${i + 1}. photo_id: ${p.photo_id} | poi_name: ${p.poi_name} | bucket: ${p.bucket} | ${p.width_px}x${p.height_px}`,
    )
    .join('\n');
}

export function buildCuratorPrompt(photos: CuratorPhoto[]): string {
  return CURATOR_PROMPT.replace('{{PHOTO_BATCH}}', renderPhotoBatch(photos));
}

// ─── response parsing ───────────────────────────────────────────────────────

/** Pull the JSON array out of a reply that may carry fences or chatter. */
export function extractJsonArray(raw: string): string | null {
  const unfenced = raw.replace(/```(?:json)?/gi, '');
  const start = unfenced.indexOf('[');
  const end = unfenced.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) return null;
  return unfenced.slice(start, end + 1);
}

export class CuratorParseError extends Error {}

/**
 * Parse, drop hallucinated ids, then run the same coercions the Scheduler
 * relies on. Throws only when there is no array at all — that is the one case
 * worth spending a retry on.
 */
export function parseCuratorResponse(
  raw: string,
  expectedIds: string[],
): {
  annotations: PhotoAnnotation[];
  warnings: PlanWarning[];
  missing: string[];
  unknown: string[];
} {
  const json = extractJsonArray(raw);
  if (!json) throw new CuratorParseError('no JSON array in reply');
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (err) {
    throw new CuratorParseError(`JSON.parse failed: ${(err as Error).message}`);
  }
  if (!Array.isArray(parsed)) throw new CuratorParseError('reply is not an array');

  const expected = new Set(expectedIds);
  const unknown: string[] = [];
  const kept: unknown[] = [];
  for (const item of parsed) {
    const id = (item as { photo_id?: unknown })?.photo_id;
    if (typeof id === 'string' && expected.has(id)) kept.push(item);
    else if (typeof id === 'string') unknown.push(id);
  }

  const { annotations, warnings } = normalizeAnnotations(kept);
  const seen = new Set(annotations.map((a) => a.photo_id));
  return {
    annotations,
    warnings,
    missing: expectedIds.filter((id) => !seen.has(id)),
    unknown,
  };
}

// ─── model call ─────────────────────────────────────────────────────────────

interface UploadedFile {
  uri: string;
  mimeType: string;
}

/**
 * A phone's JPEG can hold a second picture after the first (an MPF block), and
 * the model refuses the file as malformed, the whole batch with it: one of a
 * QuikTrip stopped Jefferson's plan (phase1447). Such a file is written again
 * as its first picture alone; any other is sent as it is.
 */
export async function onePicture(bytes: Uint8Array): Promise<Uint8Array> {
  // The block stands in the header, before the picture's own data.
  if (!Buffer.from(bytes.subarray(0, 65_536)).includes('MPF\0')) return bytes;
  const { default: sharp } = await import('sharp');
  return new Uint8Array(await sharp(bytes).keepExif().jpeg({ quality: 92 }).toBuffer());
}

/**
 * Files API, resumable protocol. Images are ACTIVE the moment the upload
 * finalizes (only video needs polling), so there is nothing to wait on.
 */
async function uploadFile(photo: CuratorPhoto, apiKey: string): Promise<UploadedFile> {
  const bytes = await onePicture(photo.bytes);
  const start = await fetch(FILES_UPLOAD_URL, {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(bytes.byteLength),
      'X-Goog-Upload-Header-Content-Type': photo.mime_type,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ file: { display_name: photo.photo_id } }),
  });
  if (!start.ok) {
    throw new Error(`files.start ${start.status}: ${(await start.text()).slice(0, 200)}`);
  }
  const uploadUrl = start.headers.get('x-goog-upload-url');
  if (!uploadUrl) throw new Error('files.start returned no upload URL');

  const done = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      'x-goog-api-key': apiKey,
      'Content-Length': String(bytes.byteLength),
      'X-Goog-Upload-Offset': '0',
      'X-Goog-Upload-Command': 'upload, finalize',
    },
    body: bytes as BodyInit,
  });
  if (!done.ok) {
    throw new Error(`files.upload ${done.status}: ${(await done.text()).slice(0, 200)}`);
  }
  const body = (await done.json()) as { file?: { uri?: string; mimeType?: string } };
  const uri = body.file?.uri;
  if (!uri) throw new Error('files.upload returned no uri');
  return { uri, mimeType: body.file?.mimeType ?? photo.mime_type };
}

async function callCurator(
  prompt: string,
  files: UploadedFile[],
  photos: CuratorPhoto[],
): Promise<string> {
  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  files.forEach((file, i) => {
    parts.push({ text: `photo_id: ${photos[i]!.photo_id}` });
    parts.push({ fileData: { mimeType: file.mimeType, fileUri: file.uri } });
  });

  const res = await geminiGenerate(
    CURATOR_MODEL,
    {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        // Annotation is a labelling task; sampling variance here shows up as
        // disagreement with the human baseline, not as better writing.
        temperature: 0,
        responseMimeType: 'application/json',
      },
    },
    { label: 'curator', timeoutMs: 300_000 },
  );
  if (!res.ok) throw new Error(`curator ${res.status}: ${res.body}`);
  const text = res.text;
  if (!text) throw new Error('curator returned no text');
  return text;
}

/**
 * Annotate a whole batch. One retry on an unparseable reply, with the reason
 * appended — beyond that a bad batch is a data problem, not a sampling one,
 * and a retry loop just spends money on it.
 */
export async function curateBatch(photos: CuratorPhoto[]): Promise<CuratorResult> {
  // One reply holds ~35 annotations (MAX_OUTPUT_TOKENS / ~230 each). Past that
  // the reply is cut off mid-array and fails to parse twice — Sugarloaf's
  // first plan after the phase366.8 top-up sent ~60 photos and died with "no
  // JSON array in reply". Larger sets go in chunks; `buildTourPlan`
  // re-normalises the merged batch, so batch-level rules still hold.
  if (photos.length > CURATOR_CHUNK) {
    // In parallel, in order (phase524): each chunk is its own model call.
    const parts = await mapLimit(curatorChunks(photos), 3, (chunk) => curateBatch(chunk));
    return {
      annotations: parts.flatMap((r) => r.annotations),
      warnings: parts.flatMap((r) => r.warnings),
      missing: parts.flatMap((r) => r.missing),
      unknown: parts.flatMap((r) => r.unknown),
      attempts: Math.max(...parts.map((r) => r.attempts)),
      model: CURATOR_MODEL,
      raw: parts.map((r) => r.raw).join('\n'),
    };
  }
  // Nothing to annotate is the common case once the cache is warm, and it must
  // not need a key, a network round trip, or a thought.
  if (photos.length === 0) {
    return {
      annotations: [],
      warnings: [],
      missing: [],
      unknown: [],
      attempts: 0,
      model: CURATOR_MODEL,
      raw: '',
    };
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY not set');

  // Eight uploads at a time, in order (phase524); one at a time was most of
  // the plan step's ~75s.
  const files: UploadedFile[] = await mapLimit(photos, 8, (photo) => uploadFile(photo, apiKey));

  const ids = photos.map((p) => p.photo_id);
  const prompt = buildCuratorPrompt(photos);
  let raw = await callCurator(prompt, files, photos);
  try {
    return { ...parseCuratorResponse(raw, ids), attempts: 1, model: CURATOR_MODEL, raw };
  } catch (err) {
    if (!(err instanceof CuratorParseError)) throw err;
    const retryPrompt = `${prompt}\n\nYour previous reply could not be parsed (${err.message}). Return ONLY a JSON array of objects, no prose and no markdown fences.`;
    raw = await callCurator(retryPrompt, files, photos);
    return { ...parseCuratorResponse(raw, ids), attempts: 2, model: CURATOR_MODEL, raw };
  }
}
