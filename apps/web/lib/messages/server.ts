/**
 * Messages between buyers and agents, and an agent's clients (phase1137): the
 * reads and writes behind `/api/mobile/messages*` and
 * `/api/mobile/agent/clients*`. The rules are `./rules.ts`, the notices
 * `./notify.ts`.
 *
 * The tables have no client policies: every function takes the account or the
 * agent its route has verified, and reads and writes by it.
 */
import type { AgentRow, MobileUser } from '@/lib/agent-films/server';
import { publicCoverImageUrl } from '@/lib/communities/cover';
import { heldLists, partList, threadOf } from '@/lib/picks/people';
import {
  type PickListItem,
  listNames,
  listPicks,
  seeAnswers,
  threadLists,
} from '@/lib/picks/server';
import { siteOrigin } from '@/lib/share/app-links';
import type { Database, Json } from '@/lib/supabase/database.types';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import type { HomesSaid } from '@/lib/zod/community-picks';
import type { AgentMessage, BuyerMessage, ThreadAct } from '@/lib/zod/messages';
import type {
  AgentToConnect,
  BuyerThread,
  BuyerThreadPage,
  Client,
  ClientPage,
  FoundAgent,
  LastMessage,
  MessageAgent,
  MessagePlace,
} from '@percho/shared/messages';
import { homeExists, messageHomes } from './homes';
import { mediaCount, ownPath, shownMedia } from './media';
import { homesToThem, toAgent, toBuyer } from './notice';
import { type Side, accountEmail, afterwards, deliver, keepPick, tellOpen } from './notify';
import {
  type ClientGroup,
  type ThreadMessage,
  type WaitingName,
  blockedOf,
  clientGroups,
  clientOf,
  clientOrder,
  foundAgents,
  isUnread,
  nameKey,
  newestIn,
  samePerson,
  timeline,
} from './rules';
import { adoptWaiting, openWaiting } from './waiting';

type ThreadRow = Database['public']['Tables']['agent_threads']['Row'];

/** Messages a thread shows: the newest. */
const SHOWN = 500;

const THREAD_COLUMNS =
  'id, agent_id, buyer_id, buyer_name, client_key, buyer_read_at, agent_read_at, buyer_mailed_at, agent_mailed_at, buyer_blocked_at, agent_blocked_at, joined_at, created_at';
const AGENT_COLUMNS = 'id, name, brokerage, headshot_url, phone, email';
const LAST =
  'agent_messages(sender, body, question, listing_id, media, created_at, communities(name))';

/** The newest list sent in a conversation: by its agent, or by its buyer, an agent too (phase1669). */
const LAST_LIST = 'community_picks(title, opened_at, created_at, agent_id)';

const db = createUncachedServiceClient;

export type Sent = 'sent' | 'blocked' | 'not_found' | 'own' | 'no_thread';

const messageAgent = (
  a: Pick<AgentRow, 'id' | 'name' | 'brokerage' | 'headshot_url' | 'phone' | 'email'>,
): MessageAgent => ({
  id: a.id,
  name: a.name,
  brokerage: a.brokerage,
  photoUrl: a.headshot_url,
  phone: a.phone,
  email: a.email,
});

function lastOf(
  side: Side,
  messages: readonly {
    sender: string;
    body: string;
    question: string | null;
    listing_id: string | null;
    media: Json;
    created_at: string;
    communities: { name: string } | null;
  }[],
): LastMessage | null {
  const m = messages[0];
  const media = m ? mediaCount(m.media) : null;
  return m
    ? {
        mine: m.sender === side,
        body: m.body,
        question: m.question,
        community: m.communities?.name ?? null,
        ...(m.listing_id ? { home: true } : {}),
        ...(media ? { media } : {}),
        at: m.created_at,
      }
    : null;
}

async function messagesOf(threadId: string): Promise<ThreadMessage[]> {
  const { data, error } = await db()
    .from('agent_messages')
    .select('id, sender, body, question, community_id, listing_id, media, by_link, created_at')
    .eq('thread_id', threadId)
    .order('created_at', { ascending: false })
    .limit(SHOWN);
  if (error) throw new Error(`agent_messages: ${error.message}`);
  const origin = siteOrigin();
  return (data ?? []).reverse().map((m) => ({ ...m, media: shownMedia(origin, m.media) }));
}

