/**
 * The mac-step routes' two handlers, for a community's film and a city's
 * (phase843; the community route alone since phase614).
 *
 *   GET   the newest request for each step and how it went
 *   POST  { step, runId } — leave the step for the Mac to run
 *
 * Nothing runs here. The row goes into `host_commands`; the Mac's reporter
 * picks it up within half a minute and runs `pnpm tour <slug> --run <id>
 * --steps <step>` (with `--city` for a city), the command a person would
 * type. One at a time per place: a second request while one is open is
 * refused.
 */
import { requireAdmin } from '@/lib/auth/require-admin';
import type { TourScope } from '@/lib/poi/tour-steps/scope';
import { createServiceClient } from '@/lib/supabase/server';
import { CITY_MAC_STEPS, COMMUNITY_MAC_STEPS, macStepStatuses } from '@/lib/worker-hub/mac-steps';
import { HOST_NAME } from '@/lib/worker-hub/report';
import { macStepBody } from '@/lib/zod/mac-steps';
import { NextResponse } from 'next/server';

async function recent(placeId: string) {
  const { data, error } = await createServiceClient()
    .from('host_commands')
    .select('target, requested_at, started_at, done_at, ok, message')
    .eq('host', HOST_NAME)
    .eq('action', 'tour-step')
    .eq('args->>communityId', placeId)
    .order('id', { ascending: false })
    .limit(30);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getMacSteps(placeId: string): Promise<Response> {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  try {
    return NextResponse.json({ steps: macStepStatuses(await recent(placeId)) });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'read failed' },
      { status: 500 },
    );
  }
}

export async function postMacStep(req: Request, scope: TourScope, placeId: string) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const parsed = macStepBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'step and runId required' }, { status: 400 });
  }
  const { step, runId } = parsed.data;
  const city = scope.kind === 'city';
  const allowed: readonly string[] = city ? CITY_MAC_STEPS : COMMUNITY_MAC_STEPS;
  if (!allowed.includes(step)) {
    return NextResponse.json({ error: `${step} is not a ${scope.kind} step` }, { status: 400 });
  }

  try {
    const sb = createServiceClient();
    const [place, run] = await Promise.all([
      sb.from(scope.entityTable).select('id, slug').eq('id', placeId).maybeSingle(),
      city
        ? sb.from('city_tour_runs').select('id, city_id').eq('id', runId).maybeSingle()
        : sb.from('community_tour_runs').select('id, community_id').eq('id', runId).maybeSingle(),
    ]);
    if (!place.data) return NextResponse.json({ error: `no such ${scope.kind}` }, { status: 404 });
    const owner = run.data as { city_id?: string; community_id?: string } | null;
    if (!owner || (owner.city_id ?? owner.community_id) !== placeId) {
      return NextResponse.json({ error: 'run_mismatch' }, { status: 400 });
    }

    const open = (await recent(placeId)).find((r) => !r.done_at);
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
      args: { slug: place.data.slug, runId, communityId: placeId, ...(city ? { city: true } : {}) },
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
