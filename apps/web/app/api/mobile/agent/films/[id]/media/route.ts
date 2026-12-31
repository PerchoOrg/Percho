/**
 * Add material to a film (phase426).
 *
 *   POST /api/mobile/agent/films/<id>/media
 *     body { rightsConfirmed: true, items: [{ kind, bytes, ..., takenAt?, lat?, lng? }] }
 *     → 200 { uploads: [{ mediaId, kind, url, method, field? }] } | 400 | 401 | 403 | 404 | 409 | 500
 *   PATCH /api/mobile/agent/films/<id>/media  body { mediaIds } → 200 { uploaded }
 *
 * POST writes one row per item and hands back where its bytes go: a photo is
 * PUT to a signed URL in the private `agent-uploads` bucket; a video is
 * POSTed as multipart (`field`) to a one-shot Cloudflare Stream upload,
 * capped at five minutes (CLAUDE.md §7). The phone uploads straight there —
 * the bytes never pass through Vercel. PATCH is the phone saying which
 * uploads finished; only those count towards the film.
 *
 * Location and time come from the phone's photo library. They decide
 * whether an item was taken inside the film's community.
 */
import { MAX_ITEMS, isInside } from '@/lib/agent-films/rules';
import { actingAgentId, matchPoint, requireAgent } from '@/lib/agent-films/server';
import { createBasicDirectUpload } from '@/lib/cloudflare/stream';
import { timed } from '@/lib/site-health/timed';
import { createServiceClient } from '@/lib/supabase/server';
import { MediaAdd, type MediaItem, MediaUploaded, VIDEO_MAX_SECONDS } from '@/lib/zod/agent-films';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/heic': 'heic',
  'image/webp': 'webp',
};

async function ownDraft(agentId: string, filmId: string) {
  const { data } = await createServiceClient()
    .from('agent_films')
    .select('id,status,community_id,communities(lat,lng)')
    .eq('id', filmId)
    .eq('agent_id', agentId)
    .maybeSingle();
  return data;
}

export const POST = timed(
  '/api/mobile/agent/films/[id]/media',
  'POST',
  async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { id } = await ctx.params;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
    }
    const parsed = MediaAdd.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'invalid_input', issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const film = await ownDraft(await actingAgentId(auth.agent, id), id);
    if (!film) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    // Material can be added in any state (phase439): to a draft, to one being
    // made (it goes into the cut), to a live one (the next cut uses it), and to
    // one that needs changes — that is the fix.

    const db = createServiceClient();
    const { count } = await db
      .from('agent_film_media')
      .select('id', { count: 'exact', head: true })
      .eq('film_id', id)
      .neq('status', 'uploading');
    if ((count ?? 0) + parsed.data.items.length > MAX_ITEMS) {
      return NextResponse.json({ error: 'too_many_items', max: MAX_ITEMS }, { status: 400 });
    }

    const point =
      film.communities?.lat != null && film.communities?.lng != null
        ? { lat: film.communities.lat, lng: film.communities.lng }
        : null;
    const confirmedAt = new Date().toISOString();

    const uploads = [];
    for (const item of parsed.data.items) {
      const located =
        item.lat != null && item.lng != null ? { lat: item.lat, lng: item.lng } : null;
      const matched = located ? await matchPoint(located.lat, located.lng) : null;
      const inside = isInside({
        matchedCommunityId: matched?.id ?? null,
        filmCommunityId: film.community_id,
        item: located,
        communityPoint: point,
      });
      try {
        uploads.push(await addOne(id, item, located, inside, confirmedAt));
      } catch (err) {
        console.error('[mobile/agent/media] could not prepare an upload', (err as Error).message);
        return NextResponse.json({ error: 'upload_provider_failed', uploads }, { status: 502 });
      }
    }
    return NextResponse.json({ uploads });
  },
);

async function addOne(
  filmId: string,
  item: MediaItem,
  located: { lat: number; lng: number } | null,
  inside: boolean,
  confirmedAt: string,
) {
  const db = createServiceClient();
  const common = {
    film_id: filmId,
    kind: item.kind,
    bytes: item.bytes,
    width: item.width ?? null,
    height: item.height ?? null,
    taken_at: item.takenAt ?? null,
    lat: located?.lat ?? null,
    lng: located?.lng ?? null,
    in_community: inside,
    rights_confirmed_at: confirmedAt,
  };

  if (item.kind === 'photo') {
    const mediaId = crypto.randomUUID();
    const path = `${filmId}/${mediaId}.${EXT[item.mime] ?? 'jpg'}`;
    const { data: signed, error: signErr } = await db.storage
      .from('agent-uploads')
      .createSignedUploadUrl(path);
    if (signErr || !signed) throw new Error(`sign failed: ${signErr?.message}`);
    const { error } = await db
      .from('agent_film_media')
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
    meta: { name: `agent-film ${filmId}` },
  });
  const { data, error } = await db
    .from('agent_film_media')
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

export const PATCH = timed(
  '/api/mobile/agent/films/[id]/media',
  'PATCH',
  async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { id } = await ctx.params;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
    }
    const parsed = MediaUploaded.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });

    const film = await ownDraft(await actingAgentId(auth.agent, id), id);
    if (!film) return NextResponse.json({ error: 'not_found' }, { status: 404 });

    const { data, error } = await createServiceClient()
      .from('agent_film_media')
      .update({ status: 'uploaded' })
      .eq('film_id', id)
      .eq('status', 'uploading')
      .in('id', parsed.data.mediaIds)
      .select('id');
    if (error) return NextResponse.json({ error: 'save_failed' }, { status: 500 });
    return NextResponse.json({ uploaded: (data ?? []).length });
  },
);
