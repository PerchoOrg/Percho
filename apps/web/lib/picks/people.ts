/**
 * Each person's own list behind a Community Picks link (phase1636): the reads
 * and writes of `./who.ts`'s rules. Everything a client does on a page or in
 * the app is written to the list this finds, or makes, for them.
 *
 * Owner, 2026-12-31: 「不能混在一起，不能 override」; and of the account behind a
 * list, 「不再比对名字」 — whoever opens it in the app is connected, and the agent
 * can say it is not them (`partList`). Later that day: everybody on one link
 * sees what the others said, each under their name (`everyoneOn`; 「所有人都可以
 * 在同一个 link 上看到其他人的这个输入」). Lists made apart share no link.
 */
import { createHash } from 'node:crypto';
import { fetchCityGeoUnits } from '@/lib/feed/geo-units';
import { SHORTLIST, nameKey, readToWith, shortlistWords } from '@/lib/messages/rules';
import type { Database } from '@/lib/supabase/database.types';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { type PersonSaid, letterTitle } from '@percho/shared/picks';
import { pickCode, verdictOf } from './rules';
import {
  NO_NAME,
  type NameToClaim,
  type Standing,
  isTaken,
  namesOf,
  sameFreeName,
  standingOf,
} from './who';

export type PickRow = Database['public']['Tables']['community_picks']['Row'];
type PickUpdate = Database['public']['Tables']['community_picks']['Update'];
/** A list with the account it belongs to: its own, or its conversation's. */
export type HeldRow = PickRow & { holder: string | null };

export const PICK_COLUMNS =
  'id, code, agent_id, client_name, title, note, filters, kind, community_ids, city_ids, draft, watch_new, homes_sent, homes_skipped, homes_new, agent_told, sent_at, opened_at, closed_at, created_at, updated_at, saved_id, reasons, brief, answered_at, answer_told_at, answers_seen_at, lang, thread_id, shared, from_id, self_made, unnamed, browser, more_browsers, buyer_id, claimed_at';
const HELD_COLUMNS = `${PICK_COLUMNS}, agent_threads(buyer_id)` as const;

/** One person's other browsers, at most; the oldest is dropped. */
const MORE_BROWSERS = 12;

const db = createUncachedServiceClient;

/** Who sent a request: their account, this browser or phone, and the one they were handed on from. */
export type Visitor = {
  user?: { id: string; name: string | null } | null | undefined;
  browser?: string | undefined;
  /** The browser they first opened the link in, carried over by the link itself. */
  me?: string | undefined;
};

const whoIs = (v: Visitor) => ({
  userId: v.user?.id,
  browsers: [v.browser, v.me].flatMap((b) => b ?? []),
});

type ReadRow = PickRow & { agent_threads: { buyer_id: string | null } | null };
const held = ({ agent_threads, ...row }: ReadRow): HeldRow => ({
  ...row,
  holder: row.buyer_id ?? agent_threads?.buyer_id ?? null,
});

/** The list a link names, open or closed. */
export async function pickByCode(code: string): Promise<HeldRow | null> {
  const { data } = await db()
    .from('community_picks')
    .select(HELD_COLUMNS)
    .eq('code', code)
    .maybeSingle();
  return data ? held(data as ReadRow) : null;
}

/** The open list a link names; a closed one takes nothing more. */
export async function openByCode(code: string): Promise<HeldRow | null> {
  const row = await pickByCode(code);
  return row && !row.closed_at ? row : null;
}

async function pickById(id: string): Promise<HeldRow | null> {
  const { data, error } = await db()
    .from('community_picks')
    .select(HELD_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`community_picks: ${error.message}`);
  return data ? held(data as ReadRow) : null;
}

