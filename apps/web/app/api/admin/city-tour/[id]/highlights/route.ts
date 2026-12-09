/**
 * GET /api/admin/city-tour/[id]/highlights — a city's highlights against the
 * photos each has (phase849), for the panel on the city's film page.
 */
import { requireAdmin } from '@/lib/auth/require-admin';
import { highlightCoverage, highlightsOf } from '@/lib/cities/highlights';
import { readCityPhotoPool } from '@/lib/cities/photo-pool';
import { createServiceClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const sb = createServiceClient();
  const [{ data: city }, { data: run }] = await Promise.all([
    sb.from('cities').select('id, name').eq('id', id).maybeSingle(),
    sb
      .from('city_tour_runs')
      .select('id, step_results')
      .eq('city_id', id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (!city) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const highlights = highlightsOf(run?.step_results);
  const pool = await readCityPhotoPool(sb, city.id, city.name);
  const byPlace = new Map<string, Array<{ usable: boolean; source: string }>>();
  for (const p of pool) byPlace.set(p.placeId, [...(byPlace.get(p.placeId) ?? []), p]);
  const factsChecked = !!(run?.step_results as { profile?: { highlights?: unknown } } | null)
    ?.profile?.highlights;

  // The places that are not highlights: the city's general views, and the
  // filmed communities whose footage the Homes section may show.
  const named = new Set(highlights.flatMap((h) => h.place_id ?? []));
  const others = [...byPlace]
    .filter(([placeId]) => !named.has(placeId))
    .map(([placeId, photos]) => ({
      name: pool.find((p) => p.placeId === placeId)?.place ?? placeId,
      photos: photos.length,
      usable: photos.filter((p) => p.usable).length,
    }))
    .filter((o) => o.photos > 0)
    .sort((a, b) => b.usable - a.usable);

  return NextResponse.json({
    runId: run?.id ?? null,
    factsChecked,
    highlights: highlightCoverage(highlights, byPlace, factsChecked),
    others,
    photos: { total: pool.length, usable: pool.filter((p) => p.usable).length },
  });
}
