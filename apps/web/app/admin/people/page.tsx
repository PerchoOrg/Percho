/** /admin/people — the buyers (phase1264): `BuyersOverview`, over the stretch asked for. */
import { requireAdmin } from '@/lib/auth/require-admin';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { readBuyers } from '@/lib/usage/people-read';
import { redirect } from 'next/navigation';
import { BuyersOverview, buyersParams } from './_components/BuyersOverview';

export const dynamic = 'force-dynamic';

export default async function BuyersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin%2Fpeople');
  const params = buyersParams.parse(await searchParams);
  const people = await readBuyers(createUncachedServiceClient(), params.days, params.team === '1');
  return <BuyersOverview people={people} params={params} />;
}
