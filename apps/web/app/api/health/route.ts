/**
 * What the database's `site_check()` asks every minute (phase1051): is the
 * site answering, and how fast. It reads one row, then builds the phone's
 * feed in-process — the same handler the app calls — and says how long each
 * took. Nothing of either is returned.
 */
import { GET as feed } from '@/app/api/mobile/feed/route';
import { PROBE_HEADER } from '@/lib/site-health/timed';
import { createUncachedAnonClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// Asked every minute and builds a feed: a slow one ends before the next begins,
// where it used to run on for five minutes and pile up (phase1129).
export const maxDuration = 20;

export async function GET() {
  const started = Date.now();
  const { error: dbError } = await createUncachedAnonClient().from('cities').select('id').limit(1);
  const dbMs = Date.now() - started;

  const feedStarted = Date.now();
  const feedStatus = await feed(
    new Request('https://www.percho.co/api/mobile/feed?videosOnly=1', {
      headers: { [PROBE_HEADER]: '1' },
    }),
  )
    .then((r) => r.status)
    .catch(() => 500);
  const feedMs = Date.now() - feedStarted;

  const error = dbError
    ? `database: ${dbError.message}`
    : feedStatus !== 200
      ? `feed ${feedStatus}`
      : null;
  return NextResponse.json(
    { ok: error === null, dbMs, feedMs, error },
    { status: error === null ? 200 : 503, headers: { 'Cache-Control': 'no-store' } },
  );
}
