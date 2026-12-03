/**
 * /api/admin/community-tour/[id]/mac-step — the two film steps that run on
 * the Mac (`listings`, `explore`; phase614).
 *
 *   GET   the newest request for each step and how it went
 *   POST  { step, runId } — leave the step for the Mac to run
 *
 * Nothing runs here. The row goes into `host_commands`; the Mac's reporter
 * picks it up within half a minute and runs `pnpm tour <slug> --run <id>
 * --steps <step>`, the command a person would type. One at a time per
 * community: a second request while one is open is refused.
 */

import { requireAdmin } from '@/lib/auth/require-admin';
import { createServiceClient } from '@/lib/supabase/server';
import { macStepStatuses } from '@/lib/worker-hub/mac-steps';
import { HOST_NAME } from '@/lib/worker-hub/report';
import { macStepBody } from '@/lib/zod/mac-steps';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function recent(communityId: string) {
  const { data, error } = await createServiceClient()
    .from('host_commands')
    .select('target, requested_at, started_at, done_at, ok, message')
    .eq('host', HOST_NAME)
    .eq('action', 'tour-step')
    .eq('args->>communityId', communityId)
    .order('id', { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  try {
    return NextResponse.json({ steps: macStepStatuses(await recent(id)) });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'read failed' },
      { status: 500 },
    );
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const { id } = await params;

  const parsed = macStepBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'step and runId required' }, { status: 400 });
  }
  const { step, runId } = parsed.data;

  try {
    const sb = createServiceClient();
    const [community, run] = await Promise.all([
      sb.from('communities').select('id, slug').eq('id', id).maybeSingle(),
      sb.from('community_tour_runs').select('id, community_id').eq('id', runId).maybeSingle(),
    ]);
    if (!community.data) return NextResponse.json({ error: 'no such community' }, { status: 404 });
    if (!run.data || run.data.community_id !== id) {
      return NextResponse.json({ error: 'run_mismatch' }, { status: 400 });
    }

    const open = (await recent(id)).find((r) => !r.done_at);
    if (open) {
      return NextResponse.json(
        {
          error: 'busy',
          message: `${open.target} is already ${open.started_at ? 'running' : 'waiting'} on the Mac`,
        },
        { status: 409 },
      );
    }

    const { error } = await sb.from('host_commands').insert({
      host: HOST_NAME,
      action: 'tour-step',
      target: step,
      args: { slug: community.data.slug, runId, communityId: id },
      requested_by: admin.user_id,
    });
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, queued: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'could not queue' },
      { status: 500 },
    );
  }
}
