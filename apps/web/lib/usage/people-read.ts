/**
 * The reads behind `/admin/people` (phase1264): events, accounts and what the
 * database keeps of each person, handed to the pure half in `people.ts`.
 *
 * Runs with the service key — `mobile_events`, the picks and the message
 * tables have no policies — so every caller checks `requireAdmin` first
 * (CLAUDE.md §3 rule 7). Of messages it reads who wrote and when, never the
 * words: they are between a buyer and their agent.
 */
import { readAllPages } from '@/lib/supabase/paginate';
import type { TypedClient } from '@/lib/supabase/server';
import { type AgentSteps, agentSteps } from './agents';
import {
  type MessageAt,
  type Person,
  type PersonRow,
  type Place,
  type PlaceBook,
  answers,
  ownerOf,
  peopleOf,
  refOf,
  replyHours,
} from './people';

const DAY_MS = 86_400_000;
/** Ids per `.in()` read: a filter of a few hundred uuids is a URL the API refuses. */
const IN_CHUNK = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/;
/** The app's own measurements, not something a person did. */
const HOUSEKEEPING = '(timing,film_trace)';

async function inChunks<T>(
  ids: readonly string[],
  read: (part: string[]) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const parts = Array.from({ length: Math.ceil(ids.length / IN_CHUNK) }, (_, i) =>
    ids.slice(i * IN_CHUNK, (i + 1) * IN_CHUNK),
  );
  const reads = await Promise.all(parts.map(read));
  return reads.flatMap(({ data, error }) => {
    if (error) throw new Error(error.message);
    return data ?? [];
  });
}

const EVENT = 'install_id:person_id, user_id, type, at, payload';

/** Every place these rows and ids are about, by each name the app gives it. */
async function readBook(
  sb: TypedClient,
  rows: readonly PersonRow[],
  communityIds: readonly string[] = [],
): Promise<PlaceBook> {
  const refs = new Set(rows.flatMap((r) => refOf(r) ?? []));
  for (const id of communityIds) refs.add(id);
  const ids = [...refs].filter((r) => UUID.test(r));
  const slugs = (kind: string) => [
    ...new Set(
      [...refs].flatMap((r) =>
        r.startsWith(`${kind}/`) || r.startsWith('slug/') ? [r.slice(r.indexOf('/') + 1)] : [],
      ),
    ),
  ];
  const [byId, bySlug, cities, homes] = await Promise.all([
    inChunks(ids, (part) => sb.from('communities').select('id, slug, name, city').in('id', part)),
    inChunks(slugs('community'), (part) =>
      sb.from('communities').select('id, slug, name, city').in('slug', part),
    ),
    inChunks(slugs('city'), (part) => sb.from('cities').select('slug, name').in('slug', part)),
    inChunks(ids, (part) => sb.from('listings').select('id, address, city').in('id', part)),
  ]);
  const book = new Map<string, Place>();
  for (const c of cities) {
    const place: Place = { key: `city/${c.slug}`, kind: 'city', name: c.name, city: c.name };
    book.set(`city/${c.slug}`, place);
    book.set(`slug/${c.slug}`, place);
  }
  for (const c of [...byId, ...bySlug]) {
    const place: Place = { key: c.id, kind: 'community', name: c.name, city: c.city };
    book.set(c.id, place);
    book.set(`community/${c.slug}`, place);
    book.set(`slug/${c.slug}`, place);
  }
  for (const h of homes)
    book.set(h.id, { key: h.id, kind: 'home', name: h.address ?? 'A home', city: h.city });
  return (ref) => book.get(ref) ?? null;
}

// ─── accounts ──────────────────────────────────────────────────────────────

export interface Accounts {
  agents: Array<{
    id: string;
    user_id: string;
    slug: string;
    name: string;
    email: string;
    phone: string | null;
    brokerage: string | null;
    license_no: string | null;
    is_admin: boolean;
    created_at: string;
  }>;
  buyers: Array<{
    user_id: string;
    display_name: string | null;
    email: string | null;
    created_at: string;
  }>;
}