/** The communities these messages were sent from, by id. */
async function placesOf(messages: readonly ThreadMessage[]): Promise<Map<string, MessagePlace>> {
  const ids = [...new Set(messages.flatMap((m) => m.community_id ?? []))];
  if (ids.length === 0) return new Map();
  const { data, error } = await db()
    .from('communities')
    .select('id, slug, name, city, state, cover_storage_path')
    .in('id', ids);
  if (error) throw new Error(`communities: ${error.message}`);
  return new Map(
    (data ?? []).map((c) => [
      c.id,
      {
        id: c.id,
        slug: c.slug,
        name: c.name,
        place: [c.city, c.state].filter(Boolean).join(', '),
        cover: c.cover_storage_path ? publicCoverImageUrl(c.cover_storage_path) : null,
      },
    ]),
  );
}

/** The homes these messages carry, by id. */
const homesOf = (messages: readonly ThreadMessage[]) =>
  messageHomes([...new Set(messages.flatMap((m) => m.listing_id ?? []))]);

/** A thread's messages as a side reads them, among its lists. */
async function shown(
  side: Side,
  messages: readonly ThreadMessage[],
  lists: Parameters<typeof timeline>[2],
) {
  const [places, homes] = await Promise.all([placesOf(messages), homesOf(messages)]);
  return timeline(side, messages, lists, places, homes);
}

/**
 * Whether what a message carries is there to be carried: the community and the
 * home exist, and every photo and video is one the sender uploaded.
 */
async function carries(
  senderId: string,
  input: {
    communityId?: string | undefined;
    listingId?: string | undefined;
    media?: { path: string }[] | undefined;
  },
) {
  if (input.media?.some((m) => !ownPath(senderId, m.path))) return false;
  const [place, home] = await Promise.all([
    input.communityId
      ? db().from('communities').select('id').eq('id', input.communityId).maybeSingle()
      : null,
    input.listingId ? homeExists(input.listingId) : true,
  ]);
  return home && (place === null || place.data !== null);
}

/** What a notice says of a message with no words of its own. */
function saidOf(input: {
  body: string;
  listingId?: string | undefined;
  media?: { kind: 'photo' | 'video' }[] | undefined;
}): string {
  if (input.body) return input.body;
  if (input.listingId) return 'Sent you a home.';
  if (!input.media) return 'Sent you a community.';
  const videos = input.media.filter((m) => m.kind === 'video').length;
  if (videos === 0) return input.media.length === 1 ? 'Sent you a photo.' : 'Sent you photos.';
  if (videos === input.media.length) return videos === 1 ? 'Sent you a video.' : 'Sent you videos.';
  return 'Sent you photos and videos.';
}

/** This side has the thread open: nothing in it is unread, and the next message may be mailed again. */
async function markRead(threadId: string, side: Side): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await db()
    .from('agent_threads')
    .update(
      side === 'buyer'
        ? { buyer_read_at: now, buyer_mailed_at: null }
        : { agent_read_at: now, agent_mailed_at: null },
    )
    .eq('id', threadId);
  if (error) throw new Error(`agent_threads read: ${error.message}`);
}

/** Saves a message once: the same id again, in the same thread, is the phone trying again. */
async function save(
  row: Database['public']['Tables']['agent_messages']['Insert'],
): Promise<'new' | 'again' | 'taken'> {
  const { error } = await db().from('agent_messages').insert(row);
  if (!error) return 'new';
  if (error.code !== '23505') throw new Error(`agent_messages insert: ${error.message}`);
  const { data } = await db()
    .from('agent_messages')
    .select('thread_id, sender')
    .eq('id', row.id)
    .maybeSingle();
  return data?.thread_id === row.thread_id && data.sender === row.sender ? 'again' : 'taken';
}

/** Blocks, unblocks, or reports to Percho what the thread's last messages say. */
async function act(
  thread: ThreadRow,
  side: Side,
  user: MobileUser,
  what: ThreadAct,
): Promise<void> {
  if (what.action === 'report') {
    const lines = (await messagesOf(thread.id))
      .slice(-6)
      .map((m) => `${m.sender}: ${m.body.slice(0, 500)}`);
    const { error } = await db()
      .from('app_feedback')
      .insert({
        kind: 'problem',
        screen: 'messages',
        body: [`A ${side} reported this conversation (${thread.id}).`, '', ...lines].join('\n'),
        email: user.email,
        user_id: user.id,
        install_id: what.installId,
      });
    if (error) throw new Error(`app_feedback: ${error.message}`);
    return;
  }
  const at = what.action === 'block' ? new Date().toISOString() : null;
  const { error } = await db()
    .from('agent_threads')
    .update(side === 'buyer' ? { buyer_blocked_at: at } : { agent_blocked_at: at })
    .eq('id', thread.id);
  if (error) throw new Error(`agent_threads block: ${error.message}`);
}