/** These lists, each with the account it belongs to. */
export async function heldLists(ids: readonly string[]): Promise<HeldRow[]> {
  if (ids.length === 0) return [];
  const { data, error } = await db()
    .from('community_picks')
    .select(HELD_COLUMNS)
    .in('id', [...ids]);
  if (error) throw new Error(`community_picks: ${error.message}`);
  return (data ?? []).map((r) => held(r as ReadRow));
}

/** What a link and the lists beside it come from: one person has one list under it. */
const rootOf = (link: PickRow) => link.from_id ?? link.id;

/** The lists that bear on this person at this link: the names it offers, and their own. */
async function under(link: PickRow, v: Visitor): Promise<HeldRow[]> {
  const { userId, browsers } = whoIs(v);
  const from = () => db().from('community_picks').select(HELD_COLUMNS).eq('from_id', rootOf(link));
  const theirs = [
    ...(browsers.length > 0
      ? [`browser.in.(${browsers.join(',')})`, `more_browsers.ov.{${browsers.join(',')}}`]
      : []),
    ...(userId ? [`buyer_id.eq.${userId}`] : []),
  ];
  const [named, own] = await Promise.all([
    link.shared
      ? from().eq('self_made', false).order('created_at').order('id').limit(50)
      : { data: [], error: null },
    theirs.length > 0
      ? from().neq('id', link.id).or(theirs.join(',')).order('created_at').limit(10)
      : { data: [], error: null },
  ]);
  const error = named.error ?? own.error;
  if (error) throw new Error(`community_picks under: ${error.message}`);
  const lists = [...(named.data ?? []), ...(own.data ?? [])].map((r) => held(r as ReadRow));
  return lists.filter((l, i) => lists.findIndex((x) => x.id === l.id) === i);
}

/** Where a person stands with a link, and the names it offers them. */
export async function standingAt(
  link: HeldRow,
  v: Visitor,
): Promise<{ at: Standing<HeldRow>; names: NameToClaim[]; lists: HeldRow[] }> {
  const lists = await under(link, v);
  const at = standingOf(link, lists, whoIs(v));
  return { at, names: namesOf(link, lists), lists };
}

/** Somebody on a link, by their own list, and what they said of its places. */
export type OnLink = PersonSaid & { id: string };

/** Everybody on this link, the reader too, in the order they came. Those who said nothing are left out. */
export async function everyoneOn(link: PickRow): Promise<OnLink[]> {
  const root = rootOf(link);
  const { data, error } = await db()
    .from('community_picks')
    .select(
      'id, client_name, unnamed, community_pick_reactions(community_id, verdict, pass_reason, note), community_pick_city_reactions(city_id, verdict, pass_reason, note)',
    )
    .or(`id.eq.${root},from_id.eq.${root}`)
    .order('created_at')
    .order('id')
    .limit(200);
  if (error) throw new Error(`community_picks everyone: ${error.message}`);
  return (data ?? []).flatMap((l) => {
    const answers = [
      ...l.community_pick_city_reactions.map(({ city_id, ...r }) => ({ placeId: city_id, ...r })),
      ...l.community_pick_reactions.map(({ community_id, ...r }) => ({
        placeId: community_id,
        ...r,
      })),
    ].flatMap(({ placeId, verdict, pass_reason, note }) => {
      const answer: PersonSaid['answers'][number]['answer'] =
        verdict === 'like' || verdict === 'maybe' || verdict === 'pass' ? verdict : null;
      return answer || note ? [{ placeId, answer, passReason: pass_reason, note }] : [];
    });
    return answers.length > 0
      ? [{ id: l.id, name: l.unnamed ? null : l.client_name, answers }]
      : [];
  });
}

/** One list, drawing another code if the first is taken. `mine`: the list this person has made already. */
export async function insertPick(
  row: Omit<Database['public']['Tables']['community_picks']['Insert'], 'code'>,
  mine?: () => Promise<string | null>,
): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await db()
      .from('community_picks')
      .insert({ ...row, code: pickCode() })
      .select('id')
      .single();
    if (error?.code === '23505') {
      // Two answers at once: the other one made their list. Else the code is taken: draw another.
      const made = await mine?.();
      if (made) return made;
      continue;
    }
    if (error || !data) throw new Error(`community_picks insert: ${error?.message}`);
    return data.id;
  }
  throw new Error('community_picks: no free code');
}

