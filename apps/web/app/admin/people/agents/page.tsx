/** /admin/people/agents — the agents (phase1264): `AgentsOverview`. */
import { requireAdmin } from '@/lib/auth/require-admin';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { readAgents } from '@/lib/usage/people-read';
import { redirect } from 'next/navigation';
import { AgentsOverview, agentsParams } from '../_components/AgentsOverview';

export const dynamic = 'force-dynamic';

export default async function AgentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin%2Fpeople%2Fagents');
  const params = agentsParams.parse(await searchParams);
  const agents = await readAgents(createUncachedServiceClient(), params.days);
  return <AgentsOverview agents={agents} params={params} />;
}