// ─── The buyer ───────────────────────────────────────────────────────────────

/**
 * The agents a buyer can write to without a card to tap (phase1151): those
 * with a Spotlight that is live, switched on and shown under their name, and
 * an account to answer from. What it tells of them is what their Spotlight's
 * card already does (`spotlightCredits`).
 */
export async function agentsToFind(): Promise<FoundAgent[]> {
  const { data, error } = await db()
    .from('agent_films')
    .select(`live_at, agents(user_id, ${AGENT_COLUMNS}), communities(id, name, city, state)`)
    .eq('status', 'live')
    .eq('active', true)
    .eq('show_name', true)
    .order('live_at', { ascending: false })
    .limit(500);
  if (error) throw new Error(`agent_films: ${error.message}`);
  return foundAgents(
    (data ?? []).flatMap((f) =>
      f.agents?.user_id && f.communities
        ? [
            {
              agent: messageAgent(f.agents),
              community: {
                id: f.communities.id,
                name: f.communities.name,
                place: [f.communities.city, f.communities.state].filter(Boolean).join(', '),
              },
            },
          ]
        : [],
    ),
  );
}

/** The buyer's conversations, the most recent first. */
export async function buyerThreads(userId: string): Promise<BuyerThread[]> {
  const { data, error } = await db()
    .from('agent_threads')
    .select(`id, buyer_read_at, joined_at, agents(${AGENT_COLUMNS}), ${LAST}, ${LAST_LIST}`)
    .eq('buyer_id', userId)
    .order('created_at', { referencedTable: 'agent_messages', ascending: false })
    .limit(1, { referencedTable: 'agent_messages' })
    .eq('community_picks.draft', false)
    .is('community_picks.closed_at', null)
    .order('created_at', { referencedTable: 'community_picks', ascending: false })
    .limit(1, { referencedTable: 'community_picks' })
    .limit(200);
  if (error) throw new Error(`agent_threads: ${error.message}`);
  return (data ?? [])
    .flatMap((t): BuyerThread[] => {
      const list = t.community_picks[0];
      const { last, opened } = newestIn(
        lastOf('buyer', t.agent_messages),
        list && { ...list, mine: list.agent_id !== t.agents?.id },
        t.joined_at,
      );
      return last && t.agents
        ? [
            {
              id: t.id,
              agent: messageAgent(t.agents),
              last,
              unread: !opened && isUnread(last, t.buyer_read_at),
            },
          ]
        : [];
    })
    .sort((a, b) => Date.parse(b.last.at) - Date.parse(a.last.at));
}

/** One conversation as the buyer reads it; reading it marks it read. */
export async function buyerThread(
  userId: string,
  threadId: string,
): Promise<BuyerThreadPage | null> {
  const { data: t, error } = await db()
    .from('agent_threads')
    .select(`${THREAD_COLUMNS}, agents(${AGENT_COLUMNS})`)
    .eq('id', threadId)
    .eq('buyer_id', userId)
    .maybeSingle();
  if (error) throw new Error(`agent_threads: ${error.message}`);
  if (!t?.agents) return null;
  const [messages, lists] = await Promise.all([
    messagesOf(t.id),
    threadLists({ threadId: t.id }),
    markRead(t.id, 'buyer'),
  ]);
  return {
    id: t.id,
    agent: messageAgent(t.agents),
    blocked: blockedOf('buyer', t),
    items: await shown('buyer', messages, lists),
  };
}

/** The agent a code or a link of theirs names (phase1636); null without an account to answer from. */
export async function agentToConnect(slug: string): Promise<AgentToConnect | null> {
  const a = await agentBySlug(slug);
  return a && { id: a.id, name: a.name, brokerage: a.brokerage, photoUrl: a.headshot_url };
}

