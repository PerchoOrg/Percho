/**
 * Vision tagger for POI photos —  *
 * Given a poi_photos.id, downloads the JPEG from Supabase Storage, sends it to
 * Gemini 2.5 Flash vision (migrated from Claude Sonnet 4.5, 2026-08-08), and fills:
 *   ai_tags       jsonb   {description, primary_category, tags[], mood, usable,
 *                            reason, residential_scope}
 *   ai_score      numeric 0-1 (quality × relevance)
 *   ai_model      text
 *   tagged_at     timestamptz
 *   applicable_buckets text[]  — subset of {walkable, daily_drive, lifestyle, commute}
 *   subject_box   jsonb   the part of the photo a clip must keep on screen
 *                         (phase601 — asked in this call rather than one of its
 *                         own; see lib/poi/subject-box.ts). Never written over
 *                         a box a person drew.
 *   ai_tags.pins  map pins drawn over the photo, boxes 0-1000 (phase963.2) —
 *                 the enhance job paints them out; see lib/poi/map-pins.ts.
 *   ai_tags.text  words laid over the photo, boxes 0-1000 (phase971) — the
 *                 enhance job cuts or paints them out; lib/poi/overlay-text.ts.
 *
 * Called as fire-and-forget from lib/poi/community-actions.ts on photo approve.
 * Idempotent: if tagged_at is set we skip. Errors are logged but never thrown —
 * tagging failures should NEVER block user actions.
 *
 * Cost: ~$0.0001-0.0005 per photo (Gemini 2.5 Flash, ~1200px input). A full
 * listing refresh (~100 photos) is ~$0.02-0.05.
 */

import { geminiGenerate } from '@/lib/ai/gemini';
import { PIN_RULES, pinsFromModel } from '@/lib/poi/map-pins';
import { TEXT_RULES, textFromModel } from '@/lib/poi/overlay-text';
import { SUBJECT_RULES, boxFromModel, kindFromModel } from '@/lib/poi/subject-box';
import { INTENT_BUCKETS, type IntentBucket } from '@/lib/poi/types';
import { createServiceClient } from '@/lib/supabase/server';
import { extractJsonObject } from '@/lib/utils/extract-json';

const VISION_MODEL = process.env.GEMINI_VISION_MODEL ?? 'gemini-3.1-flash-lite';
const POI_PHOTO_BUCKET = 'listing-photos';

const PHOTO_CATEGORIES = [
  'storefront',
  'interior',
  'food',
  'landscape',
  'aerial',
  'people',
  'signage',
  'other',
] as const;
export type PhotoCategory = (typeof PHOTO_CATEGORIES)[number];

/**
 * How much of the frame is somebody's house.
 *
 * A community film is about the community — the pool, the clubhouse, the
 * streets, the gate. It is NOT a listing, and a builder's website does not
 * make that distinction: Bellmoore Park's "community site" is one page on The
 * Providence Group's corporate site, and the crawl came back with 92 interior
 * photos of two specific houses for sale (2026-08-23).
 *
 * The owner's rule, exactly: "it is ok to have photos for multiple houses to
 * give a vibe but not single one even inside designs". So the distinction that
 * matters is not house / not-house — it is ONE house, which is a listing
 * photo, versus SEVERAL, which is a streetscape and reads as neighbourhood.
 *
 * `none` for everything that is not residential, which is most of what this
 * tagger ever sees.
 */
const RESIDENTIAL_SCOPES = ['none', 'single_home', 'multiple_homes', 'home_interior'] as const;
export type ResidentialScope = (typeof RESIDENTIAL_SCOPES)[number];

export type PhotoAiTags = {
  description: string;
  primary_category: PhotoCategory;
  tags: string[];
  mood: string | null;
  usable: boolean;
  reason: string | null;
  residential_scope: ResidentialScope;
  /** Map pins drawn over the photo, [ymin, xmin, ymax, xmax] 0-1000. */
  pins: number[][];
  /** Words laid over the photo, [ymin, xmin, ymax, xmax] 0-1000. */
  text: number[][];
};

// ─── prompt ────────────────────────────────────────────────────────────────

