/**
 * Tells a buyer or an agent that something waits for them (phase1137): on
 * their phones, or by one email when no phone takes it. Owner, 2026-12-21:
 * 「好」 to "a push where they allow it, else one email until they open it".
 *
 * Runs after the answer has gone out (`waitUntil`): the message is saved by
 * then, so a notice that fails is logged and nothing else.
 */
import { randomUUID } from 'node:crypto';
import { type MailAnswer, answersMail } from '@/lib/picks/mail';
import { answersPush } from '@/lib/picks/push';
import type { PushMessage } from '@/lib/push/payload';
import { closeSenders, pushSendersFromEnv, reaches, sendPush } from '@/lib/push/senders';
import { siteOrigin } from '@/lib/share/app-links';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { THREAD_MOVED, threadTopic } from '@percho/shared/messages';
import { waitUntil } from '@vercel/functions';
import { type Mail, type Notice, picksToBuyer, plainMail } from './notice';
import { SHORTLIST, shortlistWords } from './rules';

export type Side = 'buyer' | 'agent';

/** A thread read this recently is on the reader's screen: the app asks every ten seconds. */
const OPEN_NOW_MS = 25_000;

const db = createUncachedServiceClient;

/**
 * Whether a phone of theirs took it; a token Apple or Google calls dead is
 * forgotten. An iPhone goes to Apple and an Android phone to Google
 * (`lib/push/senders.ts`); a phone whose service has no key here is passed
 * over, so with only such phones the email goes out.
 */
async function pushTo(userId: string, message: PushMessage): Promise<boolean> {
  const { data: devices, error } = await db()
    .from('push_devices')
    .select('token, environment, platform')
    .eq('user_id', userId);
  if (error) throw new Error(`push_devices: ${error.message}`);
  if (!devices || devices.length === 0) return false;
  const senders = pushSendersFromEnv();
  if (!senders) return false;
  try {
    const outcomes = await Promise.all(
      devices.filter((d) => reaches(senders, d)).map((d) => sendPush(senders, d, message)),
    );
    const gone = outcomes.filter((o) => o.gone).map((o) => o.token);
    if (gone.length > 0) await db().from('push_devices').delete().in('token', gone);
    for (const o of outcomes) {
      if (!o.ok) console.warn('[messages] push refused', o.status, o.reason);
    }
    return outcomes.some((o) => o.ok);
  } finally {
    closeSenders(senders);
  }
}

