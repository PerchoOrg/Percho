/**
 * `/admin/leads` — the tour requests and messages that reach the signed-in
 * admin's agent account. Moved here from the agent dashboard when that was
 * removed (phase816): the iOS app's "Request a tour" still posts
 * `/api/leads`, and this is the one screen that lists what arrives.
 *
 * Server-side: fetch the leads (RLS scopes them to the signed-in agent),
 * hydrate as `initial` to the LeadsLive client component, which subscribes to
 * Realtime INSERT/UPDATE and polls as a fallback.
 */

import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { type LeadRow, LeadsLive } from './leads-live';

export const dynamic = 'force-dynamic';

export default async function LeadsPage() {
  const supabase = await createClient();
  // getSession() reads cookie locally (~5ms) instead of round-tripping
  // to Supabase to validate the JWT (~150ms). Middleware re-validates on each
  // request — page-level check is defense-in-depth, not the source of truth.
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user ?? null;
  if (!user) redirect('/auth/continue?redirect=%2Fadmin%2Fleads');

  const { data } = (await supabase
    .from('leads')
    .select(
      'id, name, email, phone, message, source, notified_at, followed_up_at, created_at, listing_id, community_id, listings(address, city, state, slug), communities(name, slug)',
    )
    .order('created_at', { ascending: false })
    .limit(200)) as { data: LeadRow[] | null };

  const initial = data ?? [];

  return (
    <div className="mx-auto max-w-5xl px-5 py-6 sm:px-8 sm:py-12">
      <LeadsLive initial={initial} />
    </div>
  );
}
