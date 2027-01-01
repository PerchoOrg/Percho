/**
 * New homes in agents' Community Picks lists, told by email (phase888).
 *
 * Owner, 2026-12-10: 「agent subscribe 有更新再给clients发 也可以client自己订阅
 * 现在免费」. Two kinds of mail, from `apps/web/lib/picks/mail.ts`:
 *
 *   · the agent, for each open list they follow (`watch_new`): the homes in
 *     budget that the client has not been sent, the agent did not pass over,
 *     and the agent has not been told about (`agent_told`). They send them
 *     from the app; nothing goes to the client from here.
 *   · a client who followed a list (`community_pick_follows`): the homes in
 *     budget not yet mailed to them (`told`), at most one mail a day, with a
 *     link that stops them. Replies go to the agent.
 *
 * "New" is read off the listings the 6-hourly FMLS refresh keeps
 * (`refresh-fmls-listings.ts`); this looks every half hour. A list's or a
 * follower's homes are marked told BEFORE the send and put back if it fails,
 * so two passes never mail the same home twice. At most MAX_PER_PASS mails a
 * pass, one at a time (CLAUDE.md §7).
 *
 * And by push (phase945; owner: 「watch for new home 可以有app提示」), to the
 * phones in `push_devices`: an iPhone straight to Apple
 * (`apps/web/lib/push/apns.ts`), an Android phone straight to Google
 * (`apps/web/lib/push/fcm.ts`), chosen in `apps/web/lib/push/senders.ts`:
 *
 *   · the agent's phone, with their email: the same homes, the same
 *     `agent_told`, so nothing is told twice. It opens the screen that sends
 *     them. An agent with the app and no email is told by push alone.
 *   · a buyer's phone, for a list they follow by email (the address is their
 *     account's) or opened in the app (`community_pick_buyers`): the homes in
 *     budget not yet pushed to them (`push_pick_told`), every pass, before
 *     their once-a-day email. It opens their picks. Who gets what is
 *     `buyerPushes` in `apps/web/lib/picks/push.ts`.
 *
 * Without an APNs key in the environment no iPhone is pushed to, and without
 * `FCM_SERVICE_ACCOUNT` no Android phone: such a phone is not read as a phone
 * at all, and the emails go on as before.
 *
 * Usage, from apps/web:
 *   pnpm picks:notify --dry    # who would be written to; sends nothing
 *   pnpm picks:notify --once   # one look, then stop
 *   pnpm picks:notify          # look every half hour, for good (launchd)
 *
 * Runs with the service role from scripts/admin/ (CLAUDE.md §3).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import {
  type MailAnswer,
  type MailHome,
  type MailPlace,
  agentMail,
  answersMail,
  clientMail,
} from '../../apps/web/lib/picks/mail.js';
import {
  type PushHome,
  agentPush,
  answersPush,
  buyerPush,
  buyerPushes,
} from '../../apps/web/lib/picks/push.js';
import { asksNothing, fitsList, newHomes } from '../../apps/web/lib/picks/rules.js';
import type { PushMessage } from '../../apps/web/lib/push/payload.js';
import {
  type StoredDevice,
  closeSenders,
  pushSendersFromEnv,
  reaches,
  sendPush,
} from '../../apps/web/lib/push/senders.js';
import { maskEmail } from '../../apps/web/lib/requests/ready-email.js';
import { pickBriefOf } from '../../apps/web/lib/zod/buyer-brief.js';
import { storedFilters } from '../../apps/web/lib/zod/community-picks.js';
import { PASS_REASONS, PASS_REASON_WORDS } from '../../packages/shared/src/picks.js';

const HOST = 'https://www.percho.co';
const LOOK_EVERY_MS = 30 * 60_000;
const MAX_PER_PASS = 30;
/** Pushes cost nothing, but a runaway pass should still stop somewhere. */
const MAX_PUSHES_PER_PASS = 300;
/** A client is mailed at most once in this long. */
const CLIENT_GAP_MS = 20 * 60 * 60_000;

