/**
 * What makes a client, and what a thread shows (phase1137). Pure; the reads
 * and writes are `./server.ts`.
 *
 * Owner, 2026-12-21: 「对于agent 应该有一个板块是专门维护clients的 community
 * picks and messages 这两个功能有没有合并的可能性？好吗？」 — a client is one
 * person: their thread and the lists made for them.
 */
import type {
  Blocked,
  Client,
  FoundAgent,
  LastMessage,
  MessageAgent,
  MessageHome,
  MessageMedia,
  MessagePlace,
  ThreadItem,
} from '@percho/shared/messages';
import { greetingName, placesWords } from '@percho/shared/picks';

/** A name as two typings of it are compared. */
export const nameKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

export type ThreadName = { id: string; buyerName: string | null };
export type ListName = {
  id: string;
  clientName: string;
  threadId: string | null;
  /** Its person has an account and has not said their name (phase1636). */
  unnamed?: boolean;
  /** Its person made it from a link, and the name on it is the one they gave. */
  selfMade?: boolean;
  /** A shortlist the agent has not looked at, where no conversation holds it (phase1646). */
  unseen?: boolean;
};

/**
 * Who a list is for, as what an agent wrote to them is kept. A client is the
 * name their agent typed. Somebody who made their own list from a link is that
 * list and nobody else (phase1645): they may have given any name, a client's
 * too, and the client's letter is not theirs for it.
 */
export const clientKey = (l: Pick<ListName, 'id' | 'clientName' | 'selfMade'>): string =>
  l.selfMade ? `list:${l.id}` : nameKey(l.clientName);

/** What an agent wrote to a client with no account (phase1172): `key` is their `clientKey`. */
export type WaitingName = { id: string; key: string; name: string };
export type ClientGroup = Pick<Client, 'key' | 'name' | 'threadId' | 'pickIds' | 'selfNamed'> & {
  /** The thread that holds what was written to them while they have no account. */
  waitingId: string | null;
  /** What that thread goes by, and would if there were one. */
  waitingKey: string;
  /** One of their lists has a shortlist the agent has not looked at. */
  unseen: boolean;
};

/**
 * One row per person. A list belongs to the thread it points at; one that
 * points at none goes by the name typed on it — to the thread that name's
 * other lists point at, when they all point at the same one, else to a row of
 * that name. `lists` newest first: the newest says what the client is called.
 * What was written to a name with no account stands in that name's row, which
 * it keeps when the last list of theirs is gone — and beside their own thread
 * once they have one, until they open it (phase1636). A name somebody gave
 * themselves brings nothing of another's to them (`clientKey`).
 */
export function clientGroups(
  threads: readonly ThreadName[],
  lists: readonly ListName[],
  waiting: readonly WaitingName[] = [],
): ClientGroup[] {
  const known = new Set(threads.map((t) => t.id));
  const threadsByName = new Map<string, Set<string>>();
  for (const l of lists) {
    if (!l.threadId || !known.has(l.threadId) || l.unnamed) continue;
    const key = clientKey(l);
    threadsByName.set(key, (threadsByName.get(key) ?? new Set()).add(l.threadId));
  }
  const byThread = new Map<string, ListName[]>();
  const byName = new Map<string, ListName[]>();
  for (const l of lists) {
    if (l.unnamed && !l.threadId) continue;
    const named = l.unnamed ? [] : [...(threadsByName.get(clientKey(l)) ?? [])];
    const thread =
      l.threadId && known.has(l.threadId) ? l.threadId : named.length === 1 ? named[0] : undefined;
    const [into, key] = thread ? [byThread, thread] : [byName, clientKey(l)];
    into.set(key, [...(into.get(key) ?? []), l]);
  }
  const waitingOf = new Map(waiting.map((w) => [w.key, w]));
  // A name that is one thread's has what waits for it there.
  const waitingIn = new Map(
    waiting.flatMap((w) => {
      const named = [...(threadsByName.get(w.key) ?? [])];
      return named.length === 1 && named[0] && !byName.has(w.key) ? [[named[0], w] as const] : [];
    }),
  );
  return [
    ...threads.map((t): ClientGroup => {
      const own = byThread.get(t.id) ?? [];
      // The agent's own word for them before one they gave themselves.
      const called = own.find((l) => !l.unnamed && !l.selfMade);
      const waits = waitingIn.get(t.id);
      return {
        key: t.id,
        threadId: t.id,
        waitingId: waits?.id ?? null,
        waitingKey: waits?.key ?? '',
        name: (called ?? own.find((l) => !l.unnamed))?.clientName ?? t.buyerName ?? 'A buyer',
        pickIds: own.map((l) => l.id),
        unseen: own.some((l) => l.unseen),
        ...(called ? {} : { selfNamed: true }),
      };
    }),
    ...[...byName].flatMap(([key, own]): ClientGroup[] =>
      own[0]
        ? [
            {
              key: own[0].id,
              threadId: null,
              waitingId: waitingOf.get(key)?.id ?? null,
              waitingKey: key,
              name: own[0].clientName,
              pickIds: own.map((l) => l.id),
              unseen: own.some((l) => l.unseen),
              ...(own[0].selfMade ? { selfNamed: true } : {}),
            },
          ]
        : [],
    ),
    ...waiting
      .filter((w) => !byName.has(w.key) && ![...waitingIn.values()].includes(w))
      .map(
        (w): ClientGroup => ({
          key: w.id,
          threadId: null,
          waitingId: w.id,
          waitingKey: w.key,
          name: w.name,
          pickIds: [],
          unseen: false,
        }),
      ),
  ];
}

