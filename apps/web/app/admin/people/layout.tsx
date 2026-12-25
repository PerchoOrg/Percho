/**
 * /admin/people — buyers and agents, one by one and together (phase1264;
 * owner 2026-12-24: 「扩展到buyer and agents，包括overview and individual by
 * search 分析用户的行为」). Three pages under one row of tabs — Buyers, Agents,
 * and the pages agents sent their clients (phase1266; until then only the ones
 * made by hand for one buyer, which this tab used to be) — with a box that
 * finds anybody who has a name.
 */
import { requireAdmin } from '@/lib/auth/require-admin';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { readDirectory } from '@/lib/usage/people-read';
import { redirect } from 'next/navigation';
import { PeopleNav } from './_components/PeopleNav';

export const dynamic = 'force-dynamic';

export default async function PeopleLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin%2Fpeople');
  const directory = await readDirectory(createUncachedServiceClient());
  return (
    <div className="space-y-4">
      <PeopleNav directory={directory} />
      {children}
    </div>
  );
}
