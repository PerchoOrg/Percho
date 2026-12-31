/**
 * Whose a tour request on a home with no Percho agent is (phase1614): the
 * agent the buyer is with, not Percho's own account. Owner, 2026-12-31:
 * 「修复」. Every home off the MLS feed is such a home.
 *
 * Signed in, it is the agent they dealt with last — whose Community Picks they
 * opened or followed, or who they write with. Signed out, the agent of the
 * list the phone opened last (`pickCode`). Null when there is neither; the
 * route then keeps it for Percho.
 */
import type { MobileUser } from '@/lib/agent-films/server';
import { createUncachedServiceClient } from '@/lib/supabase/server';

export type Contact = {
  agentId: string;
  /** The account behind the agent: nobody is their own agent. */
  agentUser: string | null;
  at: string;
};

/** The agent dealt with last, the buyer themself aside. */
export function lastAgent(contacts: readonly Contact[], buyerId: string | null): string | null {
  let last: Contact | null = null;
  for (const c of contacts) {
    if (buyerId !== null && c.agentUser === buyerId) continue;
    if (!last || Date.parse(c.at) > Date.parse(last.at)) last = c;
  }
  return last?.agentId ?? null;
}

async function contactsOf(user: MobileUser): Promise<Contact[]> {
  const db = createUncachedServiceClient();
  const list = 'community_picks!inner(agent_id, closed_at, agents!inner(user_id))';
  const [opened, followed, threads] = await Promise.all([
    db
      .from('community_pick_buyers')
      .select(`opened_at, ${list}`)
      .eq('user_id', user.id)
      .is('community_picks.closed_at', null),
    user.email
      ? db
          .from('community_pick_follows')
          .select(`created_at, ${list}`)
          .eq('email', user.email.trim().toLowerCase())
          .is('community_picks.closed_at', null)
      : null,
    db
      .from('agent_threads')
      .select('agent_id, created_at, agents!inner(user_id), agent_messages(created_at)')
      .eq('buyer_id', user.id)
      .is('buyer_blocked_at', null)
      .is('agent_blocked_at', null)
      .order('created_at', { referencedTable: 'agent_messages', ascending: false })
      .limit(1, { referencedTable: 'agent_messages' }),
  ]);
  const error = opened.error ?? followed?.error ?? threads.error;
  if (error) throw new Error(`the buyer's agents: ${error.message}`);
  const ofList = (at: string, p: { agent_id: string; agents: { user_id: string | null } }) => ({
    agentId: p.agent_id,
    agentUser: p.agents.user_id,
    at,
  });
  return [
    ...(opened.data ?? []).map((r) => ofList(r.opened_at, r.community_picks)),
    ...(followed?.data ?? []).map((r) => ofList(r.created_at, r.community_picks)),
    ...(threads.data ?? []).map((t) => ({
      agentId: t.agent_id,
      agentUser: t.agents.user_id,
      at: t.agent_messages[0]?.created_at ?? t.created_at,
    })),
  ];
}

export async function agentForBuyer(
  user: MobileUser | null,
  pickCode: string | null,
): Promise<string | null> {
  if (user) {
    const known = lastAgent(await contactsOf(user), user.id);
    if (known) return known;
  }
  if (!pickCode) return null;
  const { data, error } = await createUncachedServiceClient()
    .from('community_picks')
    .select('agent_id, created_at, agents!inner(user_id)')
    .eq('code', pickCode)
    .is('closed_at', null)
    .maybeSingle();
  if (error) throw new Error(`community_picks: ${error.message}`);
  if (!data) return null;
  return lastAgent(
    [{ agentId: data.agent_id, agentUser: data.agents.user_id, at: data.created_at }],
    user?.id ?? null,
  );
}
