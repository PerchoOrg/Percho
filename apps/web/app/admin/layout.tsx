/**
 * /admin layout — one slim bar of tabs above every page. Every child route is
 * admin-gated at this layer.
 *
 * 2026-12-03 (phase603, owner's review of the console): six tabs, and /admin
 * opens on the Dashboard.
 *   - Home Tour is gone, tab and pages: homes are filmed by
 *     `scripts/admin/fmls-home-tour.ts` (itself removed in phase1026, when
 *     the home-tour pipeline was retired), and the page's tag / Seedance
 *     steps are ones the FMLS licence does not allow on a live home.
 *   - Reviews is gone as a tab: the Dashboard lists them, the ones waiting
 *     first, with Approve and Hide (held for approval again since phase631).
 *   - Worker reads "Mac mini", Usage reads "Dashboard".
 *
 * phase665: a seventh, Feedback — what people send from the app.
 * phase666: an eighth, FMLS — five years of the market, see `fmls/page.tsx`.
 * phase871: Leads is off the bar (owner: 「去掉leads tab」); `/admin/leads`
 * still answers at its address.
 *
 * phase1032: a Review tab — it opens `/review`, outside this layout, whose
 * gate also lets a reviewer in. The tab list is `app/_components/admin-tabs.tsx`.
 *
 * phase1063.9: a Buyer pages tab — what each buyer did with the page made for
 * them. phase1264: it is Buyers & agents, `/admin/people`, with those pages a
 * part of it; and the four used every day stand first — Dashboard, Review,
 * Buyers & agents, FMLS.
 *
 * Still reachable without a tab: `/admin/pipeline/poi-library` (linked from
 * the photo tables). Home Nearby (`/admin/pipeline/listing-nearby`) went with
 * the old Jobs list in phase610 — nothing linked to it any more.
 */

import { AdminNav } from '@/app/_components/AdminNav';
import { ADMIN_TABS } from '@/app/_components/admin-tabs';
import { requireAdmin } from '@/lib/auth/require-admin';
import { redirect } from 'next/navigation';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin');

  return (
    <div className="min-h-screen bg-bg text-ink">
      <AdminNav tabs={ADMIN_TABS} />
      {/* max-w-screen-2xl, not 6xl. Every page under /admin is a wide data
          table, and 6xl (1152px) is a reading measure — it forced the photo
          table's ~15 columns into a horizontal scroll, which is where the Clip
          columns went (owner 2026-08-19: "make this a big table to show all
          columns in one page"). */}
      <main className="mx-auto max-w-screen-2xl px-3 py-5 sm:px-6 sm:py-6">{children}</main>
    </div>
  );
}
