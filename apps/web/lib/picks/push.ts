/**
 * New homes in a Community Picks list, told by push (phase945) — who gets
 * which homes, and the words. Pure; `scripts/admin/notify-community-picks.ts`
 * reads the rows and sends.
 *
 * Owner, 2026-12-10: 「watch for new home 可以有app提示」, then 「做…之前的一个n
 * 关于notification」. Two pushes:
 *
 *   · the agent, for a list they follow (`watch_new`): the same homes as their
 *     email, told once by the same `agent_told`. It opens the screen that
 *     sends them; nothing reaches the client until they do.
 *   · a buyer signed in to the app, for a list they follow by email (the
 *     follow's address is their account's) or opened in the app
 *     (`community_pick_buyers`): the homes in budget they have not been told
 *     of, on their phone first ("Get it on your phone first"); the email
 *     still comes at most once a day. A follow they stopped stops the push
 *     too. `push_pick_told` keeps what each has been pushed.
 */
import { usdPrice } from '@percho/shared/money';
import type { PushMessage } from '../push/payload';
import { withAdded } from './rules';

export interface PushHome {
  id: string;
  price: number | null;
  community: string;
}

const homeWords = (h: PushHome) => (h.price ? `${h.community} ${usdPrice(h.price)}` : h.community);

/** "White Columns $649K, Sugarloaf $712K and 2 more". */
export function homesWords(homes: readonly PushHome[]): string {
  const named = homes.slice(0, 2).map(homeWords);
  const more = homes.length - named.length;
  if (more > 0) return `${named.join(', ')} and ${more} more`;
  return named.join(' and ');
}

export function agentPush(p: {
  pickId: string;
  clientName: string;
  homes: readonly PushHome[];
}): PushMessage {
  const n = p.homes.length;
  return {
    title: `${n === 1 ? 'A new home' : `${n} new homes`} for ${p.clientName}`,
    body: `${homesWords(p.homes)}, in budget. You choose what to send.`,
    path: `/agent/picks/send?id=${p.pickId}`,
    thread: p.pickId,
  };
}

/** The agent's phone when a client sends their shortlist from a buyer's page (phase1063). */
export function answersPush(p: {
  pickId: string;
  clientName: string;
  liked: number;
  maybe: number;
  passed: number;
}): PushMessage {
  return {
    title: `${p.clientName} sent you their shortlist`,
    body: `${p.liked} liked · ${p.maybe} maybe · ${p.passed} not for them`,
    path: `/agent/picks/${p.pickId}`,
    thread: p.pickId,
  };
}

export function buyerPush(p: {
  pickId: string;
  code: string;
  agentName: string;
  homes: readonly PushHome[];
  /** The list names no budget (`asksNothing`). */
  any?: boolean;
}): PushMessage {
  const [only] = p.homes;
  const inBudget = p.any ? '' : ' in your budget';
  const from = `In the picks from ${p.agentName}.`;
  return {
    title:
      p.homes.length === 1 && only
        ? `New home${inBudget} in ${only.community}${only.price ? `, ${usdPrice(only.price)}` : ''}`
        : `${p.homes.length} new homes${inBudget}`,
    body: p.homes.length === 1 ? from : `${homesWords(p.homes)}. ${from}`,
    path: `/picks/${p.code}`,
    thread: p.pickId,
  };
}

export interface BuyerFollow {
  pick_id: string;
  email: string;
  told: readonly string[];
  stopped_at: string | null;
}

/** A list the buyer opened in the app (`community_pick_buyers`). */
export interface BuyerClaim {
  pick_id: string;
  user_id: string;
}

/** A row of `push_pick_told`. */
export interface PushTold {
  pick_id: string;
  user_id: string;
  told: readonly string[];
}

export interface BuyerPushPlan<H extends PushHome> {
  pickId: string;
  userId: string;
  /** The new homes to push; none when this only marks where "new" starts. */
  homes: H[];
  /** What `push_pick_told.told` holds after. */
  told: string[];
  /** What it held before (null: no row), to put back if the push fails. */
  before: string[] | null;
}

/**
 * Which buyer is pushed which homes, one plan per list and person.
 *
 * Only people with a device count (`users`, with their account's email), and
 * only open, shared lists (`inBudget`, their homes in budget by list id).
 * Known homes are those pushed before and, for a follow, those mailed or
 * there when they followed. A list opened in the app with no row yet has
 * nothing to compare with: its homes now are where "new" starts, and nothing
 * is pushed for it this time.
 */
export function buyerPushes<H extends PushHome>(p: {
  inBudget: ReadonlyMap<string, readonly H[]>;
  users: ReadonlyMap<string, string | null>;
  follows: readonly BuyerFollow[];
  claims: readonly BuyerClaim[];
  told: readonly PushTold[];
}): BuyerPushPlan<H>[] {
  const key = (pickId: string, userId: string) => `${pickId}:${userId}`;
  const toldBy = new Map(p.told.map((t) => [key(t.pick_id, t.user_id), t.told]));

  const usersByEmail = new Map<string, string[]>();
  for (const [userId, email] of p.users) {
    if (!email) continue;
    const e = email.trim().toLowerCase();
    usersByEmail.set(e, [...(usersByEmail.get(e) ?? []), userId]);
  }

  const pairs = new Map<string, { pickId: string; userId: string; follow?: BuyerFollow }>();
  for (const c of p.claims) {
    if (p.users.has(c.user_id)) {
      pairs.set(key(c.pick_id, c.user_id), { pickId: c.pick_id, userId: c.user_id });
    }
  }
  for (const f of p.follows) {
    for (const userId of usersByEmail.get(f.email.trim().toLowerCase()) ?? []) {
      pairs.set(key(f.pick_id, userId), { pickId: f.pick_id, userId, follow: f });
    }
  }

  const plans: BuyerPushPlan<H>[] = [];
  for (const [k, { pickId, userId, follow }] of pairs) {
    const homes = p.inBudget.get(pickId);
    if (!homes) continue;
    if (follow?.stopped_at) continue;
    const before = toldBy.get(k);
    if (!before && !follow) {
      plans.push({ pickId, userId, homes: [], told: homes.map((h) => h.id), before: null });
      continue;
    }
    const known = new Set([...(before ?? []), ...(follow?.told ?? [])]);
    const fresh = homes.filter((h) => !known.has(h.id));
    if (fresh.length === 0) continue;
    plans.push({
      pickId,
      userId,
      homes: fresh,
      told: withAdded(
        before ?? [],
        fresh.map((h) => h.id),
      ),
      before: before ? [...before] : null,
    });
  }
  return plans;
}
