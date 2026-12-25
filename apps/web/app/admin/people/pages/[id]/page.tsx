/** /admin/people/pages/<id> — what one client did on the page an agent sent them (phase1266). */
import { requireAdmin } from '@/lib/auth/require-admin';
import { readClientPages } from '@/lib/picks/pages-read';
import { communityTiles } from '@/lib/picks/server';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { notFound, redirect } from 'next/navigation';
import { ClientPageView } from '../../_components/ClientPageView';

export const dynamic = 'force-dynamic';

export default async function ClientPagePage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin%2Fpeople%2Fpages');
  const { id } = await params;
  const all = await readClientPages(createUncachedServiceClient());
  const page = all.find((p) => p.id === id);
  if (!page) notFound();
  // A community is on the client's page once it has a film.
  const filmed = await communityTiles(page.communityIds);
  return (
    <ClientPageView page={page} all={all} waiting={page.communityIds.length - filmed.length} />
  );
}