export async function readAccounts(sb: TypedClient): Promise<Accounts> {
  const [agents, buyers] = await Promise.all([
    readAllPages((from, to) =>
      sb
        .from('agents')
        .select(
          'id, user_id, slug, name, email, phone, brokerage, license_no, is_admin, created_at',
        )
        .order('created_at')
        .range(from, to),
    ),
    readAllPages((from, to) =>
      sb
        .from('buyers')
        .select('user_id, display_name, email, created_at')
        .order('created_at')
        .range(from, to),
    ),
  ]);
  return { agents, buyers };
}

/** Percho's own demo accounts, the ones App Review and our walks sign in with. */
export const isDemo = (email: string | null) => /@percho\.co$/i.test(email ?? '');

/** Whose use is ours, not a user's: left out of the counts unless asked for. */
export interface Team {
  /** The accounts of the admins and the demo accounts. */
  users: Set<string>;
  /** Phones one of them ever signed in on, and the simulators our tests run in (phase1606). */
  phones: Map<string, 'team' | 'simulator'>;
}

export async function teamOf(sb: TypedClient, { agents, buyers }: Accounts): Promise<Team> {
  const users = new Set(
    [
      ...agents.filter((a) => a.is_admin || isDemo(a.email)),
      ...buyers.filter((b) => isDemo(b.email)),
    ].map((a) => a.user_id),
  );
  const [signedIn, simulators] = await Promise.all([
    users.size === 0
      ? []
      : readAllPages<{ install_id: string }>((from, to) =>
          sb
            .from('mobile_events')
            .select('install_id:person_id')
            .in('user_id', [...users])
            .neq('type', 'timing')
            .order('id')
            .range(from, to),
        ),
    readAllPages((from, to) =>
      sb.from('simulator_installs').select('install_id').order('install_id').range(from, to),
    ),
  ]);
  const phones: Team['phones'] = new Map(signedIn.map((r) => [r.install_id, 'team']));
  for (const { install_id } of simulators) if (install_id) phones.set(install_id, 'simulator');
  return { users, phones };
}

/** For the Dashboard, which leaves the same people out. */
export async function readTeam(sb: TypedClient): Promise<Team> {
  return teamOf(sb, await readAccounts(sb));
}

// ─── finding one of them ───────────────────────────────────────────────────

/** Somebody with a name, for the search box. */
export interface Named {
  name: string;
  /** What they are: "Buyer · ann@…", "Client of Vivian". */
  what: string;
  href: string;
}

/** Every agent, signed-in buyer, and client an agent named on a list. */
export async function readDirectory(sb: TypedClient): Promise<Named[]> {
  const [{ agents, buyers }, picks] = await Promise.all([
    readAccounts(sb),
    readAllPages((from, to) =>
      sb
        .from('community_picks')
        .select('id, client_name, agent_id')
        .order('created_at', { ascending: false })
        .range(from, to),
    ),
  ]);
  const agentOf = new Map(agents.map((a) => [a.id, a]));
  const isAgent = new Set(agents.map((a) => a.user_id));
  return [
    ...agents.map((a) => ({
      name: a.name,
      what: ['Agent', a.brokerage, a.email].filter(Boolean).join(' · '),
      href: `/admin/people/agent/${a.slug}`,
    })),
    ...buyers
      .filter((b) => !isAgent.has(b.user_id))
      .map((b) => ({
        name: b.display_name || b.email || 'No name',
        what: ['Buyer', b.email].filter(Boolean).join(' · '),
        href: `/admin/people/buyer/${b.user_id}`,
      })),
    ...picks.map((p) => {
      const agent = agentOf.get(p.agent_id);
      return {
        name: p.client_name,
        what: `Client of ${agent?.name ?? 'an agent'}`,
        href: `/admin/people/pages/${p.id}`,
      };
    }),
  ];
}

// ─── buyers ────────────────────────────────────────────────────────────────

