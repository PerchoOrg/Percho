/**
 * The places around a community that its film did not show (phase663) — the
 * page the phone draws where the film's name card used to be.
 *
 *   GET /api/mobile/community/<id-or-slug>/around
 *   → 200 AroundDTO | 404 { error } | 500 { error }
 *
 * Everything about what is included lives in `lib/communities/around.ts`.
 */

import { fetchCommunityAround } from '@/lib/communities/around';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!id?.trim()) {
    return NextResponse.json({ error: 'community id or slug required' }, { status: 400 });
  }
  try {
    const around = await fetchCommunityAround(id.trim());
    if (!around) return NextResponse.json({ error: 'community not found' }, { status: 404 });
    // Public and the same for everyone, as the community detail is.
    return NextResponse.json(around, {
      headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