// The PEOPLE rule below is the owner's of 2026-12-19 (phase1063.19). Until
// then any identifiable child, and any clear adult face, made a photo
// unusable; shown what that had rejected he took back a splash pad full of
// children, a bluegrass band on its stage and a library's children's room:
// 「有单独一个小孩正面特写不能用 但是有很多小孩 或者背面 或者看不太清楚 以整体为背景的
// 完全可以用」. The adult portrait staying out is my reading, not his word.
export const SYSTEM = `You are labeling a single photo of a real-world point of interest (a school, restaurant, park, store, etc.) for a real estate video pipeline.

Your job is to decide:
1. What the photo actually shows (short factual description).
2. Its primary_category — the ONE tag that best describes the frame.
3. Which buyer-question buckets the photo would strengthen if a buyer asked "what's it like to live here?".
4. Whether the photo is usable at all (see PEOPLE below; also blurry,
   obstructed, or a readable license plate → usable=false).
5. residential_scope — how much of the frame is somebody's home. See below.

PEOPLE — read this carefully, it is the rule most often got wrong.
A community is people. A pool with nobody in it, a park with nobody walking,
a cafe with nobody sitting reads as a brochure for an empty place, and a buyer
notices. Residents going about their day are the point of the footage, not a
defect in it. So:

- USABLE: people in the place, doing what people do there — and this is a
  plus, not a problem; do not lower the score for it. A family walking a
  trail, swimmers in a pool, customers at tables, shoppers in an aisle. A band
  on its stage, a team on its field, a marching band in a parade, the crowd at
  a game or a show. Children at play as part of the scene: several of them in
  a splash pad or on a playground, a child seen from behind or at a distance,
  a face too small or too turned to make out. The picture is of the place and
  the people are what is going on in it.
- NOT USABLE: the picture is OF a person, not of the place. One or two people
  posing for the camera and filling the frame — a portrait, a selfie, a
  speaker at a lectern — and, above all, ONE CHILD facing the camera up
  close. Say so in "reason".
  The test is whether the person is the subject, not whether a face can be
  seen.

BUCKETS (a photo can strengthen 0, 1, or many):
- schools         : school campuses, buildings, entrances, and the school in
                    use — a band, a game, a hall full for a concert. One pupil
                    posed for the camera is a portrait, as anywhere.
- dining          : restaurants, cafes, bakeries — food + interior + storefront
- nightlife       : bars, clubs, movie theaters, evening/night ambience
- shopping        : malls, department stores, boutiques, retail interiors
- outdoor         : parks, trails, greenspace, water, tourist attractions
- fitness         : gyms, yoga studios, spa, wellness spaces
- kids            : amusement parks, aquariums, zoos, libraries, kid-friendly venues
- asian_community : Asian supermarkets, Asian restaurants, cultural anchors
- daily_errands   : grocery stores, pharmacies, supermarkets — errand-run locations
- faith           : churches, mosques, synagogues, temples — sanctuary or exterior
- work_hubs       : coworking, office parks, business complexes
- healthcare      : hospitals, clinics, medical buildings (usually info-card only)
- pets            : vets, pet stores, dog parks, pet-friendly spaces
- transit         : train / subway stations, highways, airport, transit infrastructure

Set applicable_buckets = [] if the photo doesn't strengthen any bucket (e.g. a menu closeup, a generic wall).

RESIDENTIAL_SCOPE — judge the SUBJECT of the frame, not the background:
- none          : not about a home. A pool, clubhouse, gym, tennis court, park,
                  playground, lake, gate or entry monument, shop, school. A
                  street of trees with houses incidentally behind them is
                  "none" if the street is the subject. THIS IS THE DEFAULT.
- multiple_homes: several houses read as a neighbourhood — a streetscape, a row
                  of facades, an aerial over rooftops, a cul-de-sac. The point
                  is the place, not any one address.
- single_home   : ONE house is the subject. An exterior portrait of a single
                  facade, a driveway-and-garage shot, an architectural
                  rendering of one home, a floor plan or a site/plot map.
                  A builder's model home or sales office / information
                  center that is itself a house is single_home too —
                  balloons and a sales sign do not make it a clubhouse.
- home_interior : inside a house — kitchen, bathroom, bedroom, living room,
                  closet, staircase, a model-home vignette, a finishes or
                  cabinetry close-up. Whether it is styled or occupied does not
                  matter.

CATEGORIES:
- storefront  : exterior facade / signage from outside
- interior   : inside a business
- food       : plated dishes, close-up food, drinks
- landscape  : parks, greenery, water, nature
- aerial     : drone / overhead
- people     : humans as the SUBJECT of the frame. Rare, and usable=false —
               a place with people in it is not this category, it is whatever
               the place is (landscape, interior, storefront).
- signage    : text-heavy, sign as subject
- other      : anything else

QUALITY / RELEVANCE SCORE 0.0-1.0:
- 0.9-1.0: bright, sharp, wide framing, obvious subject. A place shown in use —
  people enjoying it, incidentally — belongs here too.
- 0.6-0.8: usable but flawed (some blur, weird crop, unremarkable)
- 0.3-0.5: technically OK but boring or off-topic
- 0.0-0.2: unusable (dark, blurry, obstructed)

SUBJECT BOX:
${SUBJECT_RULES}

PINS:
${PIN_RULES}

TEXT:
${TEXT_RULES}

Return STRICT JSON only, no prose:
{
  "description": "storefront of Publix at dusk, warm interior glow",
  "primary_category": "storefront",
  "tags": ["night", "grocery", "warm-light"],
  "mood": "inviting" | null,
  "usable": true,
  "reason": null,
  "residential_scope": "none",
  "applicable_buckets": ["dining"],
  "score": 0.85,
  "subject_box": [392, 610, 910, 955],
  "subject_kind": "text",
  "pins": [],
  "text": []
}`;

