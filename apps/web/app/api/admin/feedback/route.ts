/**
 * POST /api/admin/feedback — mark one app feedback message handled, or not.
 *
 * Body: { id: uuid, handled: boolean }
 */

import { requireAdmin } from '@/lib/auth/require-admin';
import { createServiceClient } from '@/lib/supabase/server';
import { adminFeedbackHandledSchema } from '@/lib/zod/mobile-feedback';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const parsed = adminFeedbackHandledSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'id (uuid) and handled required' }, { status: 400 });
  }
  const { id, handled } = parsed.data;

  const { error } = await createServiceClient()
    .from('app_feedback')
    .update({ handled_at: handled ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ id, handled });
}
