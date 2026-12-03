/**
 * POST /api/admin/reviews — hide one resident review, or show it again.
 *
 * Body: { id: uuid, status: 'approved' | 'rejected' }
 *
 * A review is live when it is written (phase603), so nothing is approved
 * here. This is the only path that can hide one or bring it back: the
 * `community_reviews_go_live` trigger decides the status of every write a
 * signed-in person makes, and keeps a hidden review hidden through an edit.
 */

import { requireAdmin } from '@/lib/auth/require-admin';
import { createServiceClient } from '@/lib/supabase/server';
import { adminReviewVerdictSchema } from '@/lib/zod/admin-review';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const parsed = adminReviewVerdictSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'id (uuid) and status required' }, { status: 400 });
  }
  const { id, status } = parsed.data;

  const { error } = await createServiceClient()
    .from('community_reviews')
    .update({ status, reviewed_at: new Date().toISOString() })
    .eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ id, status });
}
