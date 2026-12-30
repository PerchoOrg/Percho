/**
 * POST /api/review/basic-photos/<id> — a photograph made the cover of a basic
 * card (phase1567), taken off it, or put back (phase1546). Answers with the
 * card's cover after it. Reviewer-gated; the table is service-role only, so the
 * write runs with the service key after the check (CLAUDE.md §3 rule 7).
 */
import { requireReviewer } from '@/lib/auth/require-reviewer';
import { changeBasicPhoto } from '@/lib/review/basic-cards';
import { createServiceClient } from '@/lib/supabase/server';
import { basicPhotoBody } from '@/lib/zod/film-board';
import { NextResponse } from 'next/server';
import { z } from 'zod';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await requireReviewer();
  if (!me) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const body = basicPhotoBody.safeParse(await req.json().catch(() => null));
  if (!z.string().uuid().safeParse(id).success || !body.success) {
    return NextResponse.json({ error: 'bad request' }, { status: 400 });
  }
  const done = await changeBasicPhoto(createServiceClient(), id, body.data, me.user_id);
  return done
    ? NextResponse.json({ ok: true, ...done })
    : NextResponse.json({ error: 'no such photo' }, { status: 404 });
}
