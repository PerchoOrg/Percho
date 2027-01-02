import type { Client, LastMessage, ThreadItem } from '@percho/shared/messages';
import { describe, expect, it } from 'vitest';
import {
  type ListName,
  type ThreadList,
  type ThreadMessage,
  blockedOf,
  clientGroups,
  clientOf,
  clientOrder,
  foundAgents,
  isUnread,
  newestIn,
  readToWith,
  samePerson,
  shortlistWords,
  timeline,
} from './rules';

const list = (id: string, clientName: string, threadId: string | null = null): ListName => ({
  id,
  clientName,
  threadId,
});

describe('clientGroups', () => {
  it('is one row per typed name while nobody has an account', () => {
    const groups = clientGroups(
      [],
      [list('p3', 'Emily'), list('p2', 'Sarah'), list('p1', ' emily ')],
    );
    expect(groups).toEqual([
      {
        key: 'p3',
        threadId: null,
        waitingId: null,
        waitingKey: 'emily',
        name: 'Emily',
        pickIds: ['p3', 'p1'],
        unseen: false,
      },
      {
        key: 'p2',
        threadId: null,
        waitingId: null,
        waitingKey: 'sarah',
        name: 'Sarah',
        pickIds: ['p2'],
        unseen: false,
      },
    ]);
  });

  it('puts what was written to a name with no account in that name’s row', () => {
    const groups = clientGroups(
      [],
      [list('p2', 'Sarah'), list('p1', ' emily ')],
      [{ id: 'w1', key: 'emily', name: 'Emily' }],
    );
    expect(groups.map((g) => [g.key, g.threadId, g.waitingId])).toEqual([
      ['p2', null, null],
      ['p1', null, 'w1'],
    ]);
  });

  it('keeps that row when the last list of theirs is gone', () => {
    const groups = clientGroups([], [], [{ id: 'w1', key: 'emily', name: 'Emily' }]);
    expect(groups).toEqual([
      {
        key: 'w1',
        threadId: null,
        waitingId: 'w1',
        waitingKey: 'emily',
        name: 'Emily',
        pickIds: [],
        unseen: false,
      },
    ]);
    expect(clientOf(groups, 'w1')?.name).toBe('Emily');
  });

  it('takes a list with no thread to the thread its name points at', () => {
    const groups = clientGroups(
      [{ id: 't1', buyerName: 'Emily W' }],
      [list('p2', 'Emily'), list('p1', 'Emily', 't1')],
    );
    expect(groups).toEqual([
      {
        key: 't1',
        threadId: 't1',
        waitingId: null,
        waitingKey: '',
        name: 'Emily',
        pickIds: ['p2', 'p1'],
        unseen: false,
      },
    ]);
  });

  it('leaves it a row of its own when two people go by that name', () => {
    const groups = clientGroups(
      [
        { id: 't1', buyerName: null },
        { id: 't2', buyerName: null },
      ],
      [list('p3', 'Emily'), list('p2', 'Emily', 't2'), list('p1', 'Emily', 't1')],
    );
    expect(groups.map((g) => [g.key, g.pickIds])).toEqual([
      ['t1', ['p1']],
      ['t2', ['p2']],
      ['p3', ['p3']],
    ]);
  });

  it('calls a thread with no list by the name on the account', () => {
    const named = clientGroups([{ id: 't1', buyerName: 'Jonas Reed' }], []);
    expect(named[0]?.name).toBe('Jonas Reed');
    expect(clientGroups([{ id: 't1', buyerName: null }], [])[0]?.name).toBe('A buyer');
  });

  it('finds a client by the thread or by any of their lists', () => {
    const groups = clientGroups([], [list('p2', 'Emily'), list('p1', 'Emily')]);
    expect(clientOf(groups, 'p1')?.key).toBe('p2');
    expect(clientOf(groups, 'other')).toBeNull();
  });
});

const last = (mine: boolean, at = '2026-12-21T10:00:00Z'): LastMessage => ({
  mine,
  body: 'Hi',
  question: null,
  community: null,
  at,
});