async function sendMail(to: string, mail: Mail): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!key || !from) throw new Error('RESEND_API_KEY / RESEND_FROM_EMAIL not set');
  const address = from.match(/<(.+)>/)?.[1] ?? from;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: `${mail.fromName.replace(/[<>"\r\n]/g, '')} <${address}>`,
      to: [to],
      ...(mail.replyTo ? { reply_to: mail.replyTo } : {}),
      subject: mail.subject.replace(/[\r\n]+/g, ' '),
      text: mail.text,
      html: mail.html,
    }),
  });
  if (!res.ok) throw new Error(`resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

/**
 * This side's one email until they open the thread: true for the caller that
 * gets to send it. Two messages at once make one email, and none goes to
 * somebody who has the thread on their screen.
 */
async function claimMail(threadId: string, side: Side): Promise<boolean> {
  const mailed = `${side}_mailed_at` as const;
  const read = `${side}_read_at` as const;
  const openSince = new Date(Date.now() - OPEN_NOW_MS).toISOString();
  const now = new Date().toISOString();
  const { data, error } = await db()
    .from('agent_threads')
    .update(side === 'buyer' ? { buyer_mailed_at: now } : { agent_mailed_at: now })
    .eq('id', threadId)
    .is(mailed, null)
    .or(`${read}.is.null,${read}.lt.${openSince}`)
    .select('id');
  if (error) throw new Error(`agent_threads mail: ${error.message}`);
  return (data ?? []).length > 0;
}

/** Their phones; else, when no phone takes it, the email. */
export async function deliver(p: {
  userId: string;
  to: string | null;
  notice: Notice;
  /** One email until this side opens the thread; without it the email always goes. */
  once?: { threadId: string; side: Side };
}): Promise<void> {
  if (await pushTo(p.userId, p.notice.push)) return;
  if (!p.to) return;
  if (p.once && !(await claimMail(p.once.threadId, p.once.side))) return;
  try {
    await sendMail(p.to, p.notice.mail);
  } catch (err) {
    // Not sent: the next message may try again.
    if (p.once) {
      await db()
        .from('agent_threads')
        .update(p.once.side === 'buyer' ? { buyer_mailed_at: null } : { agent_mailed_at: null })
        .eq('id', p.once.threadId);
    }
    throw err;
  }
}

/** Runs `work` once the answer is out; what fails there is logged. */
export function afterwards(what: string, work: () => Promise<void>): void {
  waitUntil(
    work().catch((err) =>
      console.error(`[messages] ${what}`, err instanceof Error ? err.message : err),
    ),
  );
}

/**
 * Calls whoever has this conversation on their screen to read it again, now
 * (phase1659; owner, 2027-01-01: 「发送后 tia那边没有立刻显示」). Without it the
 * phone finds out when it next asks, every ten seconds.
 */
export function tellOpen(threadId: string): void {
  afterwards('open', async () => {
    await db().channel(threadTopic(threadId)).httpSend(THREAD_MOVED, {});
  });
}

/** The address of a buyer's account. */
export async function accountEmail(userId: string): Promise<string | null> {
  const { data, error } = await db().auth.admin.getUserById(userId);
  if (error) throw new Error(`auth user: ${error.message}`);
  return data.user.email ?? null;
}

/** The list is among this buyer's Community Picks from now on. */
export async function keepPick(pickId: string, buyerId: string): Promise<void> {
  const { error } = await db()
    .from('community_pick_buyers')
    .upsert(
      { pick_id: pickId, user_id: buyerId },
      { onConflict: 'pick_id,user_id', ignoreDuplicates: true },
    );
  if (error) throw new Error(`community_pick_buyers: ${error.message}`);
}

/**
 * The agent sent a list, or new homes in one, to a client who has the app: the
 * list is among the client's Community Picks from now on, and they are told.
 * One sent to another agent (phase1669) is in their conversation alone.
 */
export function tellOfPicks(p: {
  /** Whose list it is. */
  agentId: string;
  threadId: string;
  pickId: string;
  code: string;
  title: string;
  /** New homes in a list they have; 0 for a new list. */
  homes: number;
}): void {
  afterwards('picks', async () => {
    const { data: thread, error } = await db()
      .from('agent_threads')
      .select(
        'agent_id, buyer_id, buyer_blocked_at, agent_blocked_at, agents(user_id, name, email)',
      )
      .eq('id', p.threadId)
      .maybeSingle();
    if (error) throw new Error(`agent_threads: ${error.message}`);
    const buyerId = thread?.buyer_id;
    if (!thread?.agents || !buyerId || thread.buyer_blocked_at || thread.agent_blocked_at) return;
    tellOpen(p.threadId);
    if (thread.agent_id !== p.agentId) {
      const { data: from, error: fromError } = await db()
        .from('agents')
        .select('name, email')
        .eq('id', p.agentId)
        .maybeSingle();
      if (fromError) throw new Error(`agents: ${fromError.message}`);
      if (!from || !thread.agents.user_id) return;
      await deliver({
        userId: thread.agents.user_id,
        to: thread.agents.email,
        notice: picksToBuyer({
          ...p,
          origin: siteOrigin(),
          agentName: from.name,
          agentEmail: from.email,
        }),
      });
      return;
    }
    await keepPick(p.pickId, buyerId);
    await deliver({
      userId: buyerId,
      to: await accountEmail(buyerId),
      notice: picksToBuyer({
        ...p,
        origin: siteOrigin(),
        agentName: thread.agents.name,
        agentEmail: thread.agents.email,
      }),
    });
  });
}

/**
 * A client sent their shortlist (phase1636: on every list, and told at once —
 * the notifier on the Mac looked each half hour). The agent's phone, and their
 * email with the whole of it, as the notifier sent both; and, when the client
 * has an account, a message of theirs in the conversation. One that reached
 * nothing is left for the notifier to send again.
 */
export function tellOfAnswers(p: {
  agentId: string;
  threadId: string | null;
  pickId: string;
  clientName: string;
  title: string;
  /** The client's page. */
  url: string;
  /** What `answer_told_at` was before this send. */
  toldBefore: string | null;
  /** The agent has just been told of one: no push and no mail now, the notifier's are to come. */
  later: boolean;
  answers: readonly MailAnswer[];
}): void {
  afterwards('shortlist', async () => {
    const { data: agent, error } = await db()
      .from('agents')
      .select('user_id, email')
      .eq('id', p.agentId)
      .maybeSingle();
    if (error) throw new Error(`agents: ${error.message}`);
    if (!agent) return;
    if (p.threadId) {
      const { data: thread } = await db()
        .from('agent_threads')
        .select('agent_id')
        .eq('id', p.threadId)
        .maybeSingle();
      const { error: saveError } = await db()
        .from('agent_messages')
        .insert({
          id: randomUUID(),
          thread_id: p.threadId,
          // From whoever the list was made for: the other agent, where its maker is the buyer.
          sender: thread && thread.agent_id !== p.agentId ? 'agent' : 'buyer',
          body: shortlistWords(p.answers),
          question: SHORTLIST,
        });
      if (saveError) console.error('[messages] shortlist', saveError.message);
      else tellOpen(p.threadId);
    }
    if (p.later) return;
    const count = (v: MailAnswer['verdict']) => p.answers.filter((a) => a.verdict === v).length;
    const [pushed, mailed] = await Promise.all([
      agent.user_id
        ? pushTo(
            agent.user_id,
            answersPush({
              pickId: p.pickId,
              clientName: p.clientName,
              liked: count('like'),
              maybe: count('maybe'),
              passed: count('pass'),
            }),
          ).catch((err) => {
            console.error('[messages] shortlist push', err instanceof Error ? err.message : err);
            return false;
          })
        : false,
      agent.email
        ? sendMail(agent.email, plainMail(answersMail(p))).then(
            () => true,
            (err) => {
              console.error('[messages] shortlist mail', err instanceof Error ? err.message : err);
              return false;
            },
          )
        : false,
    ]);
    if (pushed || mailed) return;
    await db().from('community_picks').update({ answer_told_at: p.toldBefore }).eq('id', p.pickId);
  });
}
