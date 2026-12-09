/**
 * /api/admin/community-tour/[id]/mac-step — the film steps that run on the
 * Mac (`listings`, `schools`, `around`, `explore`; phase614, phase843). See
 * `lib/worker-hub/mac-step-route.ts`.
 */
import { COMMUNITY_TOUR } from '@/lib/poi/tour-steps/scope';
import { getMacSteps, postMacStep } from '@/lib/worker-hub/mac-step-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return getMacSteps((await params).id);
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return postMacStep(req, COMMUNITY_TOUR, (await params).id);
}