async function agentBySlug(slug: string) {
  const { data, error } = await db()
    .from('agents')
    .select('id, name, brokerage, headshot_url, user_id')
    .eq('slug', slug)
    .not('user_id', 'is', null)
    .maybeSingle();
  if (error) throw new Error(`agents: ${error.message}`);
  return data;
}

/**
 * A buyer pointed their camera at an agent's code, or opened the link behind it
 * (phase1636): they have a conversation from now on, and are the agent's client
 * before anything is said or sent in it.
 */
export async function connectTo(
  user: MobileUser,
  slug: string,
): Promise<{ threadId: string } | 'own' | null> {
  const agent = await agentBySlug(slug);
  if (!agent) return null;
  if (agent.user_id === user.id) return 'own';
  const threadId = await threadOf(agent.id, user);
  const [messages, lists] = await Promise.all([
    db().from('agent_messages').select('id').eq('thread_id', threadId).limit(1),
    db().from('community_picks').select('id').eq('thread_id', threadId).limit(1),
  ]);
  // Known to each other already: the code is only a way to the conversation.
  if (messages.data?.length === 0 && lists.data?.length === 0) {
    const { error } = await db()
      .from('agent_threads')
      .update({ joined_at: new Date().toISOString() })
      .eq('id', threadId)
      .is('joined_at', null);
    if (error) throw new Error(`agent_threads joined: ${error.message}`);
  }
  return { threadId };
}

/** A buyer's message to an agent: the first one starts their conversation. */
export async function sendAsBuyer(
  user: MobileUser,
  input: BuyerMessage,
): Promise<{ result: Sent; threadId?: string }> {
  const { data: agent, error: agentError } = await db()
    .from('agents')
    .select('id, name, email, user_id')
    .eq('id', input.agentId)
    .maybeSingle();
  if (agentError) throw new Error(`agents: ${agentError.message}`);
  const agentUser = agent?.user_id;
  if (!agent || !agentUser) return { result: 'not_found' };
  if (agentUser === user.id) return { result: 'own' };
  if (!(await carries(user.id, input))) return { result: 'not_found' };

  const { data: thread, error } = await db()
    .from('agent_threads')
    .upsert(
      {
        agent_id: agent.id,
        buyer_id: user.id,
        ...(user.name ? { buyer_name: user.name } : {}),
      },
      { onConflict: 'agent_id,buyer_id' },
    )
    .select(THREAD_COLUMNS)
    .single();
  if (error) throw new Error(`agent_threads: ${error.message}`);
  if (blockedOf('buyer', thread)) return { result: 'blocked', threadId: thread.id };

  const saved = await save({
    id: input.id,
    thread_id: thread.id,
    sender: 'buyer',
    body: input.body,
    question: input.question ?? null,
    community_id: input.communityId ?? null,
    listing_id: input.listingId ?? null,
    media: input.media ?? [],
  });
  if (saved === 'taken') return { result: 'not_found' };
  if (saved === 'new') {
    tellOpen(thread.id);
    afterwards('to agent', async () => {
      const place = input.communityId
        ? (await db().from('communities').select('name').eq('id', input.communityId).maybeSingle())
            .data
        : null;
      const group = clientOf(
        clientGroups([{ id: thread.id, buyerName: thread.buyer_name }], await listNames(agent.id)),
        thread.id,
      );
      await deliver({
        userId: agentUser,
        to: agent.email,
        once: { threadId: thread.id, side: 'agent' },
        notice: toAgent({
          origin: siteOrigin(),
          threadId: thread.id,
          name: group?.name ?? 'A buyer',
          community: place?.name ?? null,
          body: saidOf(input),
        }),
      });
    });
  }
  return { result: 'sent', threadId: thread.id };
}

export async function actAsBuyer(
  user: MobileUser,
  threadId: string,
  what: ThreadAct,
): Promise<boolean> {
  const { data: t, error } = await db()
    .from('agent_threads')
    .select(THREAD_COLUMNS)
    .eq('id', threadId)
    .eq('buyer_id', user.id)
    .maybeSingle();
  if (error) throw new Error(`agent_threads: ${error.message}`);
  if (!t) return false;
  await act(t, 'buyer', user, what);
  return true;
}

// ─── The agent ───────────────────────────────────────────────────────────────

type OwnThread = ThreadRow & {
  last: LastMessage | null;
  /** That is a list another agent sent them here, and they have looked at it. */
  opened: boolean;
};