export interface BuyerRow extends Person {
  /** Null for a phone nobody signed in on. */
  name: string | null;
  email: string | null;
  /** First seen inside the stretch. */
  fresh: boolean;
  /** Their last answers to the feed's two questions, whenever given. */
  why: string | null;
  budget: string | null;
  team: boolean;
}

/** Everybody on the buyer's side who used the app in the last `days` days, the last seen first. */
export async function readBuyers(
  sb: TypedClient,
  days: number,
  withTeam: boolean,
): Promise<BuyerRow[]> {
  const since = new Date(Date.now() - days * DAY_MS).toISOString();
  const accounts = await readAccounts(sb);
  const [events, team, said, installs, saves, threads, wrote, asked] = await Promise.all([
    readAllPages<PersonRow>((from, to) =>
      sb
        .from('mobile_events')
        .select(EVENT)
        .gte('at', since)
        .not('type', 'in', HOUSEKEEPING)
        .order('id')
        .range(from, to),
    ),
    teamOf(sb, accounts),
    // What they said, and whether they said they are an agent, is asked once: it may be older than the stretch.
    readAllPages<PersonRow>((from, to) =>
      sb
        .from('mobile_events')
        .select(EVENT)
        .or('card_type.eq.tradeoff,type.eq.role_pick')
        .order('id')
        .range(from, to),
    ),
    readAllPages((from, to) =>
      sb.from('mobile_installs').select('install_id, first_at').order('install_id').range(from, to),
    ),
    readAllPages((from, to) =>
      sb
        .from('saved_communities')
        .select('user_id, community_id')
        .gte('created_at', since)
        .not('user_id', 'is', null)
        .order('created_at')
        .range(from, to),
    ),
    readAllPages((from, to) =>
      sb
        .from('agent_threads')
        .select('id, buyer_id')
        .not('buyer_id', 'is', null)
        .order('id')
        .range(from, to),
    ),
    readAllPages((from, to) =>
      sb
        .from('agent_messages')
        .select('thread_id')
        .eq('sender', 'buyer')
        .gte('created_at', since)
        .order('id')
        .range(from, to),
    ),
    readAllPages((from, to) =>
      sb
        .from('community_requests')
        .select('install_id, user_id')
        .gte('created_at', since)
        .order('id')
        .range(from, to),
    ),
  ]);

  const agentUsers = new Set(accounts.agents.map((a) => a.user_id));
  const owner = ownerOf([...events, ...said]);
  const answersOf = new Map<string, PersonRow[]>();
  for (const r of said) {
    const key = owner(r);
    answersOf.set(key, [...(answersOf.get(key) ?? []), r]);
  }
  const saidAgent = (key: string) => {
    const picks = (answersOf.get(key) ?? []).filter((r) => r.type === 'role_pick');
    const last = picks[picks.length - 1]?.payload as { role?: unknown } | undefined;
    return last?.role === 'agent';
  };
  // An account only keeps its place here through its rows: `owner` read them all.
  const rows = events
    .map((r) => ({ r, key: owner(r) }))
    .filter(
      ({ r, key }) =>
        !agentUsers.has(key) && !saidAgent(key) && (withTeam || !team.phones.has(r.install_id)),
    )
    .map(({ r }) => r);

  const book = await readBook(
    sb,
    rows,
    saves.map((s) => s.community_id),
  );
  const accountOf = new Map(accounts.buyers.map((b) => [b.user_id, b]));
  const savesOf = new Map<string, Place[]>();
  for (const s of saves) {
    const place = book(s.community_id);
    if (s.user_id && place) savesOf.set(s.user_id, [...(savesOf.get(s.user_id) ?? []), place]);
  }
  const buyerOf = new Map(threads.map((t) => [t.id, t.buyer_id]));
  const reached = new Set([
    ...wrote.flatMap((m) => buyerOf.get(m.thread_id) ?? []),
    ...asked.flatMap((r) => [r.user_id, r.install_id].filter((x): x is string => Boolean(x))),
  ]);
  const firstAt = new Map(installs.map((i) => [i.install_id, i.first_at ?? '']));

  const people = peopleOf(
    rows,
    book,
    (key, phones) => ({
      joined: accountOf.has(key),
      kept: savesOf.has(key),
      asked: reached.has(key) || phones.some((p) => reached.has(p)),
      saved: savesOf.get(key),
    }),
    owner,
  ).map((p): BuyerRow => {
    const account = accountOf.get(p.key);
    const words = answers(answersOf.get(p.key) ?? []);
    const first = p.phones.map((x) => firstAt.get(x) || p.first).sort()[0] ?? p.first;
    return {
      ...p,
      first,
      name: account ? account.display_name || account.email : null,
      email: account?.email ?? null,
      fresh: first >= since,
      why: words.get('q-why') ?? null,
      budget: words.get('q-budget') ?? null,
      team: p.phones.some((x) => team.phones.has(x)),
    };
  });
  return people.sort((a, b) => b.last.localeCompare(a.last));
}

