/** /admin/people/buyer/<id> — one buyer, by account or by phone (phase1264). */
import { requireAdmin } from '@/lib/auth/require-admin';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { readBuyer } from '@/lib/usage/people-read';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { BuyerView } from '../../_components/BuyerView';

export const dynamic = 'force-dynamic';

export default async function BuyerPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin%2Fpeople');
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const one = await readBuyer(createUncachedServiceClient(), id);
  if (!one) notFound();
  // A phone whose events belong to the account signed in on it.
  if ('moved' in one) redirect(`/admin/people/buyer/${one.moved}`);
  return <BuyerView id={id} one={one} />;
}
