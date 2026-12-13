import { AdminNav } from '@/app/_components/AdminNav';
/**
 * /review — film storyboards, reviewed by several people (phase1032).
 *
 * Outside `/admin` on purpose: that layout lets admins in and nobody else,
 * and its pages lean on it as their only gate. A reviewer (`agents.is_reviewer`)
 * may use this and nothing else, so it has its own gate and draws the
 * console's bar with the tabs the person may open — all of them for an
 * admin, Review alone for a reviewer.
 */
import { ADMIN_TABS, REVIEWER_TABS } from '@/app/_components/admin-tabs';
import { requireReviewer } from '@/lib/auth/require-reviewer';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: 'Review · Percho admin',
  robots: { index: false, follow: false },
};

export default async function ReviewLayout({ children }: { children: React.ReactNode }) {
  const me = await requireReviewer();
  if (!me) redirect('/auth/continue?redirect=%2Freview');
  return (
    <div className="min-h-screen bg-bg text-ink">
      <AdminNav tabs={me.is_admin ? ADMIN_TABS : REVIEWER_TABS} />
      <main className="mx-auto max-w-screen-2xl px-4 py-4 sm:px-6">{children}</main>
    </div>
  );
}
