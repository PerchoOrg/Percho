/**
 * /admin/fmls — the FMLS market, five years of it, sliced in the browser
 * (phase666).
 *
 * Owner 2026-12-04: 「给我一个网页版的 fmls的数据的可视化工具」, then, of the
 * first version built as a page outside the product: 「做到percho的admin里」.
 *
 * The page does no counting of its own. `scripts/admin/build-fmls-stats.ts`
 * reads the feed on the Mac once a day and leaves one file of counts in the
 * private `fmls-stats` bucket; this hands the browser a short-lived link to
 * it and the browser sums it as the filters change. So the page is as fresh
 * as the last build — the header says when that was.
 *
 * requireAdmin() runs in the layout and again here; the service-role client
 * signs the link, since nothing but the service role may read that bucket.
 * The figures are derived from licensed FMLS data: this stays an admin page.
 */

import { requireAdmin } from '@/lib/auth/require-admin';
import { FMLS_STATS_BUCKET, FMLS_STATS_PATH } from '@/lib/fmls-stats/cube';
import { readAllPages } from '@/lib/supabase/paginate';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { FmlsExplorer } from './FmlsExplorer';
import type { FilmTargetRow } from './targets';

export const dynamic = 'force-dynamic';

/** Long enough to load the file on a slow line; the page asks for a new one on each visit. */
const LINK_SECONDS = 600;

export default async function FmlsPage() {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin');

  const sb = createUncachedServiceClient();
  const { data } = await sb.storage
    .from(FMLS_STATS_BUCKET)
    .createSignedUrl(FMLS_STATS_PATH, LINK_SECONDS);

  if (!data?.signedUrl) {
    return (
      <p className="text-ink2 text-sm">
        The market file has not been built yet. On the Mac mini:{' '}
        <code>pnpm --filter @percho/web fmls:stats --apply</code>
      </p>
    );
  }
  return <FmlsExplorer url={data.signedUrl} targets={await readTargets(sb)} />;
}

const PHASE = 1;

/** The phase's film targets, each with whether Percho has it and has filmed it. */
async function readTargets(
  sb: ReturnType<typeof createUncachedServiceClient>,
): Promise<FilmTargetRow[]> {
  const [targets, films, cityFilms, cities] = await Promise.all([
    readAllPages((from, to) =>
      sb
        .from('film_targets')
        .select(
          'kind, fmls_key, name, county, city, form, rank, sales_per_year, volume_per_year, community_id, city_id',
        )
        .eq('phase', PHASE)
        .order('kind')
        .order('rank')
        .range(from, to),
    ),
    readAllPages((from, to) =>
      sb
        .from('tour_assemblies')
        .select('community_id')
        .eq('status', 'ready')
        .is('agent_film_id', null)
        .order('id')
        .range(from, to),
    ),
    readAllPages((from, to) =>
      sb
        .from('city_tour_assemblies')
        .select('city_id')
        .eq('status', 'ready')
        .order('id')
        .range(from, to),
    ),
    sb.from('cities').select('id, name'),
  ]);
  if (cities.error) throw new Error(`cities: ${cities.error.message}`);
  const filmed = new Set([...films.map((f) => f.community_id), ...cityFilms.map((f) => f.city_id)]);
  // `city_id` is written once, when the targets are built: a city added to
  // Percho after that (Roswell, Milton) is matched here by name instead.
  const cityId = new Map((cities.data ?? []).map((c) => [c.name.toLowerCase(), c.id]));
  return targets.map((t) => {
    const perchoId =
      t.community_id ??
      t.city_id ??
      (t.kind === 'city' ? (cityId.get(t.name.toLowerCase()) ?? null) : null);
    return {
      kind: t.kind === 'city' ? 'city' : 'community',
      fmlsKey: t.fmls_key,
      name: t.name,
      county: t.county,
      city: t.city,
      form: t.form,
      rank: t.rank,
      salesPerYear: Number(t.sales_per_year),
      volumePerYear: Number(t.volume_per_year),
      inPercho: perchoId !== null,
      filmed: perchoId !== null && filmed.has(perchoId),
    };
  });
}
