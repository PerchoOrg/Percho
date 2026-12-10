/**
 * GET /api/admin/place-search?q= — the cities and communities in the library
 * whose names match, for the admin's place box (phase871). See
 * `lib/communities/place-search.ts`.
 */
import { requireAdmin } from '@/lib/auth/require-admin';
import { searchPlaces } from '@/lib/communities/place-search';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { placeSearchQuery } from '@/lib/zod/place-search';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const parsed = placeSearchQuery.safeParse({
    q: new URL(req.url).searchParams.get('q') ?? '',
  });
  if (!parsed.success) return NextResponse.json({ places: [] });
  try {
    return NextResponse.json({
      places: await searchPlaces(createUncachedServiceClient(), parsed.data.q),
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'search failed' },
      { status: 500 },
    );
  }
}
