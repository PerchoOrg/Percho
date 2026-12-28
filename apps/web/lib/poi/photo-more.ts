/**
 * A photograph read a second time (phase1370), for four things the first
 * reading does not say: how much the frame draws one in, what of the place it
 * shows, whether the place is in use — and, of a photograph filed as a
 * community's own, whether it shows another place.
 *
 * Owner 2026-12-27, of fifty films made again by the newest of every step:
 * the lines were better and the pictures less rich than the ones a person had
 * reviewed. What was found: a told film's writer picks each line's pictures
 * from their one-sentence descriptions and never sees one; `ai_score` does not
 * rank (91% of 1,492 film photographs are 0.85, 0.9 or 0.95); nothing says
 * which frame is the entrance and which a detail; and a listing agent's photo
 * of the town's square, labelled "Community", plays as the community itself —
 * six films of fifty, three of them opening on one.
 *
 * Asked ALONE, not inside the first reading's prompt (phase1369, 4,951 reads):
 * appended there, the four answers took film candidates under the 0.85 line
 * (173 of 200 against 184) and found another place in 7 photographs of 16;
 * asked by this prompt they found it in 14 of 16 with none of 48 own
 * photographs sent away, and `appeal` spread (of 157: 2 in 20, 3 in 98, 4 in
 * 37, 5 in 2). The wording is Codex's (`gpt-6.3-astra`), the list of parts
 * merged from its and mine.
 *
 * A name the model gives for another place is a thing to LOOK UP near the
 * community, never to print: it named Georgia Tech, Topgolf and Avalon, and
 * called Acworth's depot "Cartersville Depot".
 */
import { geminiGenerate } from '@/lib/ai/gemini';
import type { IntentBucket } from '@/lib/poi/types';
import { VISION_MODEL, userPromptForPoi } from '@/lib/poi/vision-tagger';
import { extractJsonObject } from '@/lib/utils/extract-json';
import { mapLimit } from '@/lib/utils/map-limit';
import { STRONG_PICTURE_SCORE } from './picture-rule';
import { type TourDb, asJson } from './tour-steps/shared';

/** The wording below. A reading kept under another number is asked again. */
export const MORE_RULE = 1;

/** What of a place a frame shows. `other` when the model names none of these. */
export const PHOTO_PARTS = [
  'sign',
  'gate',
  'overview',
  'clubhouse',
  'pool',
  'courts',
  'playground',
  'field',
  'water',
  'trail',
  'grounds',
  'street',
  'homes',
  'exterior',
  'interior',
  'food',
  'event',
  'detail',
  'other',
] as const;
export type PhotoPart = (typeof PHOTO_PARTS)[number];

export interface PhotoMore {
  /** 1 off-putting … 5 worth a special trip; most photographs are 3. */
  appeal: number;
  part: PhotoPart;
  in_use: boolean;
  /** Of a photograph filed as a community's own: the other place it shows, or null. */
  elsewhere: { kind: string; name: string | null } | null;
  rule: number;
}

export const MORE_SYSTEM = `Label one photo. The POI context says where it was filed. It can be wrong.

APPEAL — "appeal", an integer 1–5. How much would this view make a stranger want to go there? Ignore technical quality; "score" says that. 1 off-putting, 2 little draw (even a sharp photo of a plain sign), 3 pleasant but typical (a tidy pool), 4 a distinct draw (a shaded pool overlooking a lake), 5 worth a special trip. Use the full range, mostly 2–4, with 3 most common and 5 rare.

PART — "part", ONE main view:
sign (an entrance monument or name sign is the subject) | gate | overview (the whole place from above or from afar) | clubhouse | pool | courts | playground | field (a ball field, a stadium) | water (lake, pond, river) | trail | grounds (a park lawn, a garden, a campus, woods) | street (a street of houses or shops) | homes (houses are the subject) | exterior (a school, restaurant or shop front) | interior (a room) | food (includes drinks) | event (game, show, fair, market) | detail | other
A clubhouse front is clubhouse, its lounge is interior, its pool even from above is pool. A gate with lettering is gate unless the sign is the subject. Players on courts still give courts unless the match is the subject.

IN_USE — "in_use", true only if people are visibly using the place, even far away — walking a trail, shopping, dining, working, playing, performing or watching. False for posing alone, unrelated passersby, or just pets, cars or set tables.

ELSEWHERE — "elsewhere". Return null unless assigned_bucket is "amenities". Then check whether the main subject is clearly a different place from the named residential community. Ignore background landmarks. Return null for the community itself or any doubt, especially about a pool, park or lake.
For a clearly different place, give its kind in a few words, even if unnamed, e.g. {"kind":"university campus","name":null}. Other examples include a town square, university tower, commercial golf entertainment venue, shopping street or municipal water tower. Give name only from lettering in the scene or a landmark you recognize with certainty, else null. Never guess from the filing label.

Return strict JSON only, no prose.
{
  "appeal": 3,
  "part": "exterior",
  "in_use": false,
  "elsewhere": null
}`;

/**
 * The model's answer as kept, or null when it was none. PURE.
 *
 * `own`: the photograph is filed as a community's own place. The model answers
 * `elsewhere` for a library and a coffee shop too, whatever the prompt says of
 * `assigned_bucket`; kept only where the question was meant.
 */
