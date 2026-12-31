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
 *   ai_tags.signed the photographer's name or another firm's mark on it
 *                 (phase1594): the photo is refused for every film and page.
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
import {
  SIGNED_REFUSAL,
  SIGNED_RULES,
  TEXT_RULES,
  signedFromModel,
  textFromModel,
} from '@/lib/poi/overlay-text';
import { PICTURE_RULE } from '@/lib/poi/picture-rule';
import { SUBJECT_RULES, boxFromModel, kindFromModel } from '@/lib/poi/subject-box';
import { INTENT_BUCKETS, type IntentBucket } from '@/lib/poi/types';
import { createServiceClient } from '@/lib/supabase/server';
import { extractJsonObject } from '@/lib/utils/extract-json';

export const VISION_MODEL = process.env.GEMINI_VISION_MODEL ?? 'gemini-3.1-flash-lite';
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
  /** The name or mark somebody put on it; absent before phase1594. */
  signed?: string | null;
  /** The PICTURE rule `usable` was judged by (`picture-rule.ts`); absent before phase1066. */
  picture_rule?: number;
};

// ─── prompt ────────────────────────────────────────────────────────────────

// The PICTURE rule below is the owner's, read off his own hand review
// (phase1066, 2026-12-19): 202 photos the old rules had rejected, sampled by
// reason, of which he kept 60 — 「不要死板 要灵活 要有特色 允许不一样」. He keeps
// or leaves a picture for what it is, never for its class: 14 of 30 interiors,
// 7 of 24 plates, 11 of 54 with people in them, 3 of 9 with a dog, none of 30
// logos, flyers and plans. `scripts/admin/photo-taste-eval.ts` runs this prompt
// against those labels; change the prompt only with that number in hand.
//
// It replaces the PEOPLE rule of phase1063.19 (a band on its stage and a class
// in a gym usable — he left both out here) and, before that, the August rule
// that any identifiable child or clear adult face was unusable.
export const SYSTEM = `You are labeling a single photo of a real-world point of interest (a school, restaurant, park, store, etc.) for a real estate video pipeline.

Your job is to decide:
1. What the photo actually shows (short factual description).
2. Its primary_category — the ONE tag that best describes the frame.
3. Which buyer-question buckets the photo would strengthen if a buyer asked "what's it like to live here?".
4. Whether the photo is usable — whether it is a PICTURE WORTH SHOWING (below).
5. residential_scope — how much of the frame is somebody's home. See below.

A PICTURE WORTH SHOWING — read this carefully, it decides "usable".
The film is a minute of what it is like to live near this place. Ask what a
film editor would ask: does this frame make someone feel they are there, and
want to be? Judge the picture in front of you — its light, its framing, what
it shows of the place — and never its kind. The inside of a shop, a plate of
food, a room with people in it are all welcome when the picture is good, and
all useless when it is not. There is no list of allowed subjects.

USABLE — a picture of the place:
- A view with room in it: wide or well framed, bright or deliberately lit,
  sharp, with colour. The room of a cafe with its counter and tables, a
  library's reading room, bowling lanes, a club lounge with its fireplace, a
  pool hall under its roof, a gym floor, a produce hall, a food court at
  lunch, a porch with its rocking chairs, a pavilion, a wide field under a
  big sky.
- Food and drink photographed with care — lit, composed, on the restaurant's
  own plate or board, a pizza from the oven, latte art being poured, the
  pastry counter. A picture that makes one hungry.
- The place in use, with the people as part of it: small in the frame, at a
  distance, from behind, on the move — a couple walking by a lake, players on
  a far court, a playground with children on it seen from across the lawn, a
  family on a trail from behind, a child on a sled far off on a hill. This is
  a plus; a place with nobody in it reads as a brochure.
- A dog that happens to be in a landscape — wading in the creek, small on the
  trail — when the picture is of the creek or the trail.

NOT USABLE — say which in "reason":
- A snapshot, not a picture: dim, cluttered, cramped, tilted, a narrow phone
  photo of nothing in particular. A plate photographed from one's seat under
  bad light, half-eaten food, a takeout box or paper bag, a cup held up in an
  aisle. One shelf, one product, a display case, a service counter, a
  corridor, a corner of a classroom, a blank wall or texture.
- An advertisement or stock shot: a chain's studio promo of its meal, a
  delivery app's watermark, a staged stock photo of a smiling family.
- A private event's set-up rather than the place: balloons and a party table,
  a DJ's rig, a room dressed for a shower or a wedding reception.
- A picture OF a person, not of the place: a portrait, a selfie, staff posing,
  a posed group or team, a speaker, one athlete or performer filling the
  frame, a class or a band close enough that the people are the picture,
  someone walking through the frame close to the camera and facing it. And
  any CHILD whose face can be read at close or middle distance — one child
  alone, pupils at a school event, children close up at play. The test: cover
  the people with your hand — is there still a picture of the place?
- An animal as the subject: a dog or cat close up, pets at play filling the
  frame.
- Not a photograph of a place at all: a logo, a flyer, a poster, a menu, a
  map, a site plan, an architect's rendering, a screenshot, a document, a
  score or award graphic.
- A place not fit to show: a building site, framing, bare dirt, a "keep out"
  barrier, a wreck; a view through a car window; an empty car park; a
  readable licence plate.
A low resolution alone is NOT a reason — the film sharpens what it uses.

BE SELECTIVE where it is easy to be generous. Of photos taken INSIDE a
business, of FOOD, and of scenes WITH PEOPLE OR PETS in them, the owner keeps
about one in three. Most are a customer's phone photo, and a customer's phone
photo is usually a snapshot:
- Food is usable when ONE thing is the hero and it looks good enough to
  order: a pizza filling the frame, a steak on its plate, a slice of cake, a
  sandwich on its board, latte art, a house drink with the cafe behind it, a
  counter of pastries. It is NOT usable as an everyday tray of this and that
  — a combo plate with sides and sauce cups, a basket on checked paper, a
  takeout box, tacos and fries, a cocktail on the bar, a busy tablecloth —
  or when it is cropped oddly, cluttered or badly lit.
- An ordinary aisle or sales floor — supermarket shelves, a chain gym's rows
  of machines, a mall shop's displays, a bakery case, a bar's bottles in the
  dark, an office reception — is NOT usable. Usable interiors are rooms one
  would walk into to look at: generous, bright, with a character of their own.
- A person near the camera — walking past, standing on a bridge, working a
  stall, waiting at a door, skating by — makes the picture theirs: NOT usable.
  Usable people are far enough off to be figures in the scene.
- A dog near the camera, or dogs as what the picture is about, even in a dog
  park: NOT usable. A dog park's gate and signs are a sign, not a picture.
But the place doing what it is FOR is usable, people and all, when they are
busy with it and not with the camera: the show on an amphitheatre's stage
seen with its stage and lights, horses being groomed at the stables, friends
at the bar of a sports lounge, a class under way in a bright studio seen
from the side or behind (NOT a class lined up facing the camera), the hot
line at a cafeteria, a pair of cocktails on the bar. Performers are the place
in use too, even close: a band or an orchestra on its stage, a marching band
on its field — the stage, the lights and the instruments are the place. A
bright classroom or a library room with character is a room like any other.
But a child whose face can be read, close and at the middle of a scene (a boy
helping saddle a horse), and swimmers filling the foreground of a pool, make
the picture theirs. A glass display case of
cakes or ice cream is still only a case; one small child alone in the middle
of the frame is still that child's picture.
A photograph that is not upright — turned on its side or upside down, the
ground running up the frame, buildings and flagpoles lying sideways — is NOT
usable, whatever it shows.
For everything else — a park, a trail, a lake, a street, a school from
outside, a pool, a clubhouse, a storefront, an aerial — a plain honest view
IS usable, with a lower score. Do not turn these away for being ordinary.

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

SIGNED:
${SIGNED_RULES}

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
  "text": [],
  "signed": null
}`;