function userPromptForPoi(poi: {
  name: string;
  primary_type: string | null;
  intent_bucket: IntentBucket | null;
}): string {
  return `POI context — name: "${poi.name}", google_type: "${poi.primary_type ?? 'unknown'}", assigned_bucket: "${poi.intent_bucket ?? 'unknown'}".

Label this photo per the schema above.`;
}

// ─── vision call ───────────────────────────────────────────────────────────

async function callVision(opts: {
  imageBase64: string;
  mediaType: string;
  userPrompt: string;
}): Promise<string> {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY not set');

  const res = await geminiGenerate(
    VISION_MODEL,
    {
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: opts.mediaType, data: opts.imageBase64 } },
            { text: opts.userPrompt },
          ],
        },
      ],
      generationConfig: { maxOutputTokens: 512 },
    },
    // Tag runs eight photos at a time (phase524), so a per-minute limit is
    // reachable: back off and retry a 429/503 instead of failing the photo.
    // tagPoiPhoto already reports a throw as `{ ok: false }` and moves on.
    { label: 'tag', retries: 3 },
  );
  if (!res.ok) throw new Error(`Gemini vision ${res.status}: ${res.body}`);
  if (!res.text) throw new Error('Gemini vision returned no text');
  return res.text;
}

// ─── main entry ────────────────────────────────────────────────────────────

/**
 * Tag one photo. Idempotent (skips if already tagged). Non-throwing —
 * errors are logged so this can be called fire-and-forget from server actions.
 */
