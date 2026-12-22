/**
 * GET /api/mobile/finder — which communities pass the Search finder's
 * conditions (phase780). See `lib/feed/finder.ts`.
 *
 * Public, like the pool endpoint it reads through: the answer is ids of
 * communities any phone is already sent. Read from the catalogue the ranked
 * feed holds — every filmed community, as the pool endpoint projects it, kept
 * a few minutes per instance.
 */
import { findCommunities } from '@/lib/feed/finder';
import { loadCatalogue } from '@/lib/feed/ranked/catalogue';
import { timed } from '@/lib/site-health/timed';
import { finderQuerySchema } from '@/lib/zod/finder';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

const CORS = { 'Access-Control-Allow-Origin': '*' };
const UNCACHED = { ...CORS, 'Cache-Control': 'no-store' };
/** The same conditions are the same request; the figures move once a week. */
const CACHED = { ...CORS, 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' };

export const GET = timed('/api/mobile/finder', 'GET', async function GET(request: Request) {
  const parsed = finderQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_input' }, { status: 400, headers: UNCACHED });
  }
  const { stage, kind, ...filters } = parsed.data;
  try {
    const { communities } = await loadCatalogue({ stage, homes: false });
    return NextResponse.json(
      { found: findCommunities(communities, filters, kind) },
      { headers: CACHED },
    );
  } catch (err) {
    console.error('[finder] catalogue unavailable', err);
    return NextResponse.json(
      { error: 'catalogue_unavailable' },
      { status: 500, headers: UNCACHED },
    );
  }
});
