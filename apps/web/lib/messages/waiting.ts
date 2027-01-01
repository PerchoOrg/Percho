/**
 * What an agent writes to a client who has no account (phase1172). Owner,
 * 2026-12-22: 「没装app的也可以写 但是提示收不到 网页不负责对话 要对话需要下载」.
 *
 * It is kept in a thread with no buyer, of the name the agent knows the client
 * by — one per agent and name (`clientKey`: of their own list, for somebody who
 * made one from a link). Nobody is told of it and no page shows it. When
 * the client signs in and opens a list of theirs the list joins their own
 * thread with the agent (`claimPick`), and what waited goes with it.
 */
import { createUncachedServiceClient } from '@/lib/supabase/server';

const db = createUncachedServiceClient;

/** The thread that waits for this client (`clientKey`), if the agent has written to them. */
export async function waitingFor(agentId: string, key: string): Promise<string | null> {
  const { data, error } = await db()
    .from('agent_threads')
    .select('id')
    .eq('agent_id', agentId)
    .eq('client_key', key)
    .is('buyer_id', null)
    .maybeSingle();
  if (error) throw new Error(`agent_threads waiting: ${error.message}`);
  return data?.id ?? null;
}

/** Whether the agent has written to this client and it waits unread: the page of their list says so. */
export async function hasWaiting(agentId: string, key: string): Promise<boolean> {
  const { data, error } = await db()
    .from('agent_threads')
    .select('id, agent_messages(id)')
    .eq('agent_id', agentId)
    .eq('client_key', key)
    .is('buyer_id', null)
    .limit(1, { referencedTable: 'agent_messages' })
    .maybeSingle();
  if (error) throw new Error(`agent_threads waiting: ${error.message}`);
  return (data?.agent_messages.length ?? 0) > 0;
}

/** That thread, made at the first message; two phones at once get the same one. */
export async function openWaiting(agentId: string, key: string, name: string): Promise<string> {
  const known = await waitingFor(agentId, key);
  if (known) return known;
  const { data, error } = await db()
    .from('agent_threads')
    .insert({ agent_id: agentId, client_key: key, buyer_name: name.trim().slice(0, 80) })
    .select('id')
    .single();
  if (!error) return data.id;
  if (error.code !== '23505') throw new Error(`agent_threads waiting: ${error.message}`);
  const again = await waitingFor(agentId, key);
  if (!again) throw new Error('agent_threads waiting: taken, and not found');
  return again;
}

/** The client has an account now: what waited is in their thread, in its own time. */
export async function adoptWaiting(waitingId: string, intoThreadId: string): Promise<void> {
  const { error } = await db()
    .from('agent_messages')
    .update({ thread_id: intoThreadId })
    .eq('thread_id', waitingId);
  if (error) throw new Error(`agent_messages adopt: ${error.message}`);
  const { error: gone } = await db()
    .from('agent_threads')
    .delete()
    .eq('id', waitingId)
    .is('buyer_id', null);
  if (gone) throw new Error(`agent_threads adopt: ${gone.message}`);
}