describe('a list a person (phase1636)', () => {
  const unnamed = (id: string, threadId: string | null): ListName => ({
    ...list(id, 'Someone with the link', threadId),
    unnamed: true,
  });

  it('is a client by their account when they never said a name', () => {
    const groups = clientGroups(
      [{ id: 't1', buyerName: 'Qing Chen' }],
      [unnamed('p2', 't1'), unnamed('p1', null)],
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ key: 't1', name: 'Qing Chen', pickIds: ['p2'] });
  });
  it('keeps two unnamed accounts apart', () => {
    const groups = clientGroups(
      [
        { id: 't1', buyerName: 'Qing Chen' },
        { id: 't2', buyerName: 'Daniel' },
      ],
      [unnamed('p2', 't2'), unnamed('p1', 't1')],
    );
    expect(groups.map((g) => [g.key, g.pickIds])).toEqual([
      ['t1', ['p1']],
      ['t2', ['p2']],
    ]);
  });
  it('keeps what was written to them beside their own thread until they open it', () => {
    const groups = clientGroups(
      [{ id: 't1', buyerName: 'Qing Chen' }],
      [list('p1', 'Lily', 't1')],
      [{ id: 'w1', key: 'lily', name: 'Lily' }],
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ key: 't1', waitingId: 'w1', name: 'Lily' });
  });
  it('is found by its own key before a list of the same id', () => {
    const clients = [
      { key: 'a', pickIds: ['b'] },
      { key: 'b', pickIds: [] },
    ];
    expect(clientOf(clients, 'b')?.key).toBe('b');
  });
});

describe('a name somebody gave themselves (phase1645)', () => {
  const made = (id: string, name: string, threadId: string | null = null): ListName => ({
    ...list(id, name, threadId),
    selfMade: true,
  });
  const letter = { id: 'w1', key: 'emily', name: 'Emily' };

  it('brings them nothing that was written to the agent’s client of that name', () => {
    const groups = clientGroups([], [made('p2', 'Emily'), list('p1', 'Emily')], [letter]);
    expect(groups.map((g) => [g.key, g.waitingId, g.waitingKey, g.selfNamed ?? false])).toEqual([
      ['p2', null, 'list:p2', true],
      ['p1', 'w1', 'emily', false],
    ]);
  });

  it('is two people when two give the same one, and keeps each their own letter', () => {
    const groups = clientGroups(
      [],
      [made('p2', 'Tom'), made('p1', 'Tom')],
      [{ id: 'w1', key: 'list:p1', name: 'Tom' }],
    );
    expect(groups.map((g) => [g.key, g.waitingId])).toEqual([
      ['p2', null],
      ['p1', 'w1'],
    ]);
  });

  it('does not take the agent’s list into their conversation', () => {
    const groups = clientGroups(
      [{ id: 't1', buyerName: 'Somebody' }],
      [list('p2', 'Emily'), made('p1', 'Emily', 't1')],
    );
    expect(groups.find((g) => g.threadId === 't1')).toMatchObject({
      pickIds: ['p1'],
      selfNamed: true,
    });
    expect(groups.find((g) => g.key === 'p2')?.threadId).toBeNull();
  });

  it('gives way to the agent’s own word for them', () => {
    const [emily] = clientGroups(
      [{ id: 't1', buyerName: null }],
      [made('p2', 'Em', 't1'), list('p1', 'Emily', 't1')],
    );
    expect(emily?.name).toBe('Emily');
    expect(emily?.selfNamed).toBeUndefined();
  });
});