export function userPromptForPoi(poi: {
  name: string;
  primary_type: string | null;
  intent_bucket: IntentBucket | null;
}): string {
  return `POI context — name: "${poi.name}", google_type: "${poi.primary_type ?? 'unknown'}", assigned_bucket: "${poi.intent_bucket ?? 'unknown'}".

Label this photo per the schema above.`;
}

// ─── vision call ───────────────────────────────────────────────────────────

export async function callVision(opts: {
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
  skipped?: 'already_tagged' | 'no_key' | 'competitor_mark';
  error?: string;
}> {
  if (!process.env.GEMINI_API_KEY) {
    return { ok: false, skipped: 'no_key' };
  }

  const admin = createServiceClient();

  const { data: photo, error: photoErr } = await admin
    .from('poi_photos')
    .select('id, poi_id, source, storage_path, tagged_at')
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
  // Homes.com's mark in its corner: refused for every film and page, and not
  // asked about (phase1570). An upload is its uploader's to show.
  if (photo.source !== 'agent_upload') {
    const { hasStampMark } = await import('./stamp-mark');
    if (await hasStampMark(buffer)) {
      const { refuseStamped } = await import('./stamped-photos');
      await refuseStamped(admin, [photo.id]);
      return { ok: true, skipped: 'competitor_mark' };
    }
  }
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
    signed?: unknown;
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

  const signed = signedFromModel(parsed.signed, poi?.display_name ?? null);

  const aiTags: PhotoAiTags = {
    description: typeof parsed.description === 'string' ? parsed.description.slice(0, 500) : '',
    primary_category: cat,
    tags: tagsList,
    mood: typeof parsed.mood === 'string' ? parsed.mood : null,
    usable: parsed.usable !== false,
    reason: typeof parsed.reason === 'string' ? parsed.reason : null,
    residential_scope: scope,
    pins: pinsFromModel(parsed.pins),
    // A name is never painted out, and these boxes are what the enhance job paints.
    text: signed ? [] : textFromModel(parsed.text),
    signed,
    picture_rule: PICTURE_RULE,
  };

  const { error: updErr } = await admin
    .from('poi_photos')
    .update({
      ai_tags: aiTags,
      ai_score: score,
      ai_model: VISION_MODEL,
      tagged_at: new Date().toISOString(),
      applicable_buckets: applicable,
      // Refused for every film and page. An upload is its uploader's to show.
      ...(signed && photo.source !== 'agent_upload'
        ? {
            status: 'rejected',
            rejection_reason: SIGNED_REFUSAL,
            reviewed_at: new Date().toISOString(),
          }
        : {}),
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