/**
 * Whether this browser has a list under the link already. For somebody signed
 * in that is another account's — a phone two people share — and theirs is
 * known by their account alone (phase1645).
 */
async function browserHasList(link: PickRow, browser: string): Promise<boolean> {
  const { data, error } = await db()
    .from('community_picks')
    .select('id')
    .eq('from_id', rootOf(link))
    .eq('browser', browser)
    .limit(1);
  if (error) throw new Error(`community_picks browser: ${error.message}`);
  return (data ?? []).length > 0;
}

/** A list of their own for somebody who opened the link, as the link has it now. */
async function makeList(link: HeldRow, v: Visitor, name: string | null): Promise<HeldRow> {
  const shared = v.user && v.browser ? await browserHasList(link, v.browser) : false;
  const id = await insertPick(
    {
      agent_id: link.agent_id,
      client_name: name ?? NO_NAME,
      unnamed: name === null,
      self_made: true,
      from_id: rootOf(link),
      browser: shared ? null : (v.browser ?? null),
      ...(v.user ? { buyer_id: v.user.id, claimed_at: new Date().toISOString() } : {}),
      title:
        name && link.shared
          ? letterTitle(name, link.community_ids.length, link.city_ids.length)
          : link.title,
      note: link.note,
      filters: link.filters,
      kind: link.kind,
      brief: link.brief,
      community_ids: link.community_ids,
      city_ids: link.city_ids,
      reasons: link.reasons,
      lang: link.lang,
      saved_id: link.saved_id,
      homes_sent: link.homes_sent,
      homes_new: link.homes_new,
      // The agent is told of new homes once, for the list they made.
      watch_new: false,
      draft: false,
      opened_at: new Date().toISOString(),
    },
    async () => {
      const again = standingOf(link, await under(link, v), whoIs(v));
      return again.kind === 'mine' ? again.list.id : null;
    },
  );
  const list = await pickById(id);
  if (!list) throw new Error('community_picks: the new list was not read back');
  return v.user ? ((await connect(list, v)) ?? list) : list;
}

/**
 * The account behind a list (phase1636): it joins the account's conversation
 * with this agent, and is among their Community Picks. Null when another
 * account was faster. The agent's own account is never their client's.
 */
export async function connect(list: HeldRow, v: Visitor): Promise<HeldRow | null> {
  const { user } = v;
  if (!user) return list;
  const { data: agent, error: agentError } = await db()
    .from('agents')
    .select('user_id')
    .eq('id', list.agent_id)
    .maybeSingle();
  if (agentError) throw new Error(`agents: ${agentError.message}`);
  if (agent?.user_id === user.id) return list;
  const threadId = agent?.user_id ? await threadOf(list.agent_id, user) : null;
  const update: PickUpdate = {
    buyer_id: user.id,
    ...(threadId ? { thread_id: threadId } : {}),
    // One that was sent in the app was theirs already: nobody joined.
    ...(list.holder === null ? { claimed_at: new Date().toISOString() } : {}),
    ...(list.browser === null && v.browser ? { browser: v.browser } : {}),
  };
  const write = () =>
    db()
      .from('community_picks')
      .update(update)
      .eq('id', list.id)
      .or(`buyer_id.is.null,buyer_id.eq.${user.id}`)
      .select('id');
  let { data, error } = await write();
  if (error?.code === '23505' && update.browser) {
    // This browser has another person's list here: the account is enough to know them by.
    update.browser = undefined;
    ({ data, error } = await write());
  }
  // They have a list under this link already.
  if (error?.code === '23505') return null;
  if (error) throw new Error(`community_picks connect: ${error.message}`);
  if ((data ?? []).length === 0) return null;
  const { error: keepError } = await db()
    .from('community_pick_buyers')
    .upsert(
      { pick_id: list.id, user_id: user.id },
      { onConflict: 'pick_id,user_id', ignoreDuplicates: true },
    );
  if (keepError) throw new Error(`community_pick_buyers: ${keepError.message}`);
  if (list.buyer_id !== user.id) await saveLikes(list.id, user.id);
  await keepShortlist(list, threadId);
  return {
    ...list,
    ...update,
    browser: update.browser ?? list.browser,
    holder: user.id,
  } as HeldRow;
}