export function readMore(text: string, own: boolean): PhotoMore | null {
  let raw: unknown;
  try {
    raw = JSON.parse(extractJsonObject(text) ?? text.trim());
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const j = raw as Record<string, unknown>;
  if (typeof j.appeal !== 'number' || !Number.isFinite(j.appeal)) return null;
  const part = (PHOTO_PARTS as readonly string[]).includes(String(j.part))
    ? (j.part as PhotoPart)
    : 'other';
  const there = j.elsewhere as { kind?: unknown; name?: unknown } | null | undefined;
  const kind = typeof there?.kind === 'string' ? there.kind.trim().slice(0, 80) : '';
  const name = typeof there?.name === 'string' ? there.name.trim().slice(0, 120) : '';
  return {
    appeal: Math.max(1, Math.min(5, Math.round(j.appeal))),
    part,
    in_use: j.in_use === true,
    elsewhere: own && kind ? { kind, name: name || null } : null,
    rule: MORE_RULE,
  };
}

/** A photograph's second reading as stored with its first (`ai_tags.more`), by today's wording. PURE. */
export function moreOf(aiTags: unknown): PhotoMore | null {
  const more = (aiTags as { more?: PhotoMore } | null | undefined)?.more;
  return more && more.rule === MORE_RULE ? more : null;
}

/**
 * Read one photograph and keep the answer beside its first reading. The first
 * reading's own answers — usable, the score, the box — are not touched.
 */
export async function readPhotoMore(
  sb: TourDb,
  photoId: string,
): Promise<{ ok: boolean; error?: string; more?: PhotoMore }> {
  const { data: photo } = (await sb
    .from('poi_photos')
    .select('id, poi_id, storage_path, ai_tags')
    .eq('id', photoId)
    .maybeSingle()) as {
    data: { id: string; poi_id: string; storage_path: string; ai_tags: unknown } | null;
  };
  if (!photo) return { ok: false, error: 'photo_not_found' };
  const [{ data: poi }, { data: link }] = (await Promise.all([
    sb.from('pois').select('display_name, primary_type').eq('id', photo.poi_id).maybeSingle(),
    sb
      .from('community_pois')
      .select('intent_bucket')
      .eq('poi_id', photo.poi_id)
      .limit(1)
      .maybeSingle(),
  ])) as [
    { data: { display_name: string; primary_type: string | null } | null },
    { data: { intent_bucket: string | null } | null },
  ];
  const bucket = (link?.intent_bucket as IntentBucket | null) ?? null;
  const { data: blob } = await sb.storage.from('listing-photos').download(photo.storage_path);
  if (!blob) return { ok: false, error: 'download_failed' };
  const res = await geminiGenerate(
    VISION_MODEL,
    {
      systemInstruction: { parts: [{ text: MORE_SYSTEM }] },
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: Buffer.from(await blob.arrayBuffer()).toString('base64'),
              },
            },
            {
              text: userPromptForPoi({
                name: poi?.display_name ?? 'unknown',
                primary_type: poi?.primary_type ?? null,
                intent_bucket: bucket,
              }),
            },
          ],
        },
      ],
      generationConfig: { maxOutputTokens: 160 },
    },
    { label: 'tag more', retries: 3 },
  );
  if (!res.ok) return { ok: false, error: `gemini_${res.status}` };
  const more = readMore(res.text ?? '', bucket === 'amenities');
  if (!more) return { ok: false, error: 'parse_failed' };
  const { error } = await sb
    .from('poi_photos')
    .update({ ai_tags: asJson({ ...((photo.ai_tags as object | null) ?? {}), more }) })
    .eq('id', photoId);
  return error ? { ok: false, error: 'update_failed' } : { ok: true, more };
}

/**
 * The photographs of these places a film could show — not refused, read once,
 * scored as a strong picture — that have no second reading by today's wording.
 */
export async function unreadMore(sb: TourDb, poiIds: readonly string[]): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i < poiIds.length; i += 100) {
    const { data } = (await sb
      .from('poi_photos')
      .select('id, ai_tags')
      .in('poi_id', poiIds.slice(i, i + 100))
      .neq('status', 'rejected')
      .not('tagged_at', 'is', null)
      .gte('ai_score', STRONG_PICTURE_SCORE)) as {
      data: Array<{ id: string; ai_tags: unknown }> | null;
    };
    for (const r of data ?? []) if (!moreOf(r.ai_tags)) out.push(r.id);
  }
  return out;
}

/** Read them, eight at a time, until the clock runs out. */
export async function readMoreOf(
  sb: TourDb,
  photoIds: readonly string[],
  budgetMs: number = Number.POSITIVE_INFINITY,
): Promise<{ read: number; failed: number; unreached: number }> {
  const started = Date.now();
  let read = 0;
  let failed = 0;
  let tried = 0;
  await mapLimit([...photoIds], 8, async (id) => {
    if (Date.now() - started > budgetMs) return;
    tried += 1;
    const r = await readPhotoMore(sb, id);
    if (r.ok) read += 1;
    else failed += 1;
  });
  return { read, failed, unreached: photoIds.length - tried };
}