describe('a shortlist from somebody with no account', () => {
  it('waits in their row until the agent has looked', () => {
    const sent = { ...list('p1', 'Emily'), unseen: true };
    const groups = clientGroups([], [list('p3', 'Sarah'), list('p2', 'Emily'), sent]);
    expect(groups.map((g) => [g.name, g.unseen])).toEqual([
      ['Sarah', false],
      ['Emily', true],
    ]);
  });

  it('waits beside the conversation its name has', () => {
    const [emily] = clientGroups(
      [{ id: 't1', buyerName: 'Emily W' }],
      [{ ...list('p2', 'Emily'), unseen: true }, list('p1', 'Emily', 't1')],
    );
    expect(emily).toMatchObject({ threadId: 't1', unseen: true });
  });

  const sent = '2026-12-31T10:00:00Z';
  const looked = '2026-12-31T11:00:00Z';
  const made = '2026-12-31T09:00:00Z';

  it('is not unread again in their conversation once it was looked at', () => {
    expect(readToWith({ sentAt: sent, seenAt: looked }, null, undefined)).toBe(looked);
    expect(readToWith({ sentAt: sent, seenAt: looked }, made, undefined)).toBe(looked);
  });

  it('is unread there when it was not', () => {
    expect(readToWith({ sentAt: sent, seenAt: made }, null, undefined)).toBeNull();
  });

  it('reads no other message for the agent, and never less than they have', () => {
    const message = { sender: 'buyer', created_at: '2026-12-31T10:30:00Z' };
    expect(readToWith({ sentAt: sent, seenAt: looked }, made, message)).toBeNull();
    expect(readToWith({ sentAt: sent, seenAt: looked }, null, message)).toBeNull();
    expect(
      readToWith({ sentAt: sent, seenAt: looked }, made, {
        ...message,
        sender: 'agent',
      }),
    ).toBe(looked);
    expect(
      readToWith({ sentAt: sent, seenAt: looked }, '2026-12-31T12:00:00Z', message),
    ).toBeNull();
  });
});

describe('shortlistWords', () => {
  it('is a line an answer, and leaves out what was not answered', () => {
    expect(
      shortlistWords([
        { name: 'Vickery', verdict: 'like' },
        { name: 'Suwanee', verdict: 'pass' },
        { name: 'Windward', verdict: 'like' },
        { name: 'Cumming', verdict: null },
      ]),
    ).toBe('My shortlist\n♥: Vickery, Windward\nNot for us: Suwanee');
  });
});

describe('clientOrder', () => {
  const client = (key: string, over: Partial<Client> = {}): Client => ({
    key,
    name: key,
    threadId: key,
    pickIds: [],
    last: null,
    unread: false,
    ...over,
  });

  it('puts who is waiting first, then the most recent', () => {
    const rows = [
      { client: client('quiet'), newHomes: 0, at: '2026-12-21T12:00:00Z' },
      { client: client('homes'), newHomes: 2, at: '2026-12-01T00:00:00Z' },
      { client: client('answered', { last: last(true) }), newHomes: 0, at: '2026-12-21T13:00:00Z' },
      { client: client('read', { last: last(false) }), newHomes: 0, at: '2026-12-10T00:00:00Z' },
      {
        client: client('unread', { last: last(false), unread: true }),
        newHomes: 0,
        at: '2026-12-02T00:00:00Z',
      },
    ];
    expect(rows.sort(clientOrder).map((r) => r.client.key)).toEqual([
      'unread',
      'read',
      'homes',
      'answered',
      'quiet',
    ]);
  });
});

describe('isUnread', () => {
  it("is the other side's message since the thread was last open", () => {
    expect(isUnread(last(false), null)).toBe(true);
    expect(isUnread(last(false), '2026-12-21T09:00:00Z')).toBe(true);
    expect(isUnread(last(false), '2026-12-21T10:00:00+00:00')).toBe(false);
    expect(isUnread(last(true), null)).toBe(false);
    expect(isUnread(null, null)).toBe(false);
  });
});

describe('newestIn', () => {
  const said = {
    mine: true,
    body: 'Hi',
    question: null,
    community: null,
    at: '2026-12-31T10:00:00Z',
  };
  const list = { title: 'Lily, 3 places', opened_at: null, created_at: '2026-12-31T11:00:00Z' };
  it('is a list where nothing was written', () => {
    expect(newestIn(null, list)).toEqual({
      last: { ...said, mine: false, body: 'Lily, 3 places', at: list.created_at },
      opened: false,
    });
    expect(newestIn(null, undefined).last).toBeNull();
  });
  it('is whichever came last', () => {
    expect(newestIn(said, list).last?.body).toBe('Lily, 3 places');
    expect(newestIn({ ...said, at: '2026-12-31T12:00:00Z' }, list).last?.body).toBe('Hi');
  });
  it('says they are connected where there is nothing else', () => {
    const at = '2026-12-31T09:00:00Z';
    expect(newestIn(null, undefined, at).last).toMatchObject({ question: 'connected', at });
    expect(newestIn(said, undefined, at).last?.body).toBe('Hi');
    expect(newestIn(null, list, at).last?.body).toBe('Lily, 3 places');
  });
  it('knows a list they have looked at', () => {
    expect(newestIn(null, { ...list, opened_at: '2026-12-31T11:05:00Z' }).opened).toBe(true);
  });
  it('is their own where they sent it, and not for them to read', () => {
    const { last, opened } = newestIn(null, { ...list, mine: true });
    expect(last).toMatchObject({ mine: true, body: 'Lily, 3 places' });
    expect(opened).toBe(true);
  });
});

