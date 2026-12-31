/**
 * A user's photos and videos of a community (phase516).
 *
 *   POST /api/mobile/contributions
 *     body { rightsConfirmed: true, items, communityId?, cityId?, q?, creditName }
 *     → 200 { id, place: { name, city } | null, uploads } | 400 | 401 | 429 | 502 | 500
 *
 * Owner 2026-12-01: any user may — and is encouraged to — send material of a
 * community; it goes into Percho's own video of it and never becomes a
 * Spotlight (an agent's does). The user chooses whether their name is shown
 * (`creditName`, null for none).
 *
 * Which community: the one the app names (a search that settled on one),
 * else the one most of the located items were taken in, else none — the
 * search words are kept so the material can still be placed by hand.
 * A send from a city's Explore page names the city (`cityId`, phase646):
 * it is material of the city, so no community is guessed for it.
 *
 * Uploads go the way an agent's do (`agent/films/[id]/media`): each item is a
 * row and a signed target — a photo PUT into the private `agent-uploads`
 * bucket under `contributions/<id>/`, a video POSTed to a one-shot Cloudflare
 * Stream upload capped at five minutes. The bytes never pass through Vercel.
 * PATCH /api/mobile/contributions/<id> then marks which ones arrived.
 *
 * The session is checked before the service role is used. A soft cap of
 * `DAILY_CAP` sends per user per day stands against a runaway client.
 */

import { pickPlace } from '@/lib/agent-films/rules';
import { type MatchedPlace, matchPoint, mobileUser, unauthorized } from '@/lib/agent-films/server';
import { createBasicDirectUpload } from '@/lib/cloudflare/stream';
import { timed } from '@/lib/site-health/timed';
import { createServiceClient } from '@/lib/supabase/server';
import { type MediaItem, VIDEO_MAX_SECONDS } from '@/lib/zod/agent-films';
import { ContributionCreate } from '@/lib/zod/contributions';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

const DAILY_CAP = 10;

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/heic': 'heic',
  'image/webp': 'webp',
};

export const POST = timed('/api/mobile/contributions', 'POST', async function POST(req: Request) {
  const user = await mobileUser(req);
  if (!user) return unauthorized();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = ContributionCreate.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_input', issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const db = createServiceClient();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count: today } = await db
    .from('community_contributions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .gte('created_at', since);
  if ((today ?? 0) >= DAILY_CAP) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  const city = parsed.data.cityId ? await cityOf(parsed.data.cityId) : null;
  const place = city ? null : await placeOf(parsed.data);
  const { data: row, error } = await db
    .from('community_contributions')
    .insert({
      user_id: user.id,
      community_id: place?.id ?? null,
      // Only when named, so a send without a city never depends on the column.
      ...(city ? { city_id: city.id } : {}),
      q: parsed.data.q ?? null,
      credit_name: parsed.data.creditName,
    })
    .select('id')
    .single();
  if (error || !row) {
    console.error('[mobile/contributions] insert failed', error?.code);
    return NextResponse.json({ error: 'save_failed' }, { status: 500 });
  }

  const confirmedAt = new Date().toISOString();
  const uploads = [];
  for (const item of parsed.data.items) {
    try {
      uploads.push(await addOne(row.id, item, confirmedAt));
    } catch (err) {
      console.error('[mobile/contributions] could not prepare an upload', (err as Error).message);
      return NextResponse.json({ error: 'upload_provider_failed', uploads }, { status: 502 });
    }
  }

  return NextResponse.json({
    id: row.id,
    place: place
      ? { name: place.name, city: place.city }
      : city
        ? { name: city.name, city: null }
        : null,
    uploads,
  });
});

/** The city the app named, when it is one we hold. */
async function cityOf(id: string): Promise<{ id: string; name: string } | null> {
  const { data } = await createServiceClient()
    .from('cities')
    .select('id, name')
    .eq('id', id)
    .maybeSingle();
  return data;
}

/** The community the app named, else where most located items were taken. */
async function placeOf(body: ContributionCreate): Promise<MatchedPlace | null> {
  if (body.communityId) {
    const { data } = await createServiceClient()
      .from('communities')
      .select('id, name, city, state')
      .eq('id', body.communityId)
      .eq('status', 'active')
      .maybeSingle();
    if (data) return data;
  }
  const located = body.items.flatMap((i) =>
    i.lat != null && i.lng != null ? [{ lat: i.lat, lng: i.lng }] : [],
  );
  if (located.length === 0) return null;
  const matched = await Promise.all(located.map((p) => matchPoint(p.lat, p.lng)));
  const vote = pickPlace(matched.map((m) => ({ communityId: m?.id ?? null })));
  return (vote && matched.find((m) => m?.id === vote.communityId)) ?? null;
}

async function addOne(contributionId: string, item: MediaItem, confirmedAt: string) {
  const db = createServiceClient();
  const common = {
    contribution_id: contributionId,
    kind: item.kind,
    bytes: item.bytes,
    width: item.width ?? null,
    height: item.height ?? null,
    taken_at: item.takenAt ?? null,
    lat: item.lat ?? null,
    lng: item.lng ?? null,
    rights_confirmed_at: confirmedAt,
  };

  if (item.kind === 'photo') {
    const mediaId = crypto.randomUUID();
    const path = `contributions/${contributionId}/${mediaId}.${EXT[item.mime] ?? 'jpg'}`;
    const { data: signed, error: signErr } = await db.storage
      .from('agent-uploads')
      .createSignedUploadUrl(path);
    if (signErr || !signed) throw new Error(`sign failed: ${signErr?.message}`);
    const { error } = await db
      .from('community_contribution_media')
      .insert({ ...common, id: mediaId, storage_path: path });
    if (error) throw new Error(`insert failed: ${error.code}`);
    return {
      mediaId,
      kind: 'photo' as const,
      url: signed.signedUrl,
      method: 'PUT' as const,
      contentType: item.mime,
    };
  }

  const { uploadUrl, videoId } = await createBasicDirectUpload({
    maxDurationSeconds: VIDEO_MAX_SECONDS,
    meta: { name: `contribution ${contributionId}` },
  });
  const { data, error } = await db
    .from('community_contribution_media')
    .insert({ ...common, cf_video_id: videoId, duration_s: item.durationS })
    .select('id')
    .single();
  if (error || !data) throw new Error(`insert failed: ${error?.code}`);
  return {
    mediaId: data.id,
    kind: 'video' as const,
    url: uploadUrl,
    method: 'POST' as const,
    field: 'file',
  };
}
