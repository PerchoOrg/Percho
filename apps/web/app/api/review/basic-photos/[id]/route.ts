/**
 * POST /api/review/basic-photos/<id> — a photograph taken off a basic card, or
 * put back (phase1546). Reviewer-gated; the table is service-role only, so the
 * write runs with the service key after the check (CLAUDE.md §3 rule 7).
 */
import { requireReviewer } from '@/lib/auth/require-reviewer';
import { setBasicPhotoOut } from '@/lib/review/basic-cards';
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
  const ok = await setBasicPhotoOut(createServiceClient(), id, body.data.out, me.user_id);
  return ok
    ? NextResponse.json({ ok })
    : NextResponse.json({ error: 'no such photo' }, { status: 404 });
}