describe('blockedOf', () => {
  it('names the reader first when both have blocked', () => {
    const both = { buyer_blocked_at: 'x', agent_blocked_at: 'y' };
    expect(blockedOf('buyer', both)).toBe('me');
    expect(blockedOf('agent', { ...both, agent_blocked_at: null })).toBe('them');
    expect(blockedOf('agent', { buyer_blocked_at: null, agent_blocked_at: null })).toBeNull();
  });
});

describe('samePerson', () => {
  it('goes by the first name', () => {
    expect(samePerson('Emily Wang', 'emily')).toBe(true);
    expect(samePerson('Emily Wang', 'Emily Watson')).toBe(true);
    expect(samePerson('Jonas Reed', 'Emily')).toBe(false);
  });
  it('cannot tell an account with no name from another, so the agent is asked', () => {
    expect(samePerson(null, 'Emily')).toBe(false);
    expect(samePerson('  ', 'Emily')).toBe(false);
  });
  it('knows either of two people', () => {
    expect(samePerson('Tom Chen', 'Lily & Tom')).toBe(true);
  });
});

describe('timeline', () => {
  const message = (over: Partial<ThreadMessage>): ThreadMessage => ({
    id: 'm1',
    sender: 'buyer',
    body: 'Hello',
    question: null,
    community_id: null,
    listing_id: null,
    media: [],
    by_link: false,
    created_at: '2026-12-21T10:00:00Z',
    ...over,
  });
  const picks: ThreadList = {
    id: 'p1',
    from: 'agent',
    code: 'abc',
    title: 'Homes for Emily',
    communities: 2,
    cities: 0,
    draft: false,
    closed: false,
    openedAt: '2026-12-20T12:00:00Z',
    createdAt: '2026-12-20T10:00:00Z',
    places: [
      { id: 'a', name: 'Canterbury Reserve', cover: 'a.jpg' },
      { id: 'b', name: 'Nottingham Gate', cover: null },
    ],
    answers: [
      {
        placeId: 'a',
        answer: 'like',
        reason: null,
        note: 'Love the trees',
        at: '2026-12-22T10:00:00Z',
      },
      { placeId: 'b', answer: 'pass', reason: 'Too far', note: null, at: '2026-12-20T13:00:00Z' },
    ],
  };
  const kinds = (items: ThreadItem[]) => items.map((i) => i.kind);

  it('tells the agent what the client did, in time', () => {
    const items = timeline('agent', [message({})], [picks], new Map());
    expect(kinds(items)).toEqual(['picks', 'act', 'message', 'act', 'note']);
    expect(items[0]).toMatchObject({ openedAt: '2026-12-20T12:00:00Z', places: '2 communities' });
    expect(items[1]).toMatchObject({ name: 'Nottingham Gate', reason: 'Too far' });
    expect(items[2]).toMatchObject({ mine: false });
  });

  it('shows the buyer the list and their notes, and nothing that watches them', () => {
    const items = timeline('buyer', [message({})], [picks], new Map());
    expect(kinds(items)).toEqual(['picks', 'message', 'note']);
    expect(items[0]).toMatchObject({ openedAt: null });
    expect(items[1]).toMatchObject({ mine: true });
  });

  it('keeps a closed list from the buyer, and a draft from both', () => {
    const closed = [{ ...picks, id: 'p2', closed: true }];
    expect(timeline('buyer', [], closed, new Map())).toEqual([]);
    expect(kinds(timeline('agent', [], closed, new Map()))).toContain('picks');
    const draft = [{ ...picks, draft: true }];
    expect(timeline('buyer', [], draft, new Map())).toEqual([]);
    expect(timeline('agent', [], draft, new Map())).toEqual([]);
  });

  it('is the other way round for a list the buyer, an agent too, sent this one', () => {
    const sent: ThreadList = { ...picks, from: 'buyer' };
    const maker = timeline('buyer', [], [sent], new Map());
    expect(kinds(maker)).toEqual(['picks', 'act', 'act', 'note']);
    expect(maker[0]).toMatchObject({ mine: true, openedAt: '2026-12-20T12:00:00Z' });
    expect(maker[3]).toMatchObject({ mine: false });
    const reader = timeline('agent', [], [sent], new Map());
    expect(kinds(reader)).toEqual(['picks', 'note']);
    expect(reader[0]).toMatchObject({ mine: false, openedAt: null });
    expect(reader[1]).toMatchObject({ mine: true });
    expect(timeline('agent', [], [{ ...sent, closed: true }], new Map())).toEqual([]);
  });

  it('carries the community a message was sent from', () => {
    const place = { id: 'c', slug: 's', name: 'Halcyon', place: 'Alpharetta, GA', cover: null };
    const items = timeline(
      'agent',
      [message({ community_id: 'c' }), message({ id: 'm2', community_id: 'gone' })],
      [],
      new Map([['c', place]]),
    );
    expect(items.map((i) => (i.kind === 'message' ? i.community : null))).toEqual([place, null]);
  });

  it('carries a message’s photos and videos, and no empty list for one with none', () => {
    const media = [
      { kind: 'photo' as const, url: 'https://x/a.jpg', width: 1, height: 1, seconds: null },
    ];
    const items = timeline(
      'agent',
      [message({ body: '', media }), message({ id: 'm2' })],
      [],
      new Map(),
    );
    expect(items.map((i) => (i.kind === 'message' ? i.media : null))).toEqual([media, undefined]);
  });

  it('says which messages went out as a link', () => {
    const items = timeline(
      'agent',
      [message({ by_link: true }), message({ id: 'm2' })],
      [],
      new Map(),
    );
    expect(items.map((i) => (i.kind === 'message' ? i.byLink : null))).toEqual([true, undefined]);
  });

  it('carries the home a message sends, and none for one that is gone', () => {
    const home = {
      id: 'h',
      photo: null,
      price: 865000,
      beds: 4,
      baths: 3,
      sqft: 2940,
      address: '412 Meadow Park Ln',
      community: 'Park Meadows',
      office: 'Example Realty',
      mls: '7700001',
    };
    const items = timeline(
      'buyer',
      [message({ body: '', listing_id: 'h' }), message({ id: 'm2', listing_id: 'gone' })],
      [],
      new Map(),
      new Map([['h', home]]),
    );
    expect(items.map((i) => (i.kind === 'message' ? i.home : undefined))).toEqual([home, null]);
  });
});