/** The client a key names: a thread's id, or any list of theirs. */
export const clientOf = <C extends Pick<Client, 'key' | 'pickIds'>>(
  clients: readonly C[],
  key: string,
): C | null =>
  clients.find((c) => c.key === key) ?? clients.find((c) => c.pickIds.includes(key)) ?? null;

/** What a shortlist's message is kept under (`question`): the app's own words, read in each side's language. */
export const SHORTLIST = 'shortlist';

/** "My shortlist" and the places under each answer, a line an answer. */
export function shortlistWords(
  answers: readonly { name: string; verdict: 'like' | 'maybe' | 'pass' | null }[],
): string {
  const line = (verdict: 'like' | 'maybe' | 'pass', what: string) => {
    const names = answers.filter((a) => a.verdict === verdict).map((a) => a.name);
    return names.length > 0 ? [`${what}: ${names.join(', ')}`] : [];
  };
  return [
    'My shortlist',
    ...line('like', '♥'),
    ...line('maybe', 'Maybe'),
    ...line('pass', 'Not for us'),
  ].join('\n');
}

/**
 * Who is waiting comes first — a message not read, then one not answered,
 * then new homes to send — and in each the most recent.
 */
export function clientOrder(
  a: { client: Client; newHomes: number; at: string },
  b: { client: Client; newHomes: number; at: string },
): number {
  const rank = (c: typeof a) =>
    c.client.unread ? 0 : c.client.last && !c.client.last.mine ? 1 : c.newHomes > 0 ? 2 : 3;
  return rank(a) - rank(b) || Date.parse(b.at) - Date.parse(a.at);
}

/** Newer than when the reader last had the thread open, and not their own. */
export const isUnread = (last: LastMessage | null, readAt: string | null): boolean =>
  last !== null && !last.mine && (!readAt || Date.parse(last.at) > Date.parse(readAt));

/**
 * To when the agent has read a conversation, once a shortlist sent before it
 * was there joins it (phase1646): one they looked at on the client's page is
 * not unread again. Null leaves that as it is — they have not looked at it, or
 * another message of the client's waits. `last` is the newest before it joined.
 */
export function readToWith(
  shortlist: { sentAt: string; seenAt: string },
  readAt: string | null,
  last: { sender: string; created_at: string } | undefined,
): string | null {
  const after = (a: string, b: string | null) => b === null || Date.parse(a) > Date.parse(b);
  if (after(shortlist.sentAt, shortlist.seenAt)) return null;
  if (last?.sender === 'buyer' && after(last.created_at, readAt)) return null;
  return after(shortlist.seenAt, readAt) ? shortlist.seenAt : null;
}

/** A conversation begun by the agent's own code, with nothing in it yet: the app's words. */
export const CONNECTED = "You're connected";

/**
 * The newest thing in a conversation: a message, or a Community Picks list
 * sent in it, by its title (phase1636; owner, of a list that had reached him and was
 * nowhere in Messages: 「在我和张岩的这个对话里也没有看到这个 Community Pics 的
 * 记录」). `opened`: it is a list they have looked at already, or their own. With
 * neither, one begun by the agent's own code says that they are connected.
 */
export function newestIn(
  message: LastMessage | null,
  list: { title: string; opened_at: string | null; created_at: string; mine?: boolean } | undefined,
  joinedAt: string | null = null,
): { last: LastMessage | null; opened: boolean } {
  if (!message && !list && joinedAt) {
    const last = { mine: false, body: CONNECTED, question: 'connected', community: null };
    return { last: { ...last, at: joinedAt }, opened: true };
  }
  if (!list || (message && Date.parse(message.at) >= Date.parse(list.created_at))) {
    return { last: message, opened: false };
  }
  const mine = list.mine === true;
  return {
    last: { mine, body: list.title, question: null, community: null, at: list.created_at },
    opened: mine || list.opened_at !== null,
  };
}

export function blockedOf(
  side: 'buyer' | 'agent',
  t: { buyer_blocked_at: string | null; agent_blocked_at: string | null },
): Blocked {
  const mine = side === 'buyer' ? t.buyer_blocked_at : t.agent_blocked_at;
  const theirs = side === 'buyer' ? t.agent_blocked_at : t.buyer_blocked_at;
  return mine ? 'me' : theirs ? 'them' : null;
}

/**
 * Whether an account plainly goes by the client's name. It decides nothing of
 * who is connected (phase1636; owner: 「你可以叫任何名字」): only whether the agent
 * is asked "Not Lily?" beside the account's own name. One with no name on it
 * cannot be told from another.
 */
