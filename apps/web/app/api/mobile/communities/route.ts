/**
 * Communities by id, for the Saved tab (phase1595).
 *
 *   GET /api/mobile/communities?ids=<uuid>,<uuid>,…
 *   → 200 { communities: CommunitySummaryDTO[] } | 400 { error } | 500 { error }
 *
 * `/api/mobile/listings` is the homes' own. An id that is not answered is a
 * place with no page any more. At most `SUMMARY_IDS_LIMIT` ids are read.
 */
import { fetchCommunitySummaries } from '@/lib/communities/summaries';
import { parseSummaryIds } from '@/lib/listings/summaries';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

export const GET = timed('/api/mobile/communities', 'GET', async function GET(req: Request) {
  const ids = parseSummaryIds(new URL(req.url).searchParams.get('ids'));
  if (ids.length === 0) {
    return NextResponse.json({ error: 'ids required (comma-separated uuids)' }, { status: 400 });
  }
  try {
    return NextResponse.json({ communities: await fetchCommunitySummaries(ids) });
  } catch (err) {
    console.error('[communities] summaries unavailable', err);
    return NextResponse.json({ error: 'unavailable' }, { status: 500 });
  }
});