for (const p of ['../../.env.local', '.env.local']) {
  if (!existsSync(p)) continue;
  for (const m of readFileSync(p, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const resendKey = process.env.RESEND_API_KEY;
const from = process.env.RESEND_FROM_EMAIL;
if (!url || !key || !resendKey || !from) {
  console.error(
    'NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / RESEND_API_KEY / RESEND_FROM_EMAIL not found in .env.local',
  );
  process.exit(1);
}
const sb = createClient(url, key);
const fromAddress = from.includes('<') ? (from.match(/<(.+)>/)?.[1] ?? from) : from;

async function send(
  to: string,
  mail: { subject: string; text: string; html?: string },
  opts: { name: string; replyTo?: string | null },
): Promise<void> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: `${opts.name.replace(/[<>"]/g, '')} <${fromAddress}>`,
      to: [to],
      ...(opts.replyTo ? { reply_to: opts.replyTo } : {}),
      subject: mail.subject,
      text: mail.text,
      ...(mail.html ? { html: mail.html } : {}),
    }),
  });
  if (!res.ok) throw new Error(`resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

type Pick = {
  id: string;
  code: string;
  agent_id: string;
  client_name: string;
  title: string;
  filters: unknown;
  /** A buyer's brief (phase1063): the homes that are the list's are those that fit it. */
  brief: unknown;
  /** The client pressed "Send my shortlist"; and when the agent was told of it. */
  answered_at: string | null;
  answer_told_at: string | null;
  city_ids: string[];
  community_ids: string[];
  watch_new: boolean;
  homes_sent: string[];
  homes_skipped: string[];
  agent_told: string[];
};
type Home = MailHome &
  PushHome & {
    communityId: string;
    sqft: number | null;
    high: string | null;
    middle: string | null;
    /** For a brief that takes only new or nearly new homes. */
    built: number | null;
    condition: string[];
  };

/**
 * A list a buyer opened in the app while signed in. The table comes from
 * another change, not this script's; typed here until database.types.ts has
 * it, and read as empty while it is not there yet.
 */
type PickBuyerRow = { pick_id: string; user_id: string; opened_at: string };

/** Every row a read gives, past PostgREST's 1000-row page. */
async function everyRow<T>(
  what: string,
  read: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await read(from, from + 999);
    if (error) throw new Error(`${what}: ${error.message}`);
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) return out;
  }
}

/** The account emails of these users, for matching a follow's address. */
async function emailsOf(userIds: ReadonlySet<string>): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>([...userIds].map((id) => [id, null]));
  for (let page = 1; ; page += 1) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`auth users: ${error.message}`);
    for (const u of data.users) if (out.has(u.id)) out.set(u.id, u.email ?? null);
    if (data.users.length < 1000) return out;
  }
}

/** Every Active home in these communities, past PostgREST's 1000-row page. */
async function homesIn(communityIds: string[], names: Map<string, string>): Promise<Home[]> {
  const out: Home[] = [];
  for (let i = 0; i < communityIds.length; i += 100) {
    const ids = communityIds.slice(i, i + 100);
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb
        .from('listings')
        .select(
          'id, community_id, price, beds, baths, sqft, address, source, source_id, year_built, high:home_details->schools->>high, middle:home_details->schools->>middle, condition:home_details->features->condition',
        )
        .in('community_id', ids)
        .eq('status', 'active')
        .order('id')
        .range(from, from + 999);
      if (error) throw new Error(`listings: ${error.message}`);
      for (const r of data ?? []) {
        out.push({
          id: r.id,
          communityId: r.community_id,
          price: r.price,
          beds: r.beds,
          baths: r.baths,
          sqft: r.sqft,
          address: r.address,
          high: r.high ?? null,
          middle: r.middle ?? null,
          built: r.year_built ?? null,
          condition: Array.isArray(r.condition)
            ? r.condition.filter((c): c is string => typeof c === 'string')
            : [],
          community: names.get(r.community_id) ?? '',
          // Its page on the site, as the list's own page links it (phase953).
          path:
            r.source === 'fmls_bridge' && r.source_id
              ? `/v/fmls/${encodeURIComponent(r.source_id)}`
              : null,
        });
      }
      if ((data ?? []).length < 1000) break;
    }
  }
  return out.sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
}

/** Nothing was asked of a home: what is told of it names no budget. */
const namesNoBudget = (pick: Pick) =>
  pickBriefOf(pick.brief) === null && asksNothing(storedFilters(pick.filters));

const inBudgetOf = (pick: Pick, homes: readonly Home[]) =>
  homes.filter(
    (h) =>
      pick.community_ids.includes(h.communityId) &&
      fitsList(h, { filters: storedFilters(pick.filters), brief: pickBriefOf(pick.brief) }),
  );

/**
 * A list's communities as its page draws them — cover, city, figures, homes in
 * budget — for the client's mail (phase950). Read from the page's own public
 * route so the mail says what the page says; on any failure the mail goes
 * with the homes by name alone.
 */
async function placesOf(code: string): Promise<MailPlace[]> {
  try {
    const res = await fetch(`${HOST}/api/picks/${encodeURIComponent(code)}`);
    if (!res.ok) return [];
    const body = (await res.json()) as {
      page?: {
        closed: boolean;
        places?: {
          kind?: string;
          id: string;
          slug: string;
          name: string;
          place: string;
          cover: string;
          price: string | null;
          facts: string[];
          homesInBudget: unknown[];
        }[];
      };
    };
    return (body.page?.places ?? [])
      .filter((x) => x.kind !== 'city')
      .map((x) => ({
        id: x.id,
        slug: x.slug,
        name: x.name,
        place: x.place,
        cover: x.cover,
        figures: [x.price, ...x.facts.slice(0, 2)].filter(Boolean).join(' · '),
        inBudget: x.homesInBudget.length,
      }));
  } catch {
    return [];
  }
}

async function once(dry: boolean): Promise<void> {
  const { data: picks, error } = await sb
    .from('community_picks')
    .select(
      'id, code, agent_id, client_name, title, filters, brief, answered_at, answer_told_at, city_ids, community_ids, watch_new, homes_sent, homes_skipped, agent_told',
    )
    .is('closed_at', null)
    // A draft has not gone to the client yet (phase921): nothing to tell the agent.
    // (A client's sent shortlist clears it — `answered` in lib/picks/server.ts.)
    .eq('draft', false)
    .limit(1000);
  if (error) throw new Error(`community_picks: ${error.message}`);
  if (!picks?.length) return;
  const all = picks as Pick[];

  const communityIds = [...new Set(all.flatMap((p) => p.community_ids))];
  const agentIds = [...new Set(all.map((p) => p.agent_id))];
  const [communities, agents] = await Promise.all([
    sb.from('communities').select('id, name').in('id', communityIds),
    sb.from('agents').select('id, name, email, user_id, brokerage, slug').in('id', agentIds),
  ]);
  if (communities.error) throw new Error(`communities: ${communities.error.message}`);
  if (agents.error) throw new Error(`agents: ${agents.error.message}`);
  const names = new Map((communities.data ?? []).map((c) => [c.id, c.name as string]));
  const agentOf = new Map((agents.data ?? []).map((a) => [a.id, a]));
  const homes = await homesIn(communityIds, names);

  // ── The phones ──────────────────────────────────────────────────────────────
  const senders = pushSendersFromEnv();
  // Read failing (the table not migrated yet) is no phones, not no emails.
  const devices = senders
    ? await everyRow<StoredDevice & { user_id: string }>('push_devices', (a, b) =>
        sb
          .from('push_devices')
          .select('user_id, token, environment, platform')
          .order('id')
          .range(a, b),
      ).catch((err: unknown) => {
        console.warn(err instanceof Error ? err.message : err);
        return [];
      })
    : [];
  const phonesOf = new Map<string, StoredDevice[]>();
  for (const d of devices) {
    // A phone whose service has no key here (an Android phone before Firebase
    // is set up) is no phone: its owner is told by email, as before.
    if (!senders || !reaches(senders, d)) continue;
    phonesOf.set(d.user_id, [
      ...(phonesOf.get(d.user_id) ?? []),
      { token: d.token, environment: d.environment, platform: d.platform },
    ]);
  }
  let pushes = 0;
  /** To every phone the user has; true when at least one took it. */
  const pushTo = async (userId: string, message: PushMessage): Promise<boolean> => {
    if (!senders) return false;
    pushes += 1;
    let delivered = false;
    for (const device of phonesOf.get(userId) ?? []) {
      const r = await sendPush(senders, device, message);
      if (r.ok) delivered = true;
      else if (r.gone) {
        // The app was removed, or the token is not one: Apple, or Google, will not take it again.
        await sb.from('push_devices').delete().eq('token', r.token);
        console.log(`push: forgot a gone phone (${r.reason ?? r.status})`);
      } else console.error(`push failed: ${r.status} ${r.reason ?? ''}`);
    }
    return delivered;
  };

  let sent = 0;

  // ── The agents ──────────────────────────────────────────────────────────────
  for (const pick of all) {
    if (sent >= MAX_PER_PASS) break;
    if (!pick.watch_new) continue;
    const agent = agentOf.get(pick.agent_id);
    const phones = agent?.user_id ? (phonesOf.get(agent.user_id) ?? []) : [];
    if (!agent || (!agent.email && phones.length === 0)) continue;
    const budget = inBudgetOf(pick, homes);
    const fresh = new Set(
      newHomes(
        budget.map((h) => h.id),
        pick.homes_sent,
        [...pick.homes_skipped, ...pick.agent_told],
      ),
    );
    const told = budget.filter((h) => fresh.has(h.id));
    if (told.length === 0) continue;
    const who = agent.email ? maskEmail(agent.email) : `agent ${agent.id}`;
    if (dry) {
      console.log(
        `would tell agent ${who}: ${told.length} for list ${pick.id}, ${phones.length} phone(s)`,
      );
      sent += 1;
      continue;
    }
    const before = pick.agent_told;
    const claim = await sb
      .from('community_picks')
      .update({ agent_told: [...before, ...told.map((h) => h.id)] })
      .eq('id', pick.id)
      .eq('agent_told', `{${before.join(',')}}`)
      .select('id');
    if (claim.error || !claim.data?.length) continue;
    // The phone first, then the inbox. Told is told when either got it; only
    // when both failed are the homes put back for the next pass.
    const pushed =
      phones.length > 0 && agent.user_id && pushes < MAX_PUSHES_PER_PASS
        ? await pushTo(
            agent.user_id,
            agentPush({ pickId: pick.id, clientName: pick.client_name, homes: told }),
          )
        : false;
    let mailed = false;
    if (agent.email) {
      try {
        await send(
          agent.email,
          agentMail({
            clientName: pick.client_name,
            title: pick.title,
            homes: told,
            any: namesNoBudget(pick),
          }),
          {
            name: 'Percho',
          },
        );
        mailed = true;
      } catch (err) {
        console.error(
          `agent mail failed for list ${pick.id}:`,
          err instanceof Error ? err.message : err,
        );
      }
    }
    if (!mailed && !pushed) {
      await sb.from('community_picks').update({ agent_told: before }).eq('id', pick.id);
      continue;
    }
    sent += 1;
    console.log(
      `told agent ${who}: ${told.length} for list ${pick.id}${mailed ? ' by email' : ''}${pushed ? ' by push' : ''}`,
    );
  }

  // ── A client sent their shortlist (phase1063) ─────────────────────────────
  for (const pick of all) {
    if (sent >= MAX_PER_PASS) break;
    if (!pick.answered_at || (pick.answer_told_at && pick.answer_told_at >= pick.answered_at)) {
      continue;
    }
    const agent = agentOf.get(pick.agent_id);
    const phones = agent?.user_id ? (phonesOf.get(agent.user_id) ?? []) : [];
    if (!agent || (!agent.email && phones.length === 0)) continue;
    const [places, cities, cityNames] = await Promise.all([
      sb
        .from('community_pick_reactions')
        .select('community_id, verdict, pass_reason, note')
        .eq('pick_id', pick.id),
      sb
        .from('community_pick_city_reactions')
        .select('city_id, verdict, pass_reason, note')
        .eq('pick_id', pick.id),
      sb.from('city_geo_units').select('id, name').in('id', pick.city_ids),
    ]);
    if (places.error || cities.error || cityNames.error) {
      console.error(`answers read failed for list ${pick.id}`);
      continue;
    }
    const cityName = new Map((cityNames.data ?? []).map((c) => [c.id, c.name as string]));
    const answerOf = new Map<string, { verdict: unknown; pass_reason: unknown; note: unknown }>([
      ...(places.data ?? []).map((r) => [r.community_id as string, r] as const),
      ...(cities.data ?? []).map((r) => [r.city_id as string, r] as const),
    ]);
    // Only the places the page shows: a community still waiting for its film
    // is not one the client left unanswered.
    const onPage = new Set((await placesOf(pick.code)).map((x) => x.id));
    const shown = (id: string) => onPage.size === 0 || onPage.has(id);
    const answers: MailAnswer[] = [...pick.city_ids, ...pick.community_ids.filter(shown)].map(
      (id) => {
        const r = answerOf.get(id);
        // A reason is a pass's: one left behind by an answer since changed is not said.
        const reason =
          r?.verdict === 'pass' ? PASS_REASONS.find((x) => x === r.pass_reason) : undefined;
        return {
          name: cityName.get(id) ?? names.get(id) ?? 'A community',
          verdict:
            r?.verdict === 'like' || r?.verdict === 'maybe' || r?.verdict === 'pass'
              ? r.verdict
              : null,
          reason: reason ? PASS_REASON_WORDS[reason] : null,
          note: typeof r?.note === 'string' && r.note ? r.note : null,
        };
      },
    );
    const who = agent.email ? maskEmail(agent.email) : `agent ${agent.id}`;
    if (dry) {
      console.log(`would tell agent ${who}: the shortlist of list ${pick.id} was sent`);
      sent += 1;
      continue;
    }
    // Claimed first, on the field the claim changes: two passes at once tell the agent once.
    const unclaimed = sb
      .from('community_picks')
      .update({ answer_told_at: pick.answered_at })
      .eq('id', pick.id);
    const claim = await (pick.answer_told_at
      ? unclaimed.eq('answer_told_at', pick.answer_told_at)
      : unclaimed.is('answer_told_at', null)
    ).select('id');
    if (claim.error || !claim.data?.length) continue;
    const count = (v: MailAnswer['verdict']) => answers.filter((a) => a.verdict === v).length;
    const pushed =
      phones.length > 0 && agent.user_id && pushes < MAX_PUSHES_PER_PASS
        ? await pushTo(
            agent.user_id,
            answersPush({
              pickId: pick.id,
              clientName: pick.client_name,
              liked: count('like'),
              maybe: count('maybe'),
              passed: count('pass'),
            }),
          )
        : false;
    let mailed = false;
    if (agent.email) {
      try {
        await send(
          agent.email,
          answersMail({
            clientName: pick.client_name,
            title: pick.title,
            url: `${HOST}/p/${pick.code}`,
            answers,
          }),
          { name: 'Percho' },
        );
        mailed = true;
      } catch (err) {
        console.error(
          `answers mail failed for list ${pick.id}:`,
          err instanceof Error ? err.message : err,
        );
      }
    }
    if (!mailed && !pushed) {
      await sb
        .from('community_picks')
        .update({ answer_told_at: pick.answer_told_at })
        .eq('id', pick.id);
      continue;
    }
    sent += 1;
    console.log(
      `told agent ${who}: shortlist sent for list ${pick.id}${mailed ? ' by email' : ''}${pushed ? ' by push' : ''}`,
    );
  }

  // ── The clients who follow a list ─────────────────────────────────────────
  const byId = new Map(all.map((p) => [p.id, p]));
  // Stopped follows too: a buyer who stopped the email is not pushed either.
  const { data: follows, error: fErr } = await sb
    .from('community_pick_follows')
    .select('id, pick_id, email, token, told, mailed_at, stopped_at')
    .in('pick_id', [...byId.keys()].slice(0, 500))
    .limit(1000);
  if (fErr) throw new Error(`community_pick_follows: ${fErr.message}`);

  // ── The buyers' phones, before their email ────────────────────────────────
  if (phonesOf.size > 0) {
    const pickIds = [...byId.keys()].slice(0, 500);
    const claims = await everyRow<PickBuyerRow>('community_pick_buyers', (a, b) =>
      sb
        .from('community_pick_buyers')
        .select('pick_id, user_id, opened_at')
        .in('pick_id', pickIds)
        .order('pick_id')
        .order('user_id')
        .range(a, b),
    ).catch((err: unknown) => {
      console.warn(err instanceof Error ? err.message : err);
      return [];
    });
    const told = await everyRow<{ pick_id: string; user_id: string; told: string[] }>(
      'push_pick_told',
      (a, b) =>
        sb
          .from('push_pick_told')
          .select('pick_id, user_id, told')
          .in('pick_id', pickIds)
          .order('pick_id')
          .order('user_id')
          .range(a, b),
    );
    // Without the emails a follow matches no one; the lists opened in the
    // app still do.
    const noEmails = () =>
      new Map<string, string | null>([...phonesOf.keys()].map((id) => [id, null]));
    const users = (follows ?? []).length
      ? await emailsOf(new Set(phonesOf.keys())).catch((err: unknown) => {
          console.warn(err instanceof Error ? err.message : err);
          return noEmails();
        })
      : noEmails();
    const plans = buyerPushes({
      inBudget: new Map(all.map((p) => [p.id, inBudgetOf(p, homes)])),
      users,
      follows: (follows ?? []) as {
        pick_id: string;
        email: string;
        told: string[];
        stopped_at: string | null;
      }[],
      claims,
      told,
    });
    for (const plan of plans) {
      if (pushes >= MAX_PUSHES_PER_PASS) break;
      const pick = byId.get(plan.pickId);
      const agent = pick ? agentOf.get(pick.agent_id) : undefined;
      if (!pick || !agent) continue;
      if (dry) {
        if (plan.homes.length > 0) {
          console.log(`would push buyer ${plan.userId}: ${plan.homes.length} for list ${pick.id}`);
        }
        continue;
      }
      // Marked before the push, as the emails are; a row another pass changed
      // meanwhile is left to it.
      const mark = plan.before
        ? await sb
            .from('push_pick_told')
            .update({ told: plan.told, pushed_at: new Date().toISOString() })
            .eq('pick_id', plan.pickId)
            .eq('user_id', plan.userId)
            .eq('told', `{${plan.before.join(',')}}`)
            .select('pick_id')
        : await sb
            .from('push_pick_told')
            .insert({
              pick_id: plan.pickId,
              user_id: plan.userId,
              told: plan.told,
              pushed_at: plan.homes.length > 0 ? new Date().toISOString() : null,
            })
            .select('pick_id');
      if (mark.error || !mark.data?.length) continue;
      if (plan.homes.length === 0) continue;
      const pushed = await pushTo(
        plan.userId,
        buyerPush({
          pickId: pick.id,
          code: pick.code,
          agentName: agent.name,
          homes: plan.homes,
          any: namesNoBudget(pick),
        }),
      );
      if (pushed) {
        console.log(`pushed buyer ${plan.userId}: ${plan.homes.length} for list ${pick.id}`);
        continue;
      }
      const back = sb.from('push_pick_told');
      if (plan.before) {
        await back
          .update({ told: plan.before })
          .eq('pick_id', plan.pickId)
          .eq('user_id', plan.userId);
      } else {
        await back.delete().eq('pick_id', plan.pickId).eq('user_id', plan.userId);
      }
    }
  }

  // ── The clients' email ────────────────────────────────────────────────────
  const now = Date.now();
  for (const f of follows ?? []) {
    if (sent >= MAX_PER_PASS) break;
    if (f.stopped_at) continue;
    if (f.mailed_at && now - Date.parse(f.mailed_at) < CLIENT_GAP_MS) continue;
    const pick = byId.get(f.pick_id);
    const agent = pick ? agentOf.get(pick.agent_id) : undefined;
    if (!pick || !agent) continue;
    const told = new Set(f.told as string[]);
    const fresh = inBudgetOf(pick, homes).filter((h) => !told.has(h.id));
    if (fresh.length === 0) continue;
    if (dry) {
      console.log(`would mail client ${maskEmail(f.email)}: ${fresh.length} for list ${pick.id}`);
      sent += 1;
      continue;
    }
    const claim = await sb
      .from('community_pick_follows')
      .update({ told: [...told, ...fresh.map((h) => h.id)], mailed_at: new Date().toISOString() })
      .eq('id', f.id)
      .eq('told', `{${[...told].join(',')}}`)
      .select('id');
    if (claim.error || !claim.data?.length) continue;
    try {
      await send(
        f.email,
        clientMail({
          agentName: agent.name,
          agentBrokerage: agent.brokerage,
          title: pick.title,
          homes: fresh,
          any: namesNoBudget(pick),
          places: await placesOf(pick.code),
          site: HOST,
          listPath: `/p/${pick.code}`,
          // Counted per agent, as the list page's app links are (phase933).
          source: `picks-email-${agent.slug ?? ''}`.slice(0, 40).replace(/-$/, ''),
          stopUrl: `${HOST}/api/picks/unfollow?token=${f.token}`,
        }),
        { name: `${agent.name} via Percho`, replyTo: agent.email },
      );
      sent += 1;
      console.log(`mailed client ${maskEmail(f.email)}: ${fresh.length} for list ${pick.id}`);
    } catch (err) {
      await sb
        .from('community_pick_follows')
        .update({ told: f.told, mailed_at: f.mailed_at })
        .eq('id', f.id);
      console.error(
        `client mail failed for follow ${f.id}:`,
        err instanceof Error ? err.message : err,
      );
    }
  }
  // An open HTTP/2 connection would keep `--once` from ending.
  if (senders) closeSenders(senders);
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main(): Promise<void> {
  const dry = process.argv.includes('--dry');
  if (dry || process.argv.includes('--once')) {
    await once(dry);
    return;
  }
  for (;;) {
    // A failed look must not end the watching; it is tried again next time.
    spawnSync('pnpm', ['--silent', 'picks:notify', '--once'], { stdio: 'inherit' });
    await wait(LOOK_EVERY_MS);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
