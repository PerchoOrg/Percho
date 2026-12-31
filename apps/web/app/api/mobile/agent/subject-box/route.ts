/**
 * The part of a photo its clip must keep on screen, drawn by a person
 * (phase600; owner 2026-12-03: 「在explore页面的照片上增加一个框框边界人工校准主体
 * 可以重新拼接视频 admin用户以及视频的制作者有权限」).
 *
 *   GET  /api/mobile/agent/subject-box?photo=<id>
 *     → 200 { canEdit, box, source, keep, width, height, ruling, awaitsRecut } | 400 | 401 | 403
 *   POST /api/mobile/agent/subject-box   body { photoId, box | null, reason? }
 *     → 200 { box, awaitsRecut } | 400 | 401 | 403 { error: 'not_yours' } | 502
 *   POST /api/mobile/agent/subject-box   body { photoId, approve: true, reason? }
 *     → 200 { ok } | 400 | 401 | 403 | 502
 *   POST /api/mobile/agent/subject-box   body { photoId, delete: true, reason? }
 *     → 200 { ok } | 400 | 401 | 403 | 502      (phase611: the photo is rejected;
 *       403 { error: 'uploaded_by_other' } for a photo another person uploaded, phase616)
 *   POST /api/mobile/agent/subject-box   body { photoId, recut: true }
 *     → 200 { requeued } | 400 | 401 | 403 | 502
 *
 * Who may rule: the owner only (`mayEditBox`, phase611).
 *
 * Nothing here changes a film. The film-wide re-cut was its own route until
 * phase1305, when it went with the app's button; `{ recut: true }` below is the per-photo
 * one phase601 shipped, kept for app bundles that still show that button.
 *
 * Saving only stores the box. The film changes when the person asks for the
 * re-cut (owner, phase601: the re-cut is triggered by hand): the photo's
 * local clips go back to the render worker, which cuts the films that show
 * them again once they are ready — a few minutes. `awaitsRecut` says a clip
 * is still the one rendered before the current box; `requeued` is how many
 * clips were sent (0: the photo plays as a Seedance clip, never re-made for a
 * box, or has no clip yet).
 *
 * The viewer shows the box as a PROPOSAL (phase606): the person approves it
 * or draws another, and may say why. Every ruling is kept with its reason
 * (`subject_box_reviews`); `ruling` is the newest, `keep` how the clip will
 * treat the box, `width`/`height` the photo's, for drawing the frame on it.
 */
import { requireAgent } from '@/lib/agent-films/server';
import {
  UploadedByOther,
  approveSubjectBox,
  asSubjectBox,
  boxAwaitsRecut,
  deletePhoto,
  latestRuling,
  mayEditBox,
  normalizeBox,
  requeueClipsForBox,
  saveSubjectBox,
  subjectKeep,
} from '@/lib/poi/subject-box';
import { timed } from '@/lib/site-health/timed';
import { createServiceClient } from '@/lib/supabase/server';
import {
  PhotoDelete,
  SubjectBoxApprove,
  SubjectBoxRecut,
  SubjectBoxSave,
} from '@/lib/zod/subject-box';
import { NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

export const GET = timed('/api/mobile/agent/subject-box', 'GET', async function GET(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;

  const photo = z.string().uuid().safeParse(new URL(req.url).searchParams.get('photo'));
  if (!photo.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });

  const sb = createServiceClient();
  if (!(await mayEditBox(sb, auth.agent, photo.data)))
    return NextResponse.json({ canEdit: false, box: null, source: null, awaitsRecut: false });
  const { data } = await sb
    .from('poi_photos')
    .select('subject_box, subject_box_source, subject_box_kind, width_px, height_px, status')
    .eq('id', photo.data)
    .maybeSingle();
  return NextResponse.json({
    canEdit: true,
    box: asSubjectBox(data?.subject_box),
    source: data?.subject_box_source ?? null,
    keep: data ? subjectKeep(data) : 'place',
    width: data?.width_px ?? null,
    height: data?.height_px ?? null,
    ruling: await latestRuling(sb, photo.data),
    deleted: data?.status === 'rejected',
    awaitsRecut: await boxAwaitsRecut(sb, photo.data),
  });
});

export const POST = timed(
  '/api/mobile/agent/subject-box',
  'POST',
  async function POST(req: Request) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
    }
    const recut = SubjectBoxRecut.safeParse(body);
    if (recut.success) {
      const sb = createServiceClient();
      if (!(await mayEditBox(sb, auth.agent, recut.data.photoId)))
        return NextResponse.json({ error: 'not_yours' }, { status: 403 });
      try {
        return NextResponse.json({ requeued: await requeueClipsForBox(sb, recut.data.photoId) });
      } catch (e) {
        console.error(
          '[mobile/agent/subject-box] recut failed',
          e instanceof Error ? e.message : e,
        );
        return NextResponse.json({ error: 'recut_failed' }, { status: 502 });
      }
    }

    const del = PhotoDelete.safeParse(body);
    if (del.success) {
      const sb = createServiceClient();
      if (!(await mayEditBox(sb, auth.agent, del.data.photoId)))
        return NextResponse.json({ error: 'not_yours' }, { status: 403 });
      try {
        await deletePhoto(sb, del.data.photoId, auth.agent.id, del.data.reason);
        return NextResponse.json({ ok: true });
      } catch (e) {
        // Somebody else's upload is theirs to remove (phase616).
        if (e instanceof UploadedByOther)
          return NextResponse.json({ error: 'uploaded_by_other' }, { status: 403 });
        console.error(
          '[mobile/agent/subject-box] delete failed',
          e instanceof Error ? e.message : e,
        );
        return NextResponse.json({ error: 'save_failed' }, { status: 502 });
      }
    }

    const approve = SubjectBoxApprove.safeParse(body);
    if (approve.success) {
      const sb = createServiceClient();
      if (!(await mayEditBox(sb, auth.agent, approve.data.photoId)))
        return NextResponse.json({ error: 'not_yours' }, { status: 403 });
      try {
        await approveSubjectBox(sb, approve.data.photoId, auth.agent.id, approve.data.reason);
        return NextResponse.json({ ok: true });
      } catch (e) {
        console.error(
          '[mobile/agent/subject-box] approve failed',
          e instanceof Error ? e.message : e,
        );
        return NextResponse.json({ error: 'save_failed' }, { status: 502 });
      }
    }

    const parsed = SubjectBoxSave.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
    const { photoId } = parsed.data;
    const drawn = parsed.data.box;
    const box = drawn && normalizeBox(drawn[0], drawn[1], drawn[0] + drawn[2], drawn[1] + drawn[3]);
    // A box too thin to be a subject, or one around the whole photo, is a slip
    // of the finger rather than an answer.
    if (drawn && !box) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });

    const sb = createServiceClient();
    if (!(await mayEditBox(sb, auth.agent, photoId)))
      return NextResponse.json({ error: 'not_yours' }, { status: 403 });

    try {
      await saveSubjectBox(sb, photoId, box, auth.agent.id, parsed.data.reason);
      return NextResponse.json({ box, awaitsRecut: await boxAwaitsRecut(sb, photoId) });
    } catch (e) {
      console.error('[mobile/agent/subject-box] save failed', e instanceof Error ? e.message : e);
      return NextResponse.json({ error: 'save_failed' }, { status: 502 });
    }
  },
);