export async function tagPoiPhoto(
  poiPhotoId: string,
  /** Tag a photo tagged before: one never asked for its words (`needsWordsAsked`). */
  opts: { again?: boolean } = {},
): Promise<{
  ok: boolean;
  skipped?: 'already_tagged' | 'no_key';
  error?: string;
}> {
  if (!process.env.GEMINI_API_KEY) {
    return { ok: false, skipped: 'no_key' };
  }

  const admin = createServiceClient();

  const { data: photo, error: photoErr } = await admin
    .from('poi_photos')
    .select('id, poi_id, storage_path, tagged_at')
    .eq('id', poiPhotoId)
    .maybeSingle();
  if (photoErr || !photo) {
    console.error(`[vision-tagger] photo ${poiPhotoId} not found:`, photoErr);
    return { ok: false, error: 'photo_not_found' };
  }
  if (photo.tagged_at && !opts.again) {
    return { ok: true, skipped: 'already_tagged' };
  }

  // Look up POI context — we send POI name/type to help the model disambiguate
  // (a photo of pasta could be "food" from a restaurant → lifestyle, but from
  // a grocery deli counter → daily_drive).
  const { data: poi } = await admin
    .from('pois')
    .select('id, display_name, primary_type')
    .eq('id', photo.poi_id)
    .maybeSingle();

  // Look up any community_pois row for bucket hint (any community works — pois
  // are global, and bucket is a distance thing that hints at "walkable place
  // vs highway thing"). switched from listing_pois → community_pois
  // when listing-level POI pipeline was retired.
  const { data: lp } = await admin
    .from('community_pois')
    .select('intent_bucket')
    .eq('poi_id', photo.poi_id)
    .limit(1)
    .maybeSingle();

  // Download the JPEG from Storage as base64.
  const { data: blob, error: dlErr } = await admin.storage
    .from(POI_PHOTO_BUCKET)
    .download(photo.storage_path);
  if (dlErr || !blob) {
    console.error(`[vision-tagger] storage download ${photo.storage_path} failed:`, dlErr);
    return { ok: false, error: 'download_failed' };
  }
  const buffer = Buffer.from(await blob.arrayBuffer());
  const imageBase64 = buffer.toString('base64');

  // Call the model.
  let raw: string;
  try {
    raw = await callVision({
      imageBase64,
      mediaType: 'image/jpeg',
      userPrompt: userPromptForPoi({
        name: poi?.display_name ?? 'unknown',
        primary_type: poi?.primary_type ?? null,
        intent_bucket: (lp?.intent_bucket as IntentBucket | null) ?? null,
      }),
    });
  } catch (err) {
    console.error(`[vision-tagger] gemini call failed for ${poiPhotoId}:`, err);
    return { ok: false, error: 'gemini_error' };
  }

  // Parse JSON — tolerant of fences / trailing chatter (same helper the
  // listing-copy path uses).
  const jsonStr = extractJsonObject(raw) ?? raw.trim();
  let parsed: {
    description?: string;
    primary_category?: string;
    tags?: unknown;
    mood?: string | null;
    usable?: boolean;
    reason?: string | null;
    residential_scope?: string;
    applicable_buckets?: unknown;
    score?: number;
    subject_box?: unknown;
    subject_kind?: unknown;
    pins?: unknown;
    text?: unknown;
  };
  try {
    parsed = JSON.parse(jsonStr);
  } catch (_err) {
    console.error(`[vision-tagger] JSON parse failed for ${poiPhotoId}; raw=`, raw.slice(0, 300));
    return { ok: false, error: 'parse_failed' };
  }

  // Coerce + validate.
  const cat = (PHOTO_CATEGORIES as readonly string[]).includes(parsed.primary_category ?? '')
    ? (parsed.primary_category as PhotoCategory)
    : 'other';
  const applicable = Array.isArray(parsed.applicable_buckets)
    ? (parsed.applicable_buckets as unknown[]).filter((b): b is IntentBucket =>
        (INTENT_BUCKETS as readonly string[]).includes(b as string),
      )
    : [];
  const tagsList = Array.isArray(parsed.tags)
    ? (parsed.tags as unknown[]).filter((t): t is string => typeof t === 'string').slice(0, 8)
    : [];
  // Defaults to 'none' — the value that changes nothing. A model that omits the
  // field, or a photo tagged before it existed, must not start being rejected
  // as a listing photo on the strength of a missing key.
  const scope = (RESIDENTIAL_SCOPES as readonly string[]).includes(parsed.residential_scope ?? '')
    ? (parsed.residential_scope as ResidentialScope)
    : 'none';
  const scoreRaw = typeof parsed.score === 'number' ? parsed.score : 0.5;
  const score = Math.max(0, Math.min(1, scoreRaw));

  const aiTags: PhotoAiTags = {
    description: typeof parsed.description === 'string' ? parsed.description.slice(0, 500) : '',
    primary_category: cat,
    tags: tagsList,
    mood: typeof parsed.mood === 'string' ? parsed.mood : null,
    usable: parsed.usable !== false,
    reason: typeof parsed.reason === 'string' ? parsed.reason : null,
    residential_scope: scope,
    pins: pinsFromModel(parsed.pins),
    text: textFromModel(parsed.text),
  };

  const { error: updErr } = await admin
    .from('poi_photos')
    .update({
      ai_tags: aiTags,
      ai_score: score,
      ai_model: VISION_MODEL,
      tagged_at: new Date().toISOString(),
      applicable_buckets: applicable,
    })
    .eq('id', poiPhotoId);

  if (updErr) {
    console.error(`[vision-tagger] update failed for ${poiPhotoId}:`, updErr);
    return { ok: false, error: 'update_failed' };
  }
  // The subject, from the same answer. A separate write so that a box a
  // person drew before the tag ran is left alone; losing this one costs the
  // photo its box, not its tags.
  const box = boxFromModel(parsed.subject_box);
  const { error: boxErr } = await admin
    .from('poi_photos')
    .update({
      subject_box: box,
      subject_box_kind: box ? kindFromModel(parsed.subject_kind) : null,
      subject_box_model: VISION_MODEL,
      subject_box_source: 'ai',
      subject_box_at: new Date().toISOString(),
    })
    .eq('id', poiPhotoId)
    .or('subject_box_source.is.null,subject_box_source.neq.manual')
    .is('subject_box_by', null);
  if (boxErr) console.warn(`[vision-tagger] subject box not saved for ${poiPhotoId}:`, boxErr);
  return { ok: true };
}