async function ownThreads(agentId: string): Promise<OwnThread[]> {
  const { data, error } = await db()
    .from('agent_threads')
    .select(`${THREAD_COLUMNS}, ${LAST}, ${LAST_LIST}`)
    .eq('agent_id', agentId)
    .order('created_at', { ascending: false })
    .order('created_at', { referencedTable: 'agent_messages', ascending: false })
    .limit(1, { referencedTable: 'agent_messages' })
    // The agent's own lists are on their client's row apart.
    .neq('community_picks.agent_id', agentId)
    .eq('community_picks.draft', false)
    .is('community_picks.closed_at', null)
    .order('created_at', { referencedTable: 'community_picks', ascending: false })
    .limit(1, { referencedTable: 'community_picks' })
    .limit(500);
  if (error) throw new Error(`agent_threads: ${error.message}`);
  return (data ?? []).map(({ agent_messages, community_picks, ...t }) => ({
    ...t,
    ...newestIn(lastOf('agent', agent_messages), community_picks[0]),
  }));
}

function toClient(
  { waitingId, waitingKey: _, unseen, ...group }: ClientGroup,
  threads: readonly OwnThread[],
): Client {
  const t = threads.find((x) => x.id === (group.threadId ?? waitingId));
  // Written before they had an account, and not opened yet: it may be the newest still.
  const waiting = group.threadId ? threads.find((x) => x.id === waitingId)?.last : null;
  const last = t?.last ?? null;
  return {
    ...group,
    last: waiting && (!last || Date.parse(waiting.at) > Date.parse(last.at)) ? waiting : last,
    unread: unseen || (t ? !t.opened && isUnread(last, t.agent_read_at) : false),
    ...(t?.joined_at ? { joinedAt: t.joined_at } : {}),
  };
}

/** The agent's clients: the threads with an account, the lists, and what waits for a name. */
const groupsOf = (threads: readonly OwnThread[], lists: Parameters<typeof clientGroups>[1]) =>
  clientGroups(
    threads.filter((t) => t.buyer_id !== null).map((t) => ({ id: t.id, buyerName: t.buyer_name })),
    lists,
    threads.flatMap((t): WaitingName[] =>
      t.buyer_id === null && t.client_key
        ? [{ id: t.id, key: t.client_key, name: t.buyer_name ?? '' }]
        : [],
    ),
  );

/** An agent's clients, who waits first, and every list of theirs. */
export async function agentClients(
  agentId: string,
): Promise<{ clients: Client[]; picks: PickListItem[] }> {
  const [threads, picks] = await Promise.all([ownThreads(agentId), listPicks(agentId)]);
  const rows = groupsOf(
    threads,
    // A link for several people is nobody's own list (phase1636), and one sent
    // to an agent the agent writes to is in that conversation (phase1669).
    picks.filter((p) => !p.shared && !p.withAgent),
  )
    .map((g) => toClient(g, threads))
    // An account that did no more than start a conversation, or whose lists are
    // gone. One that came by the agent's own link is theirs from that moment.
    .filter((c) => c.last || c.pickIds.length > 0 || c.joinedAt)
    .map((client) => {
      const own = picks.filter((p) => client.pickIds.includes(p.id));
      const times = [
        client.last?.at,
        client.joinedAt,
        ...own.flatMap((p) => [p.createdAt, p.openedAt]),
      ].flatMap((t) => t ?? []);
      return {
        client,
        newHomes: own.reduce((n, p) => n + p.newHomes, 0),
        at: times.reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a), '1970-01-01T00:00:00Z'),
      };
    });
  return { clients: rows.sort(clientOrder).map((r) => r.client), picks };
}

/** Which of the agent's clients a key names, with their thread. */
async function findClient(agentId: string, key: string) {
  const [threads, lists] = await Promise.all([ownThreads(agentId), listNames(agentId)]);
  const groups = groupsOf(threads, lists);
  const group = clientOf(groups, key);
  if (!group) return null;
  return {
    groups,
    client: toClient(group, threads),
    thread: threads.find((t) => t.id === group.threadId) ?? null,
    /** What was written to them while they have no account. */
    waiting: threads.find((t) => t.id === group.waitingId) ?? null,
    waitingKey: group.waitingKey,
  };
}

/** The lists of the client a key names; null when it names none of the agent's. */
export async function clientLists(agentId: string, key: string): Promise<string[] | null> {
  return (await findClient(agentId, key))?.client.pickIds ?? null;
}

