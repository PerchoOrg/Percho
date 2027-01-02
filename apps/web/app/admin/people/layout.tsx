/**
 * /admin/people — buyers and agents, one by one and together (phase1264;
 * owner 2026-12-24: 「扩展到buyer and agents，包括overview and individual by
 * search 分析用户的行为」). Three pages under one row of tabs — Buyers, Agents,
 * and the pages agents sent their clients (phase1266; until then only the ones
 * made by hand for one buyer, which this tab used to be) — with a box that
 * finds anybody who has a name. Sign-ups came later, and Requests in phase1684
 * (owner 2027-01-02: 「再加一个新的 sub tab，叫做 request，把所有的跟 customer
 * 那边相关的 request 都可以放在一起」), its count on the tab.
 */
import { requireAdmin } from '@/lib/auth/require-admin';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { readAsked } from '@/lib/usage/asked-read';
import { readDirectory } from '@/lib/usage/people-read';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { PeopleNav } from './_components/PeopleNav';
import { readReviews } from './requests/reviews-read';

export const dynamic = 'force-dynamic';

export default async function PeopleLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin%2Fpeople');
  const directory = await readDirectory(createUncachedServiceClient());
  return (
    <div className="space-y-4">
      <PeopleNav
        directory={directory}
        requests={
          <Suspense>
            <RequestsCount />
          </Suspense>
        }
      />
      {children}
    </div>
  );
}

/** The tab's count. Extra: nothing waits for it, and without it the people pages are as they were. */
async function RequestsCount() {
  try {
    const [asked, reviews] = await Promise.all([readAsked(), readReviews()]);
    const n = asked.waiting.length + reviews.filter((r) => r.waiting).length;
    return n > 0 ? (
      <span className="ml-1.5 rounded-full bg-red-600 px-1.5 py-px font-semibold text-[11px] text-white tabular-nums">
        {n}
      </span>
    ) : null;
  } catch (err) {
    console.warn('[people] requests unavailable', err instanceof Error ? err.message : err);
    return null;
  }
}