/**
 * What they liked before they had an account is in Saved from now on
 * (phase1643): here and not only in the app, for the account may be made on
 * the web page. Once, as the list joins it: a heart taken out of Saved later
 * stays out. A liked city is kept by the app alone (`state/saved.ts` there).
 * Never fatal: the list is theirs already.
 */
async function saveLikes(listId: string, userId: string): Promise<void> {
  const { data, error } = await db()
    .from('community_pick_reactions')
    .select('community_id')
    .eq('pick_id', listId)
    .eq('verdict', 'like');
  if (error) return console.error('[picks] likes', error.message);
  for (const { community_id } of data ?? []) await keepHeart(userId, community_id, true);
}

/**
 * A shortlist sent before there was a conversation to put it in (phase1646) is
 * in the account's now, in its own time, as one sent with the account is
 * (`tellOfAnswers`). The agent had it when it was sent: nobody is told again,
 * and one they have looked at is not unread once more. Once: its id is the
 * list's and the moment's. Never fatal: the list is theirs already.
 */
async function keepShortlist(from: HeldRow, threadId: string | null): Promise<void> {
  const sentAt = from.answered_at;
  if (!threadId || !sentAt || from.thread_id) return;
  try {
    const [said, { data: thread, error }] = await Promise.all([
      saidOn(from.id),
      db()
        .from('agent_threads')
        .select('agent_id, agent_read_at, agent_messages(sender, created_at)')
        .eq('id', threadId)
        .order('created_at', {
          referencedTable: 'agent_messages',
          ascending: false,
        })
        .limit(1, { referencedTable: 'agent_messages' })
        .single(),
    ]);
    if (error) throw new Error(`agent_threads: ${error.message}`);
    const names = await namesIn(from);
    const answers = [
      ...from.city_ids.map((id) => ({
        id,
        said: said.cities.find((c) => c.city_id === id),
      })),
      ...from.community_ids.map((id) => ({
        id,
        said: said.places.find((p) => p.community_id === id),
      })),
    ].map((a) => ({
      name: names.get(a.id) ?? 'A community',
      verdict: verdictOf(a.said?.verdict),
    }));
    // Made by this conversation's buyer for its agent (phase1669): the agent answers.
    const toAgent = thread.agent_id !== from.agent_id;
    const { error: saveError } = await db()
      .from('agent_messages')
      .insert({
        id: shortlistId(from.id, sentAt),
        thread_id: threadId,
        sender: toAgent ? 'agent' : 'buyer',
        body: shortlistWords(answers),
        question: SHORTLIST,
        created_at: sentAt,
      });
    // Another request put it there.
    if (saveError?.code === '23505') return;
    if (saveError) throw new Error(`agent_messages: ${saveError.message}`);
    if (toAgent) return;
    const readTo = readToWith(
      { sentAt, seenAt: from.answers_seen_at },
      thread.agent_read_at,
      thread.agent_messages[0],
    );
    if (!readTo) return;
    const { error: readError } = await db()
      .from('agent_threads')
      .update({ agent_read_at: readTo })
      .eq('id', threadId);
    if (readError) throw new Error(`agent_threads read: ${readError.message}`);
  } catch (err) {
    console.error('[picks] shortlist', err instanceof Error ? err.message : err);
  }
}

