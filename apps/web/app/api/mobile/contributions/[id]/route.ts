/**
 * PATCH /api/mobile/contributions/<id>  body { mediaIds } → 200 { uploaded }
 *
 * The phone saying which of a contribution's uploads finished (phase516) —
 * the same step as an agent's `films/<id>/media` PATCH. Only the user who
 * sent the contribution may mark it.
 */

import { mobileUser, unauthorized } from '@/lib/agent-films/server';
import { timed } from '@/lib/site-health/timed';
import { createServiceClient } from '@/lib/supabase/server';
import { MediaUploaded } from '@/lib/zod/agent-films';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

export const PATCH = timed(
  '/api/mobile/contributions/[id]',
  'PATCH',
  async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
    const user = await mobileUser(req);
    if (!user) return unauthorized();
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
    const { data: own } = await db
      .from('community_contributions')
      .select('id')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (!own) return NextResponse.json({ error: 'not_found' }, { status: 404 });

    const { data, error } = await db
      .from('community_contribution_media')
      .update({ status: 'uploaded' })
      .eq('contribution_id', id)
      .eq('status', 'uploading')
      .in('id', parsed.data.mediaIds)
      .select('id');
    if (error) return NextResponse.json({ error: 'save_failed' }, { status: 500 });
    return NextResponse.json({ uploaded: (data ?? []).length });
  },
);
