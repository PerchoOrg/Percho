/**
 * POST /api/mobile/agent/picks/preview — the filmed communities that pass the
 * Search finder's conditions, as an agent picks them for a client (phase888):
 * each with its card's figures and its Active homes in the budget counted.
 *
 *   body { filters, kind } → 200 { places: PickTile[], cities: PickTile[], title } | 400 | 401 | 403
 *
 * `cities` (phase916) are the filmed cities named in the conditions — every
 * one when none is named — for the agent to pick a city's own film.
 * `title` is what the list is called if the agent writes none.
 *
 * For the apps before phase1680. Since then the phone makes the tiles itself,
 * from the pool it has (`apps/mobile/lib/agent/pick-tiles.ts`).
 */
import { requireAgent } from '@/lib/agent-films/server';
import { failed, readBody } from '@/lib/picks/http';
import { defaultTitle } from '@/lib/picks/rules';
import { previewCities, previewPicks } from '@/lib/picks/server';
import { timed } from '@/lib/site-health/timed';
import { pickPreviewSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

export const POST = timed(
  '/api/mobile/agent/picks/preview',
  'POST',
  async function POST(req: Request) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const body = await readBody(req, pickPreviewSchema);
    if ('response' in body) return body.response;
    try {
      const { filters, kind } = body.data;
      const [places, cities] = await Promise.all([
        previewPicks(filters, kind),
        previewCities(filters),
      ]);
      return NextResponse.json({
        places,
        cities,
        title: defaultTitle(filters),
      });
    } catch (err) {
      return failed('preview', err);
    }
  },
);