/** The same message's id each time it is put there. */
function shortlistId(listId: string, sentAt: string): string {
  const h = createHash('sha256').update(`${listId}:${sentAt}`).digest('hex');
  return [
    h.slice(0, 8),
    h.slice(8, 12),
    `8${h.slice(13, 16)}`,
    `8${h.slice(17, 20)}`,
    h.slice(20, 32),
  ].join('-');
}

/** What a list's places are called. */
async function namesIn(
  row: Pick<PickRow, 'city_ids' | 'community_ids'>,
): Promise<Map<string, string>> {
  const [{ data, error }, cities] = await Promise.all([
    db().from('communities').select('id, name').in('id', row.community_ids),
    row.city_ids.length > 0 ? fetchCityGeoUnits() : [],
  ]);
  if (error) throw new Error(`communities: ${error.message}`);
  return new Map([...(data ?? []), ...cities].map((p) => [p.id, p.name]));
}

/** One community in, or out of, an account's Saved. */
export async function keepHeart(userId: string, communityId: string, on: boolean): Promise<void> {
  const saved = db().from('saved_communities');
  const { error } = on
    ? await saved.upsert(
        // As the app writes an account's own (`device_id` is the account).
        { device_id: userId, user_id: userId, community_id: communityId },
        { onConflict: 'device_id,community_id', ignoreDuplicates: true },
      )
    : await saved.delete().eq('user_id', userId).eq('community_id', communityId);
  if (error) console.error('[picks] heart', error.message);
}

/** This account's conversation with an agent, made when there is none; it knows their name once they have one. */
export async function threadOf(
  agentId: string,
  user: { id: string; name: string | null },
): Promise<string> {
  const { data, error } = await db()
    .from('agent_threads')
    .upsert(
      { agent_id: agentId, buyer_id: user.id, ...(user.name ? { buyer_name: user.name } : {}) },
      { onConflict: 'agent_id,buyer_id' },
    )
    .select('id')
    .single();
  if (error) throw new Error(`agent_threads: ${error.message}`);
  return data.id;
}

/** Makes a free list theirs; null when somebody was faster. */
async function take(list: HeldRow, v: Visitor): Promise<HeldRow | null> {
  if (v.user) return connect(list, v);
  const browser = v.browser ?? v.me;
  if (!browser) return list;
  const { data, error } = await db()
    .from('community_picks')
    .update({ browser })
    .eq('id', list.id)
    .is('browser', null)
    .is('buyer_id', null)
    .select('id');
  if (error) throw new Error(`community_picks take: ${error.message}`);
  return (data ?? []).length > 0 ? { ...list, browser } : null;
}

/**
 * The list this person's answer goes on: theirs, or made theirs by this very
 * answer. 'ask' when they have to say who they are first.
 */
export async function ownList(link: HeldRow, v: Visitor, again = false): Promise<HeldRow | 'ask'> {
  const { at } = await standingAt(link, v);
  if (at.kind === 'mine') return at.list;
  if (at.kind === 'ask') return 'ask';
  if (at.kind === 'new') return makeList(link, v, null);
  const taken = await take(at.list, v);
  if (taken) return taken;
  const now = again ? null : await pickById(link.id);
  return now ? ownList(now, v, true) : 'ask';
}

/** Whether any place of the list has an answer or a note. */
async function hasAnswers(pickId: string): Promise<boolean> {
  const [places, cities] = await Promise.all([
    db()
      .from('community_pick_reactions')
      .select('pick_id')
      .eq('pick_id', pickId)
      .or('verdict.not.is.null,note.not.is.null')
      .limit(1),
    db()
      .from('community_pick_city_reactions')
      .select('pick_id')
      .eq('pick_id', pickId)
      .or('verdict.not.is.null,note.not.is.null')
      .limit(1),
  ]);
  return (places.data ?? []).length > 0 || (cities.data ?? []).length > 0;
}

