/** GET /api/admin/city-tour/[id]/assemblies — a city's assembled films (phase318). */

import { getTourAssemblies, releaseTourAssembly } from '@/lib/poi/tour-steps/admin-handlers';
import { CITY_TOUR } from '@/lib/poi/tour-steps/scope';

export const runtime = 'nodejs';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return getTourAssemblies(CITY_TOUR, (await params).id);
}

/** POST { release: <assembly id> } — put an off-air cut on show (phase843). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return releaseTourAssembly(req, CITY_TOUR, (await params).id);
}