/** One client as the agent reads them: their messages are read by it, and a shortlist of theirs seen. */
export async function clientPage(
  agentId: string,
  key: string,
): Promise<(ClientPage & { picks: PickListItem[] }) | null> {
  const found = await findClient(agentId, key);
  if (!found) return null;
  const { client, thread, waiting, groups } = found;
  const [said, unopened, lists, inThread, picks, joined] = await Promise.all([
    thread ? messagesOf(thread.id) : [],
    waiting ? messagesOf(waiting.id) : [],
    threadLists({ ids: client.pickIds }),
    thread ? threadLists({ threadId: thread.id }) : [],
    listPicks(agentId, client.pickIds),
    thread ? joinedBy(thread, client) : null,
    thread ? markRead(thread.id, 'agent') : null,
    client.unread ? seeAnswers(client.pickIds) : null,
  ]);
  const messages = [
    ...said,
    // Said so only where others went through: with no account none has.
    ...unopened.map((m) => (thread ? { ...m, waiting: true } : m)),
  ];
  return {
    client: { ...client, unread: false },
    blocked: thread ? blockedOf('agent', thread) : null,
    items: await shown('agent', messages, [
      ...lists,
      // What the client, an agent too, sent this one (phase1669).
      ...inThread.filter((l) => l.from === 'buyer'),
    ]),
    joins: thread
      ? groups.filter((g) => !g.threadId).map((g) => ({ key: g.key, name: g.name }))
      : [],
    joined,
    picks,
  };
}

/** How the account of this conversation came to be the agent's client (phase1636). */
async function joinedBy(
  thread: OwnThread,
  client: Pick<Client, 'name' | 'pickIds'>,
): Promise<ClientPage['joined']> {
  const { data, error } = await db()
    .from('community_picks')
    .select('claimed_at, self_made')
    .in('id', client.pickIds)
    .not('claimed_at', 'is', null)
    .order('claimed_at')
    .limit(20);
  if (error) throw new Error(`community_picks joined: ${error.message}`);
  const name = thread.buyer_name;
  const list = data?.[0];
  if (list?.claimed_at) {
    return {
      name,
      at: list.claimed_at,
      by: 'picks',
      // A name they gave themselves is theirs; one the agent typed may not be.
      doubt: (data ?? []).some((l) => !l.self_made) && !samePerson(name, client.name),
    };
  }
  return thread.joined_at ? { name, at: thread.joined_at, by: 'link', doubt: false } : null;
}

export async function sendAsAgent(
  agent: AgentRow,
  /** The agent's own account: what they send is under its folder. */
  userId: string,
  key: string,
  input: AgentMessage,
): Promise<Sent> {
  const found = await findClient(agent.id, key);
  if (!found) return 'not_found';
  const { thread, client, waitingKey } = found;
  if (thread && blockedOf('agent', thread)) return 'blocked';
  if (!(await carries(userId, input))) return 'not_found';
  // A client with no account: it waits for them, and nobody is told (phase1172).
  const saved = await save({
    id: input.id,
    thread_id: thread?.id ?? (await openWaiting(agent.id, waitingKey, client.name)),
    sender: 'agent',
    body: input.body,
    community_id: input.communityId ?? null,
    listing_id: input.listingId ?? null,
    media: input.media ?? [],
    // Passed on by the agent themselves: the record of it, with no notice of ours.
    by_link: input.quiet === true,
  });
  if (saved === 'taken') return 'not_found';
  const buyerId = thread?.buyer_id;
  if (saved === 'new' && thread) tellOpen(thread.id);
  if (saved === 'new' && thread && buyerId && !input.quiet) {
    afterwards('to buyer', async () =>
      deliver({
        userId: buyerId,
        to: await accountEmail(buyerId),
        once: { threadId: thread.id, side: 'buyer' },
        notice: toBuyer({
          origin: siteOrigin(),
          threadId: thread.id,
          agentName: agent.name,
          agentEmail: agent.email,
          body: saidOf(input),
        }),
      }),
    );
  }
  return 'sent';
}