/** Every row of one account or phone; null where there is no such person, `moved` where a phone is an account's. */
async function rowsOf(
  sb: TypedClient,
  id: string,
): Promise<{ rows: PersonRow[] } | { moved: string }> {
  const read = (phones: string[]) =>
    readAllPages<PersonRow>((from, to) =>
      sb
        .from('mobile_events')
        .select(EVENT)
        .in('person_id', phones)
        .not('type', 'in', HOUSEKEEPING)
        .order('id')
        .range(from, to),
    );
  const signedIn = await readAllPages<{ install_id: string }>((from, to) =>
    sb
      .from('mobile_events')
      .select('install_id:person_id')
      .eq('user_id', id)
      .order('id')
      .range(from, to),
  );
  const phones = [...new Set(signedIn.map((r) => r.install_id))];
  const rows = await read(phones.length > 0 ? phones : [id]);
  const owner = ownerOf(rows);
  const mine = rows.filter((r) => owner(r) === id);
  if (mine.length === 0 && rows[0]) return { moved: owner(rows[0]) };
  return { rows: mine };
}

export interface ListSeen {
  id: string;
  client: string;
  agent: string;
  agentSlug: string | null;
  draft: boolean;
  communities: number;
  sentAt: string;
  openedAt: string | null;
  liked: number;
  maybe: number;
  passed: number;
}

/** Community Picks lists with what their clients answered. */
async function readLists(
  sb: TypedClient,
  accounts: Accounts,
  of: { agentId: string } | { ids: string[] },
): Promise<ListSeen[]> {
  const picks =
    'agentId' in of
      ? await readAllPages((from, to) =>
          sb
            .from('community_picks')
            .select('id, client_name, agent_id, draft, community_ids, city_ids, sent_at, opened_at')
            .eq('agent_id', of.agentId)
            .order('created_at', { ascending: false })
            .range(from, to),
        )
      : await inChunks(of.ids, (part) =>
          sb
            .from('community_picks')
            .select('id, client_name, agent_id, draft, community_ids, city_ids, sent_at, opened_at')
            .in('id', part),
        );
  const reactions = await inChunks(
    picks.map((p) => p.id),
    (part) => sb.from('community_pick_reactions').select('pick_id, verdict').in('pick_id', part),
  );
  const agentOf = new Map(accounts.agents.map((a) => [a.id, a]));
  return picks.map((p) => {
    const said = (v: string) =>
      reactions.filter((r) => r.pick_id === p.id && r.verdict === v).length;
    const agent = agentOf.get(p.agent_id);
    return {
      id: p.id,
      client: p.client_name,
      agent: agent?.name ?? 'An agent',
      agentSlug: agent?.slug ?? null,
      draft: p.draft,
      communities: p.community_ids.length + p.city_ids.length,
      sentAt: p.sent_at,
      openedAt: p.opened_at,
      liked: said('like'),
      maybe: said('maybe'),
      passed: said('pass'),
    };
  });
}

