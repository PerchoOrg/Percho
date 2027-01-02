/**
 * GET /api/mobile/finder/homes — the homes for sale and under contract that
 * Filters read, in Search and in the agent's Community Picks (phase1653). See
 * `lib/feed/finder-homes.ts`; `/api/mobile/finder` answers the older apps.
 *
 * Public, like the pool endpoint: numbers alone, of homes any phone may open.
 * The homes come in every five minutes; the phone keeps its last copy and asks
 * again when it is a few minutes old.
 *
 * `?ids=1` (phase1668): with each home's id, for the page an agent picks homes
 * to send from, which holds its own list to the same rule. Twice the size, so
 * only that page asks for it.
 */
import { readLiveHomes } from '@/lib/feed/finder-homes';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 20;

const CORS = { 'Access-Control-Allow-Origin': '*' };

export const GET = timed('/api/mobile/finder/homes', 'GET', async function GET(req: Request) {
  try {
    const ids = new URL(req.url).searchParams.get('ids') === '1';
    return NextResponse.json(await readLiveHomes({ ids }), {
      headers: {
        ...CORS,
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=600',
      },
    });
  } catch (err) {
    console.error('[finder homes] unavailable', err);
    return NextResponse.json(
      { error: 'homes_unavailable' },
      { status: 500, headers: { ...CORS, 'Cache-Control': 'no-store' } },
    );
  }
});
