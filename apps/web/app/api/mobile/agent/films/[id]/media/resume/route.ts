/**
 * Pick up uploads the phone did not finish (phase653).
 *
 *   POST /api/mobile/agent/films/<id>/media/resume  body { mediaIds }
 *     → 200 { arrived: [mediaId], uploads: [{ mediaId, kind, url, method, … }] }
 *       | 400 | 401 | 403 | 404 | 502
 *
 * An app closed mid-upload leaves rows at `uploading` and targets that have
 * expired. For each row the phone still holds a file for: if the file did
 * arrive (iOS finishes a background transfer without the app, and nothing
 * was there to say so) the row is marked `uploaded`; otherwise a fresh
 * target is handed back — the same storage path for a photo, a new one-shot
 * Stream upload for a video. The Stream target nothing was sent to is left
 * as it is: it holds no file.
 */
import { actingAgentId, requireAgent } from '@/lib/agent-films/server';
import { createBasicDirectUpload, uploadArrived, videoState } from '@/lib/cloudflare/stream';
import { timed } from '@/lib/site-health/timed';
import { createServiceClient } from '@/lib/supabase/server';
import { MediaUploaded, VIDEO_MAX_SECONDS } from '@/lib/zod/agent-films';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

const MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  heic: 'image/heic',
  webp: 'image/webp',
};

export const POST = timed(
  '/api/mobile/agent/films/[id]/media/resume',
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
    const parsed = MediaUploaded.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });

    const db = createServiceClient();
    const { data: film } = await db
      .from('agent_films')
      .select('id')
      .eq('id', id)
      .eq('agent_id', await actingAgentId(auth.agent, id))
      .maybeSingle();
    if (!film) return NextResponse.json({ error: 'not_found' }, { status: 404 });

    const { data: rows, error } = await db
      .from('agent_film_media')
      .select('id,kind,status,storage_path,cf_video_id')
      .eq('film_id', id)
      .in('id', parsed.data.mediaIds);
    if (error) return NextResponse.json({ error: 'read_failed' }, { status: 500 });

    // Marked already (the app was closed after the last file, before it knew).
    const arrived = (rows ?? []).filter((r) => r.status !== 'uploading').map((r) => r.id);
    const landed: string[] = [];
    const uploads = [];
    try {
      for (const row of (rows ?? []).filter((r) => r.status === 'uploading')) {
        if (row.kind === 'photo' && row.storage_path) {
          const name = row.storage_path.split('/').pop() ?? '';
          const { data: found } = await db.storage.from('agent-uploads').list(id, { search: name });
          if (found?.some((f) => f.name === name)) {
            landed.push(row.id);
            continue;
          }
          const { data: signed, error: signErr } = await db.storage
            .from('agent-uploads')
            .createSignedUploadUrl(row.storage_path, { upsert: true });
          if (signErr || !signed) throw new Error(`sign failed: ${signErr?.message}`);
          uploads.push({
            mediaId: row.id,
            kind: 'photo' as const,
            url: signed.signedUrl,
            method: 'PUT' as const,
            contentType: MIME[name.split('.').pop() ?? ''] ?? 'image/jpeg',
          });
        } else if (row.kind === 'video') {
          if (row.cf_video_id && uploadArrived(await videoState(row.cf_video_id))) {
            landed.push(row.id);
            continue;
          }
          const { uploadUrl, videoId } = await createBasicDirectUpload({
            maxDurationSeconds: VIDEO_MAX_SECONDS,
            meta: { name: `agent-film ${id}` },
          });
          const { error: saveErr } = await db
            .from('agent_film_media')
            .update({ cf_video_id: videoId })
            .eq('id', row.id);
          if (saveErr) throw new Error(`update failed: ${saveErr.code}`);
          uploads.push({
            mediaId: row.id,
            kind: 'video' as const,
            url: uploadUrl,
            method: 'POST' as const,
            field: 'file',
          });
        }
      }
    } catch (err) {
      console.error(
        '[mobile/agent/media/resume] could not prepare an upload',
        (err as Error).message,
      );
      return NextResponse.json({ error: 'upload_provider_failed' }, { status: 502 });
    }

    if (landed.length > 0) {
      await db
        .from('agent_film_media')
        .update({ status: 'uploaded' })
        .eq('film_id', id)
        .eq('status', 'uploading')
        .in('id', landed);
    }
    return NextResponse.json({ arrived: [...arrived, ...landed], uploads });
  },
);
