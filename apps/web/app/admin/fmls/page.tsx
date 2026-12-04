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
import { createServiceClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { FmlsExplorer } from './FmlsExplorer';

export const dynamic = 'force-dynamic';

/** Long enough to load the file on a slow line; the page asks for a new one on each visit. */
const LINK_SECONDS = 600;

export default async function FmlsPage() {
  const admin = await requireAdmin();
  if (!admin) redirect('/dashboard');

  const { data } = await createServiceClient()
    .storage.from(FMLS_STATS_BUCKET)
    .createSignedUrl(FMLS_STATS_PATH, LINK_SECONDS);

  if (!data?.signedUrl) {
    return (
      <p className="text-ink2 text-sm">
        The market file has not been built yet. On the Mac mini:{' '}
        <code>pnpm --filter @percho/web fmls:stats --apply</code>
      </p>
    );
  }
  return <FmlsExplorer url={data.signedUrl} />;
}
