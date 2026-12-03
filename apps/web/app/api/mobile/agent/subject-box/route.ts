/**
 * The part of a photo its clip must keep on screen, drawn by a person
 * (phase600; owner 2026-12-03: 「在explore页面的照片上增加一个框框边界人工校准主体
 * 可以重新拼接视频 admin用户以及视频的制作者有权限」).
 *
 *   GET  /api/mobile/agent/subject-box?photo=<id>
 *     → 200 { canEdit, box, source } | 400 | 401 | 403
 *   POST /api/mobile/agent/subject-box   body { photoId, box | null }
 *     → 200 { box, requeued } | 400 | 401 | 403 { error: 'not_yours' } | 502
 *
 * Who may draw: an admin, on any photo; an agent, on a photo they uploaded
 * that one of their Spotlights uses (`mayEditBox`). Saving sends the photo's
 * local clips back to the render worker, which cuts the films that show it
 * again once they are ready — a few minutes. `requeued` is how many clips;
 * 0 means the photo plays as a Seedance clip (never re-made for a box) or has
 * no clip yet.
 */
import { requireAgent } from '@/lib/agent-films/server';
import { asSubjectBox, mayEditBox, normalizeBox, saveSubjectBox } from '@/lib/poi/subject-box';
import { createServiceClient } from '@/lib/supabase/server';
import { SubjectBoxSave } from '@/lib/zod/subject-box';
import { NextResponse } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;

  const photo = z.string().uuid().safeParse(new URL(req.url).searchParams.get('photo'));
  if (!photo.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });

  const sb = createServiceClient();
  if (!(await mayEditBox(sb, auth.agent, photo.data)))
    return NextResponse.json({ canEdit: false, box: null, source: null });
  const { data } = await sb
    .from('poi_photos')
    .select('subject_box, subject_box_source')
    .eq('id', photo.data)
    .maybeSingle();
  return NextResponse.json({
    canEdit: true,
    box: asSubjectBox(data?.subject_box),
    source: data?.subject_box_source ?? null,
  });
}

export async function POST(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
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
    const { requeued } = await saveSubjectBox(sb, photoId, box, auth.agent.id);
    return NextResponse.json({ box, requeued });
  } catch (e) {
    console.error('[mobile/agent/subject-box] save failed', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'save_failed' }, { status: 502 });
  }
}