/** What was done on one list is another's, which has no answers: its answers, and the record of its visits. */
async function moveAnswers(from: HeldRow, to: HeldRow): Promise<void> {
  await keepShortlist(from, to.thread_id);
  // A place the other list only watched gives way: one row a place.
  await Promise.all([
    db().from('community_pick_reactions').delete().eq('pick_id', to.id),
    db().from('community_pick_city_reactions').delete().eq('pick_id', to.id),
  ]);
  const moved = await Promise.all([
    db().from('community_pick_reactions').update({ pick_id: to.id }).eq('pick_id', from.id),
    db().from('community_pick_city_reactions').update({ pick_id: to.id }).eq('pick_id', from.id),
    db().from('community_pick_events').update({ pick_id: to.id }).eq('pick_id', from.id),
    db()
      .from('community_picks')
      .update({
        answered_at: from.answered_at,
        answer_told_at: from.answer_told_at,
        answers_seen_at: from.answers_seen_at,
        opened_at: from.opened_at ?? new Date().toISOString(),
      })
      .eq('id', to.id),
  ]);
  for (const m of moved) if (m.error) throw new Error(`picks move: ${m.error.message}`);
}

/**
 * The list this browser made before its person signed in to an account that
 * has one under the link already, from another device. One under a name that is
 * not the account's is somebody else's, and stays (「不要 override」).
 */
export function strayOf<
  L extends Pick<HeldRow, 'id' | 'self_made' | 'holder' | 'unnamed' | 'client_name' | 'browser'>,
>(lists: readonly L[], own: L, v: Visitor): L | undefined {
  return lists.find(
    (l) =>
      l.id !== own.id &&
      l.self_made &&
      l.holder === null &&
      l.browser !== null &&
      whoIs(v).browsers.includes(l.browser) &&
      (l.unnamed || nameKey(l.client_name) === nameKey(own.client_name)),
  );
}

/** The places of a list that have an answer or a note, and what the answer is. */
async function saidOn(pickId: string) {
  const [places, cities] = await Promise.all([
    db()
      .from('community_pick_reactions')
      .select('community_id, verdict')
      .eq('pick_id', pickId)
      .or('verdict.not.is.null,note.not.is.null'),
    db()
      .from('community_pick_city_reactions')
      .select('city_id, verdict')
      .eq('pick_id', pickId)
      .or('verdict.not.is.null,note.not.is.null'),
  ]);
  const error = places.error ?? cities.error;
  if (error) throw new Error(`picks said: ${error.message}`);
  return { places: places.data ?? [], cities: cities.data ?? [] };
}

/** Its answers are on the account's list, where that has none of the same place; then it is gone. */
async function bringAlong(from: HeldRow, to: HeldRow, userId: string): Promise<void> {
  await keepShortlist(from, to.thread_id);
  const [theirs, has] = await Promise.all([saidOn(from.id), saidOn(to.id)]);
  const places = theirs.places.filter(
    (p) => !has.places.some((h) => h.community_id === p.community_id),
  );
  const placeIds = places.map((p) => p.community_id);
  const cityIds = theirs.cities
    .map((c) => c.city_id)
    .filter((id) => !has.cities.some((h) => h.city_id === id));
  // A place the account only watched gives way: one row a place.
  const cleared = await Promise.all([
    db()
      .from('community_pick_reactions')
      .delete()
      .eq('pick_id', to.id)
      .in('community_id', placeIds),
    db().from('community_pick_city_reactions').delete().eq('pick_id', to.id).in('city_id', cityIds),
  ]);
  const moved = await Promise.all([
    db()
      .from('community_pick_reactions')
      .update({ pick_id: to.id })
      .eq('pick_id', from.id)
      .in('community_id', placeIds),
    db()
      .from('community_pick_city_reactions')
      .update({ pick_id: to.id })
      .eq('pick_id', from.id)
      .in('city_id', cityIds),
    db().from('community_pick_events').update({ pick_id: to.id }).eq('pick_id', from.id),
    ...(to.answered_at === null && from.answered_at !== null
      ? [
          db()
            .from('community_picks')
            .update({
              answered_at: from.answered_at,
              answer_told_at: from.answer_told_at,
              answers_seen_at: from.answers_seen_at,
            })
            .eq('id', to.id),
        ]
      : []),
  ]);
  for (const m of [...cleared, ...moved])
    if (m.error) throw new Error(`picks along: ${m.error.message}`);
  for (const p of places) {
    if (p.verdict === 'like') await keepHeart(userId, p.community_id, true);
  }
  await drop(from.id, to.id);
}