describe('a message that waits', () => {
  it('says so, and only then', () => {
    const base: ThreadMessage = {
      id: 'm1',
      sender: 'agent',
      body: 'Hello',
      question: null,
      community_id: null,
      listing_id: null,
      media: [],
      by_link: false,
      created_at: '2026-12-31T10:00:00Z',
    };
    expect(timeline('agent', [{ ...base, waiting: true }], [], new Map())[0]).toMatchObject({
      waiting: true,
    });
    expect(timeline('agent', [base], [], new Map())[0]).not.toHaveProperty('waiting');
  });
});

describe('foundAgents', () => {
  const agent = (id: string, name: string) => ({
    id,
    name,
    brokerage: null,
    photoUrl: null,
    phone: null,
    email: `${id}@example.com`,
  });
  const place = (id: string, name: string) => ({ id, name, place: 'Grayson, GA' });

  it('names each agent once, with every community their Spotlights are of', () => {
    const out = foundAgents([
      { agent: agent('a1', 'Vivian'), community: place('c1', 'Dove Lake') },
      { agent: agent('a2', 'Rachel'), community: place('c2', 'Edgewater') },
      { agent: agent('a1', 'Vivian'), community: place('c3', 'Adagio') },
      { agent: agent('a1', 'Vivian'), community: place('c1', 'Dove Lake') },
    ]);
    expect(out.map((a) => [a.id, a.communities.map((c) => c.name)])).toEqual([
      ['a1', ['Dove Lake', 'Adagio']],
      ['a2', ['Edgewater']],
    ]);
  });

  it('is empty without a Spotlight on show', () => {
    expect(foundAgents([])).toEqual([]);
  });
});