/**
 * New homes of a list into the conversation it is in (phase1672; owner, 「做」 on
 * `/demos/new-homes-v1`): the agent's line, then each home as a card of its
 * own, as Homes for sale sends them, and one notice for it all. The line had
 * gone alone and pointed at a list that stands over it.
 *
 * They are written in one piece, each a millisecond after the last, which is
 * the order they are read in. Sent again after a failure, what is there already
 * stays as it is and is not told of twice.
 */
export async function sayHomes(
  agent: Pick<AgentRow, 'id' | 'name' | 'email'>,
  pickId: string,
  say: HomesSaid,
): Promise<Sent> {
  const { data: list, error } = await db()
    .from('community_picks')
    .select(`code, title, agent_threads(${THREAD_COLUMNS}, agents(user_id, email))`)
    .eq('id', pickId)
    .eq('agent_id', agent.id)
    .maybeSingle();
  if (error) throw new Error(`community_picks: ${error.message}`);
  if (!list) return 'not_found';
  const thread = list.agent_threads;
  if (!thread) return 'no_thread';
  // In a conversation with another agent the list's maker is the buyer (phase1669).
  const side: Side = thread.agent_id === agent.id ? 'agent' : 'buyer';
  if (blockedOf(side, thread)) return 'blocked';
  const there = await Promise.all(say.homes.map((h) => homeExists(h.listingId)));
  if (there.includes(false)) return 'not_found';

  const now = Date.now();
  const { data: written, error: saveError } = await db()
    .from('agent_messages')
    .upsert(
      [
        ...(say.body ? [{ id: say.id, body: say.body, listing_id: null }] : []),
        ...say.homes.map((h) => ({ id: h.id, body: '', listing_id: h.listingId })),
      ].map((m, i) => ({
        ...m,
        thread_id: thread.id,
        sender: side,
        created_at: new Date(now + i).toISOString(),
      })),
      { onConflict: 'id', ignoreDuplicates: true },
    )
    .select('id');
  if (saveError) throw new Error(`agent_messages homes: ${saveError.message}`);
  if (!written || written.length === 0) return 'sent';

  tellOpen(thread.id);
  afterwards('homes', async () => {
    const userId = side === 'agent' ? thread.buyer_id : thread.agents?.user_id;
    if (!userId) return;
    if (side === 'agent') await keepPick(pickId, userId);
    await deliver({
      userId,
      to: side === 'agent' ? await accountEmail(userId) : (thread.agents?.email ?? null),
      notice: homesToThem({
        origin: siteOrigin(),
        pickId,
        code: list.code,
        title: list.title,
        agentName: agent.name,
        agentEmail: agent.email,
        homes: say.homes.length,
        line: say.body,
        threadId: thread.id,
        path: side === 'agent' ? `/messages/${thread.id}` : `/agent/clients/${thread.id}`,
      }),
    });
  });
  return 'sent';
}

/**
 * Blocks, unblocks, reports — or says that a client the agent knows by name is
 * this one: that name's lists join this client's messages. Or (phase1636) that
 * the account is not the client whose link it opened: the client's lists wait
 * for the client again, and the account is a client of its own with what it
 * answered.
 */
export async function actAsAgent(
  agentId: string,
  user: MobileUser,
  key: string,
  what: ThreadAct | { action: 'join'; key: string } | { action: 'part' },
): Promise<Sent> {
  const found = await findClient(agentId, key);
  if (!found) return 'not_found';
  if (!found.thread) return 'no_thread';
  if (what.action === 'part') {
    const buyerId = found.thread.buyer_id;
    if (!buyerId) return 'no_thread';
    const theirs = (await heldLists(found.client.pickIds)).filter(
      (l) =>
        l.holder === buyerId &&
        !l.self_made &&
        nameKey(l.client_name) === nameKey(found.client.name),
    );
    for (const list of theirs) {
      await partList(list, { id: buyerId, name: found.thread.buyer_name });
    }
    return 'sent';
  }
  if (what.action !== 'join') {
    await act(found.thread, 'agent', user, what);
    return 'sent';
  }
  const other = clientOf(found.groups, what.key);
  if (!other || other.threadId) return 'not_found';
  if (other.pickIds.length > 0) {
    const { error } = await db()
      .from('community_picks')
      .update({ thread_id: found.thread.id })
      .eq('agent_id', agentId)
      .in('id', other.pickIds);
    if (error) throw new Error(`community_picks join: ${error.message}`);
  }
  if (other.waitingId) await adoptWaiting(other.waitingId, found.thread.id);
  return 'sent';
}
