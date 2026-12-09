/**
 * /api/admin/city-tour/[id]/mac-step — a city film's steps that run on the
 * Mac (`profile`, `script`; phase843). See `lib/worker-hub/mac-step-route.ts`.
 */
import { CITY_TOUR } from '@/lib/poi/tour-steps/scope';
import { getMacSteps, postMacStep } from '@/lib/worker-hub/mac-step-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return getMacSteps((await params).id);
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return postMacStep(req, CITY_TOUR, (await params).id);
}