export interface ThreadSeen {
  id: string;
  /** The other side: the agent for a buyer, the client for an agent. */
  who: string;
  href: string | null;
  fromBuyer: number;
  fromAgent: number;
  last: string | null;
  /** The buyer wrote last. */
  waiting: boolean;
  replyHours: number | null;
}

async function readThreads(
  sb: TypedClient,
  accounts: Accounts,
  of: { buyer: string } | { agentId: string },
): Promise<ThreadSeen[]> {
  const q = sb.from('agent_threads').select('id, agent_id, buyer_id, buyer_name');
  const { data, error } = await ('buyer' in of
    ? q.eq('buyer_id', of.buyer)
    : q.eq('agent_id', of.agentId)
  ).limit(1000);
  if (error) throw new Error(error.message);
  const threads = data ?? [];
  const messages = await inChunks<MessageAt>(
    threads.map((t) => t.id),
    (part) =>
      sb
        .from('agent_messages')
        .select('thread_id, sender, created_at')
        .in('thread_id', part)
        .order('created_at')
        .limit(1000),
  );
  const agentOf = new Map(accounts.agents.map((a) => [a.id, a]));
  const buyerOf = new Map(accounts.buyers.map((b) => [b.user_id, b]));
  return threads
    .map((t) => {
      const mine = messages.filter((m) => m.thread_id === t.id);
      const last = mine[mine.length - 1];
      const agent = agentOf.get(t.agent_id);
      const buyer = t.buyer_id ? buyerOf.get(t.buyer_id) : undefined;
      return {
        id: t.id,
        who:
          'buyer' in of
            ? (agent?.name ?? 'An agent')
            : (t.buyer_name ?? buyer?.display_name ?? buyer?.email ?? 'A buyer'),
        href:
          'buyer' in of
            ? agent
              ? `/admin/people/agent/${agent.slug}`
              : null
            : t.buyer_id
              ? `/admin/people/buyer/${t.buyer_id}`
              : null,
        fromBuyer: mine.filter((m) => m.sender === 'buyer').length,
        fromAgent: mine.filter((m) => m.sender === 'agent').length,
        last: last?.created_at ?? null,
        waiting: last?.sender === 'buyer',
        replyHours: replyHours(mine),
      };
    })
    .sort((a, b) => (b.last ?? '').localeCompare(a.last ?? ''));
}

export interface OnePerson {
  person: Person | null;
  book: PlaceBook;
  name: string | null;
  email: string | null;
  joinedAt: string | null;
  /** This account is an agent's too. */
  agentSlug: string | null;
  lists: ListSeen[];
  threads: ThreadSeen[];
  requests: { q: string; name: string | null; at: string }[];
}

