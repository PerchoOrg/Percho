import { createUncachedAnonClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 10;

/**
 * GET /api/site/coverage-map?v=<when it was drawn> — the Agents page's map of
 * Greater Atlanta, as the Mac drew it last (`site_coverage`, phase1623). Kept
 * for good under its `v`: the page asks with a new one when there is a new map.
 */
export async function GET(): Promise<Response> {
  const { data, error } = await createUncachedAnonClient()
    .from('site_coverage')
    .select('map')
    .maybeSingle();
  if (error) console.error('[site] coverage map', error.message);
  if (!data) return new Response(null, { status: error ? 502 : 404 });
  return new Response(data.map, {
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'cache-control': 'public, max-age=31536000, s-maxage=31536000, immutable',
    },
  });
}
