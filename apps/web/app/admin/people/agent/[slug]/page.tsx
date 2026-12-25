/** /admin/people/agent/<slug> — one agent (phase1264). */
import { requireAdmin } from '@/lib/auth/require-admin';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { readAgent } from '@/lib/usage/people-read';
import { notFound, redirect } from 'next/navigation';
import { AgentView } from '../../_components/AgentView';

export const dynamic = 'force-dynamic';

export default async function AgentPage({ params }: { params: Promise<{ slug: string }> }) {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin%2Fpeople');
  const { slug } = await params;
  const one = await readAgent(createUncachedServiceClient(), slug, 30);
  if (!one) notFound();
  return <AgentView one={one} />;
}