/** Nobody has this list any more: it is as it was before its link was opened. */
async function release(listId: string): Promise<void> {
  const { error } = await db()
    .from('community_picks')
    .update({
      browser: null,
      more_browsers: [],
      buyer_id: null,
      claimed_at: null,
      thread_id: null,
      opened_at: null,
      answered_at: null,
      answer_told_at: null,
    })
    .eq('id', listId);
  if (error) throw new Error(`community_picks release: ${error.message}`);
  const { error: buyers } = await db().from('community_pick_buyers').delete().eq('pick_id', listId);
  if (buyers) throw new Error(`community_pick_buyers release: ${buyers.message}`);
}

/**
 * The account on this list is somebody else — the agent said so, or they did:
 * they keep what they did, on a list of their own, and the client's list waits
 * for the client again.
 */
export async function partList(
  list: HeldRow,
  user: { id: string; name: string | null },
): Promise<HeldRow> {
  await release(list.id);
  const own = await makeList(
    { ...list, browser: null, more_browsers: [], holder: null },
    { user, browser: list.browser ?? undefined },
    user.name,
  );
  await moveAnswers(list, own);
  return own;
}

/** This browser is off the list; whether nobody else was on it. */
async function leave(list: HeldRow, v: Visitor): Promise<boolean> {
  const rest = [list.browser, ...list.more_browsers].filter(
    (b): b is string => b !== null && b !== v.browser && b !== v.me,
  );
  const { error } = await db()
    .from('community_picks')
    .update({ browser: rest[0] ?? null, more_browsers: rest.slice(1) })
    .eq('id', list.id);
  if (error) throw new Error(`community_picks leave: ${error.message}`);
  return rest.length === 0 && list.holder === null;
}

/** A list the link made for somebody who has another now: its answers went there, and who follows it by email. */
async function drop(listId: string, into: string): Promise<void> {
  const { error: followError } = await db()
    .from('community_pick_follows')
    .update({ pick_id: into })
    .eq('pick_id', listId);
  // The same email follows the other one already.
  if (followError && followError.code !== '23505')
    throw new Error(`community_pick_follows drop: ${followError.message}`);
  const { error } = await db()
    .from('community_picks')
    .delete()
    .eq('id', listId)
    .eq('self_made', true);
  if (error) throw new Error(`community_picks drop: ${error.message}`);
}

/** The same person on another device. */
async function join(list: HeldRow, v: Visitor): Promise<HeldRow> {
  const all = [...list.more_browsers, ...whoIs(v).browsers].filter((b) => b !== list.browser);
  const more = [...new Set(all)].slice(-MORE_BROWSERS);
  const { error } = await db()
    .from('community_picks')
    .update({ more_browsers: more })
    .eq('id', list.id);
  if (error) throw new Error(`community_picks join: ${error.message}`);
  return { ...list, more_browsers: more };
}

/**
 * A person says who they are: one of the link's names, or one they type. It is
 * theirs from then on. What this browser did before anybody said who it was
 * goes with them; what it did under a name somebody gave stays that one's
 * (owner, 2026-12-31: 「不要 override」). 'taken' when another account has it.
 */