export function samePerson(accountName: string | null, clientName: string): boolean {
  if (!accountName?.trim()) return false;
  const first = nameKey(accountName).split(' ')[0] ?? '';
  // "Lily & Tom Chen": either of them.
  return nameKey(greetingName(clientName)).split(' ').includes(first);
}

export type ThreadMessage = {
  id: string;
  sender: string;
  body: string;
  question: string | null;
  community_id: string | null;
  listing_id: string | null;
  /** Its photos and videos, as a conversation shows them. */
  media: MessageMedia[];
  by_link: boolean;
  created_at: string;
  /** Written before they had an account, and not opened by them yet (phase1636). */
  waiting?: boolean;
};

/** A list as a thread shows it (`threadLists` in `lib/picks/server.ts`). */
export type ThreadList = {
  id: string;
  /**
   * Who made it: the agent of this conversation — or its buyer, who is an agent
   * themselves and sent it to this one (phase1669).
   */
  from: 'buyer' | 'agent';
  code: string;
  title: string;
  communities: number;
  cities: number;
  draft: boolean;
  closed: boolean;
  openedAt: string | null;
  createdAt: string;
  places: { id: string; name: string | null; cover: string | null }[];
  answers: {
    placeId: string;
    answer: 'like' | 'maybe' | 'pass' | null;
    /** "Too far" */
    reason: string | null;
    note: string | null;
    at: string;
  }[];
};

/**
 * A thread in time: the messages, the lists, and what the one they were made
 * for did with them. That one sees their own notes but no line about their own
 * hearts, no list that is closed, and not that the other can see they opened it.
 *
 * A list made and not yet sent is in nobody's thread (phase1179; owner, of a
 * draft's card standing in the conversation: 「即使没有点击send link 这个message
 * 还是会在站内发出去 这是不准确的 存草稿就好」): it is a draft, on Community Picks.
 */
export function timeline(
  side: 'buyer' | 'agent',
  messages: readonly ThreadMessage[],
  lists: readonly ThreadList[],
  places: ReadonlyMap<string, MessagePlace>,
  homes: ReadonlyMap<string, MessageHome> = new Map(),
): ThreadItem[] {
  const shown = lists.filter((l) => !l.draft && (l.from === side || !l.closed));
  const items: ThreadItem[] = [
    ...shown.flatMap((l): ThreadItem[] => {
      const mine = l.from === side;
      const answerOf = new Map(l.answers.map((a) => [a.placeId, a]));
      return [
        {
          kind: 'picks',
          id: l.id,
          mine,
          code: l.code,
          title: l.title,
          places: placesWords(l.communities, l.cities),
          draft: l.draft,
          closed: l.closed,
          openedAt: mine ? l.openedAt : null,
          marks: l.places.map((p) => ({
            id: p.id,
            cover: p.cover,
            answer: answerOf.get(p.id)?.answer ?? null,
          })),
          at: l.createdAt,
        },
        ...l.places.flatMap((p): ThreadItem[] => {
          const a = answerOf.get(p.id);
          if (!a || !p.name) return [];
          return [
            ...(mine && a.answer
              ? [
                  {
                    kind: 'act' as const,
                    id: `${l.id}:${p.id}`,
                    answer: a.answer,
                    name: p.name,
                    reason: a.reason,
                    at: a.at,
                  },
                ]
              : []),
            ...(a.note
              ? [
                  {
                    kind: 'note' as const,
                    id: `${l.id}:${p.id}:note`,
                    mine: !mine,
                    body: a.note,
                    name: p.name,
                    at: a.at,
                  },
                ]
              : []),
          ];
        }),
      ];
    }),
    ...messages.map(
      (m): ThreadItem => ({
        kind: 'message',
        id: m.id,
        mine: m.sender === side,
        body: m.body,
        question: m.question,
        community: (m.community_id && places.get(m.community_id)) || null,
        home: (m.listing_id && homes.get(m.listing_id)) || null,
        ...(m.media.length > 0 ? { media: m.media } : {}),
        ...(m.by_link ? { byLink: true } : {}),
        ...(m.waiting ? { waiting: true } : {}),
        at: m.created_at,
      }),
    ),
  ];
  return items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => Date.parse(a.item.at) - Date.parse(b.item.at) || a.i - b.i)
    .map((x) => x.item);
}

/**
 * The agents a buyer can find (phase1151; owner 2026-12-22: 「message是空的时候
 * 有没有办法搜索agent 然后说话？」, then 「做」 on `/demos/messages-tab-v6`):
 * each once, with the communities their Spotlights on show are of. `films`
 * newest first, so an agent stands where their latest Spotlight does.
 */
export function foundAgents(
  films: readonly { agent: MessageAgent; community: FoundAgent['communities'][number] }[],
): FoundAgent[] {
  const agents = new Map<string, FoundAgent>();
  for (const f of films) {
    const known = agents.get(f.agent.id);
    if (!known) agents.set(f.agent.id, { ...f.agent, communities: [f.community] });
    else if (!known.communities.some((c) => c.id === f.community.id)) {
      known.communities.push(f.community);
    }
  }
  return [...agents.values()];
}
