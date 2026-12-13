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
 * Still reachable without a tab: `/admin/pipeline/poi-library` (linked from
 * the photo tables). Home Nearby (`/admin/pipeline/listing-nearby`) went with
 * the old Jobs list in phase610 — nothing linked to it any more.
 */

import { requireAdmin } from '@/lib/auth/require-admin';
import {
  BarChart3,
  Building2,
  Landmark,
  LayoutDashboard,
  ListVideo,
  MessageSquare,
  Monitor,
  Music,
} from 'lucide-react';
import { redirect } from 'next/navigation';
import { AdminNav, type AdminNavTab } from './_components/AdminNav';

const TABS: AdminNavTab[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    href: '/admin/dashboard',
    icon: <LayoutDashboard size={15} />,
  },
  {
    id: 'community',
    label: 'Community',
    href: '/admin/pipeline/community-nearby',
    icon: <Building2 size={15} />,
    match: ['/admin/pipeline/poi-library'],
  },
  {
    id: 'city',
    label: 'City',
    href: '/admin/pipeline/city-tours',
    icon: <Landmark size={15} />,
  },
  {
    id: 'jobs',
    label: 'Jobs',
    href: '/admin/pipeline/bucket-jobs',
    icon: <ListVideo size={15} />,
  },
  { id: 'music', label: 'Music', href: '/admin/pipeline/bgm', icon: <Music size={15} /> },
  {
    id: 'mac-mini',
    label: 'Mac mini',
    href: '/admin/pipeline/worker-health',
    icon: <Monitor size={15} />,
  },
  {
    id: 'feedback',
    label: 'Feedback',
    href: '/admin/feedback',
    icon: <MessageSquare size={15} />,
  },
  { id: 'fmls', label: 'FMLS', href: '/admin/fmls', icon: <BarChart3 size={15} /> },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin');

  return (
    <div className="min-h-screen bg-bg text-ink">
      <AdminNav tabs={TABS} />
      {/* max-w-screen-2xl, not 6xl. Every page under /admin is a wide data
          table, and 6xl (1152px) is a reading measure — it forced the photo
          table's ~15 columns into a horizontal scroll, which is where the Clip
          columns went (owner 2026-08-19: "make this a big table to show all
          columns in one page"). */}
      <main className="mx-auto max-w-screen-2xl px-3 py-5 sm:px-6 sm:py-6">{children}</main>
    </div>
  );
}