export async function claimName(
  link: HeldRow,
  v: Visitor,
  say: { id: string } | { name: string },
): Promise<HeldRow | 'taken' | 'not_found'> {
  const lists = await under(link, v);
  const at = standingOf(link, lists, whoIs(v));
  const mine = at.kind === 'mine' ? at.list : null;
  /** They said who they were before: it is somebody else who says it now. */
  const said = mine !== null && !mine.unnamed && mine.id !== link.id;
  const wanted = 'id' in say ? say.id : sameFreeName(namesOf(link, lists), say.name);
  const list = wanted
    ? (link.shared ? lists : [link]).find((l) => l.id === wanted && !(link.shared && l.self_made))
    : null;
  if (wanted && !list) return 'not_found';
  if (list && mine?.id === list.id) return mine;
  if (list?.holder && v.user && list.holder !== v.user.id) return 'taken';
  const typed = 'name' in say ? say.name : null;
  // A list they made from the link is called as they say, and again if they
  // say it again signed in: the account is the same person.
  const theirs = mine?.holder != null && mine.holder === v.user?.id;
  if (!list && typed !== null && mine?.self_made && (mine.unnamed || theirs)) {
    const named = { client_name: typed, unnamed: false };
    const { error } = await db().from('community_picks').update(named).eq('id', mine.id);
    if (error) throw new Error(`community_picks name: ${error.message}`);
    return { ...mine, ...named };
  }
  if (mine?.holder && v.user) {
    return list ? 'taken' : partList(mine, { ...v.user, name: typed });
  }
  // Off the list they had first: one browser has one list under a link.
  const alone = mine ? await leave(mine, v) : false;
  const own = !list
    ? await makeList(link, v, typed)
    : !isTaken(list) || v.user
      ? await take(list, v)
      : await join(list, v);
  if (!own) return 'taken';
  if (mine && alone && !said && !(await hasAnswers(own.id))) {
    await moveAnswers(mine, own);
    if (mine.self_made) await drop(mine.id, own.id);
    else await release(mine.id);
  }
  return own;
}

/** The browser a link was handed on from and the one it opened in are the same person. */
export async function handOn(link: HeldRow, v: Visitor): Promise<void> {
  if (!v.me || !v.browser || v.me === v.browser) return;
  const { at } = await standingAt(link, { browser: v.me });
  if (at.kind !== 'mine') return;
  const known = [at.list.browser, ...at.list.more_browsers];
  if (!known.includes(v.browser)) await join(at.list, v);
}

/**
 * A signed-in buyer opened the link in the app (phase931, phase1636): the list
 * that is theirs, or nobody's yet, is their account's from now on. Where the
 * link is another's, or offers names, they say who they are first. The list it
 * is, or null while they have none. What they answered on this device before
 * signing in comes along (`bringAlong`).
 */
export async function claim(link: HeldRow, v: Visitor): Promise<HeldRow | null> {
  const { user } = v;
  if (!user) return null;
  const { at, lists } = await standingAt(link, v);
  if (at.kind === 'mine') {
    const own =
      at.list.buyer_id === user.id && at.list.thread_id ? at.list : await connect(at.list, v);
    const before = strayOf(lists, at.list, v);
    if (own && before) await bringAlong(before, own, user.id);
    return own;
  }
  if (at.kind === 'free') return take(at.list, v);
  if (at.kind === 'new')
    return makeList(link, v, (await calledBy(link.agent_id, user.id)) ?? user.name);
  return null;
}

/** What the agent calls this account already: the name on the newest list of theirs. */
async function calledBy(agentId: string, userId: string): Promise<string | null> {
  const { data, error } = await db()
    .from('community_picks')
    .select('client_name, agent_threads!inner(buyer_id)')
    .eq('agent_id', agentId)
    .eq('unnamed', false)
    .eq('agent_threads.buyer_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`community_picks called: ${error.message}`);
  return data?.client_name ?? null;
}
