/** /admin/people/pages — every page an agent sent a client (phase1266): `ClientPagesOverview`. */
import { requireAdmin } from '@/lib/auth/require-admin';
import { readClientPages } from '@/lib/picks/pages-read';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { ClientPagesOverview, pagesParams } from '../_components/ClientPagesOverview';

export const dynamic = 'force-dynamic';

export default async function ClientPagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin%2Fpeople%2Fpages');
  const params = pagesParams.parse(await searchParams);
  const pages = await readClientPages(createUncachedServiceClient());
  return <ClientPagesOverview pages={pages} params={params} />;
}