/** One buyer, by account or by phone, from their first day. Null: nobody by that id. */
export async function readBuyer(
  sb: TypedClient,
  id: string,
): Promise<OnePerson | { moved: string } | null> {
  const [accounts, found, saves, opened, threads, requests] = await Promise.all([
    readAccounts(sb),
    rowsOf(sb, id),
    readAllPages((from, to) =>
      sb
        .from('saved_communities')
        .select('community_id')
        .eq('user_id', id)
        .order('created_at')
        .range(from, to),
    ),
    sb.from('community_pick_buyers').select('pick_id').eq('user_id', id).limit(200),
    sb.from('agent_threads').select('id').eq('buyer_id', id).limit(200),
    sb
      .from('community_requests')
      .select('q, place_name, created_at')
      .or(`user_id.eq.${id},install_id.eq.${id}`)
      .order('created_at', { ascending: false })
      .limit(50),
  ]);
  if ('moved' in found) return found;
  const account = accounts.buyers.find((b) => b.user_id === id) ?? null;
  const agent = accounts.agents.find((a) => a.user_id === id) ?? null;
  if (!account && !agent && found.rows.length === 0) return null;
  if (requests.error) throw new Error(requests.error.message);
  const ofThreads = (threads.data ?? []).map((t) => t.id);
  const inThreads = ofThreads.length
    ? await sb.from('community_picks').select('id, agent_id').in('thread_id', ofThreads).limit(200)
    : { data: [] };
  // An agent's own, sent to the agent they write to, is no list they were given (phase1669).
  const sent = (inThreads.data ?? []).filter((p) => p.agent_id !== agent?.id);
  const book = await readBook(
    sb,
    found.rows,
    saves.map((s) => s.community_id),
  );
  const [lists, talk] = await Promise.all([
    readLists(sb, accounts, {
      ids: [...new Set([...(opened.data ?? []).map((p) => p.pick_id), ...sent.map((p) => p.id)])],
    }),
    readThreads(sb, accounts, { buyer: id }),
  ]);
  const [person = null] = peopleOf(found.rows, book, () => ({
    joined: account !== null,
    kept: saves.length > 0,
    asked: (requests.data ?? []).length > 0 || talk.some((t) => t.fromBuyer > 0),
    saved: saves.flatMap((s) => book(s.community_id) ?? []),
  }));
  return {
    person,
    book,
    name: account?.display_name || account?.email || agent?.name || null,
    email: account?.email ?? agent?.email ?? null,
    joinedAt: account?.created_at ?? null,
    agentSlug: agent?.slug ?? null,
    lists,
    threads: talk,
    requests: (requests.data ?? []).map((r) => ({ q: r.q, name: r.place_name, at: r.created_at })),
  };
}

// ─── agents ────────────────────────────────────────────────────────────────

export interface AgentSeen extends AgentSteps {
  id: string;
  team: boolean;
  /** The last time they used the app signed in, ever. */
  lastSeen: string | null;
  /** Eastern days they used it in the stretch are the page's to count: the moments. */
  seenAt: string[];
  clients: number;
  /** Lists their client answered on. */
  picksAnswered: number;
  toClients: number;
  fromClients: number;
  replyHours: number | null;
  lookups: number;
}

/** Every agent and how far each has gone, of all time; `seenAt` is the last `days` days. */
export async function readAgents(sb: TypedClient, days: number): Promise<AgentSeen[]> {
  const accounts = await readAccounts(sb);
  const users = accounts.agents.map((a) => a.user_id);
  const since = new Date(Date.now() - days * DAY_MS).toISOString();
  const [acts, picks, reactions, spotlights, views, taps, threads, messages, lookups] =
    await Promise.all([
      readAllPages<{ user_id: string | null; type: string; at: string }>((from, to) =>
        sb
          .from('mobile_events')
          .select('user_id, type, at')
          .in('user_id', users)
          .not('type', 'in', HOUSEKEEPING)
          .order('id')
          .range(from, to),
      ),
      readAllPages((from, to) =>
        sb
          .from('community_picks')
          .select('id, agent_id, draft, sent_at, opened_at, thread_id, client_name')
          .order('id')
          .range(from, to),
      ),
      readAllPages((from, to) =>
        sb
          .from('community_pick_reactions')
          .select('pick_id, verdict')
          .not('verdict', 'is', null)
          .order('pick_id')
          .order('community_id')
          .range(from, to),
      ),
      readAllPages((from, to) =>
        sb.from('agent_films').select('agent_id, status').order('id').range(from, to),
      ),
      readAllPages((from, to) =>
        sb
          .from('site_views')
          .select('source')
          .like('source', 'share-%')
          .order('id')
          .range(from, to),
      ),
      readAllPages((from, to) =>
        sb
          .from('link_clicks')
          .select('source')
          .or('source.like.share-%,source.like.video-%')
          .order('id')
          .range(from, to),
      ),
      readAllPages((from, to) =>
        sb.from('agent_threads').select('id, agent_id').order('id').range(from, to),
      ),
      readAllPages<MessageAt>((from, to) =>
        sb
          .from('agent_messages')
          .select('thread_id, sender, created_at')
          .order('id')
          .range(from, to),
      ),
      readAllPages((from, to) =>
        sb
          .from('address_lookups')
          .select('user_id')
          .not('user_id', 'is', null)
          .order('created_at')
          .range(from, to),
      ),
    ]);
  const steps = new Map(
    agentSteps(accounts.agents, {
      shares: acts.filter((e) => e.type === 'share_sent'),
      picks,
      spotlights,
      views,
      taps,
    }).map((s) => [s.slug, s]),
  );
  const answered = new Set(reactions.map((r) => r.pick_id));
  return accounts.agents.flatMap((a) => {
    const s = steps.get(a.slug);
    if (!s) return [];
    const seen = acts.filter((e) => e.user_id === a.user_id).map((e) => e.at);
    const lists = picks.filter((p) => p.agent_id === a.id && !p.draft);
    const mine = threads.filter((t) => t.agent_id === a.id).map((t) => t.id);
    const talk = messages.filter((m) => mine.includes(m.thread_id));
    return [
      {
        ...s,
        id: a.id,
        team: a.is_admin || isDemo(a.email),
        lastSeen: seen.sort()[seen.length - 1] ?? null,
        seenAt: seen.filter((at) => at >= since),
        clients:
          mine.length +
          new Set(lists.filter((p) => !p.thread_id).map((p) => p.client_name.trim().toLowerCase()))
            .size,
        picksAnswered: lists.filter((p) => answered.has(p.id)).length,
        toClients: talk.filter((m) => m.sender === 'agent').length,
        fromClients: talk.filter((m) => m.sender === 'buyer').length,
        replyHours: replyHours(talk),
        lookups: lookups.filter((l) => l.user_id === a.user_id).length,
      },
    ];
  });
}

export interface OneAgent {
  agent: Accounts['agents'][number];
  steps: AgentSeen;
  person: Person | null;
  book: PlaceBook;
  lists: ListSeen[];
  threads: ThreadSeen[];
  lookups: { q: string; filmed: boolean; community: string | null; at: string }[];
  spotlights: { community: string; status: string; at: string }[];
}

/** One agent, by the name in their address, from their first day. */
export async function readAgent(
  sb: TypedClient,
  slug: string,
  days: number,
): Promise<OneAgent | null> {
  const [accounts, all] = await Promise.all([readAccounts(sb), readAgents(sb, days)]);
  const agent = accounts.agents.find((a) => a.slug === slug);
  const steps = all.find((a) => a.slug === slug);
  if (!agent || !steps) return null;
  const [found, lists, threads, lookups, films] = await Promise.all([
    rowsOf(sb, agent.user_id),
    readLists(sb, accounts, { agentId: agent.id }),
    readThreads(sb, accounts, { agentId: agent.id }),
    sb
      .from('address_lookups')
      .select('q, address, filmed, community_id, created_at')
      .eq('user_id', agent.user_id)
      .order('created_at', { ascending: false })
      .limit(50),
    sb
      .from('agent_films')
      .select('community_id, status, created_at, live_at')
      .eq('agent_id', agent.id)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);
  if (lookups.error) throw new Error(lookups.error.message);
  if (films.error) throw new Error(films.error.message);
  const rows = 'rows' in found ? found.rows : [];
  const book = await readBook(sb, rows, [
    ...(films.data ?? []).map((f) => f.community_id),
    ...(lookups.data ?? []).flatMap((l) => l.community_id ?? []),
  ]);
  return {
    agent,
    steps,
    person: peopleOf(rows, book)[0] ?? null,
    book,
    lists,
    threads,
    lookups: (lookups.data ?? []).map((l) => ({
      q: l.address ?? l.q,
      filmed: l.filmed,
      community: l.community_id ? (book(l.community_id)?.name ?? null) : null,
      at: l.created_at,
    })),
    spotlights: (films.data ?? []).map((f) => ({
      community: book(f.community_id)?.name ?? '—',
      status: f.status,
      at: f.live_at ?? f.created_at,
    })),
  };
}
