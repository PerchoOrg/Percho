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
 * pass, one at a time (CLAUDE.md §7). The push the design drew for the agent
 * waits for a store build with notifications; email stands in.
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
import { type MailHome, agentMail, clientMail } from '../../apps/web/lib/picks/mail.js';
import { inBudget, newHomes, pickUrl } from '../../apps/web/lib/picks/rules.js';
import { maskEmail } from '../../apps/web/lib/requests/ready-email.js';
import type { PriceBand } from '../../packages/shared/src/finder.js';

const HOST = 'https://www.percho.co';
const LOOK_EVERY_MS = 30 * 60_000;
const MAX_PER_PASS = 30;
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
  mail: { subject: string; text: string },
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
  filters: { price?: PriceBand[] } | null;
  community_ids: string[];
  watch_new: boolean;
  homes_sent: string[];
  homes_skipped: string[];
  agent_told: string[];
};
type Home = MailHome & { id: string; communityId: string };

/** Every Active home in these communities, past PostgREST's 1000-row page. */
async function homesIn(communityIds: string[], names: Map<string, string>): Promise<Home[]> {
  const out: Home[] = [];
  for (let i = 0; i < communityIds.length; i += 100) {
    const ids = communityIds.slice(i, i + 100);
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb
        .from('listings')
        .select('id, community_id, price, beds, baths, address')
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
          address: r.address,
          community: names.get(r.community_id) ?? '',
        });
      }
      if ((data ?? []).length < 1000) break;
    }
  }
  return out.sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
}

const inBudgetOf = (pick: Pick, homes: readonly Home[]) =>
  homes.filter(
    (h) =>
      pick.community_ids.includes(h.communityId) && inBudget(h.price, pick.filters?.price ?? []),
  );

async function once(dry: boolean): Promise<void> {
  const { data: picks, error } = await sb
    .from('community_picks')
    .select(
      'id, code, agent_id, client_name, title, filters, community_ids, watch_new, homes_sent, homes_skipped, agent_told',
    )
    .is('closed_at', null)
    // A draft has not gone to the client yet (phase921): nothing to tell the agent.
    .eq('draft', false)
    .limit(1000);
  if (error) throw new Error(`community_picks: ${error.message}`);
  if (!picks?.length) return;
  const all = picks as Pick[];

  const communityIds = [...new Set(all.flatMap((p) => p.community_ids))];
  const agentIds = [...new Set(all.map((p) => p.agent_id))];
  const [communities, agents] = await Promise.all([
    sb.from('communities').select('id, name').in('id', communityIds),
    sb.from('agents').select('id, name, email').in('id', agentIds),
  ]);
  if (communities.error) throw new Error(`communities: ${communities.error.message}`);
  if (agents.error) throw new Error(`agents: ${agents.error.message}`);
  const names = new Map((communities.data ?? []).map((c) => [c.id, c.name as string]));
  const agentOf = new Map((agents.data ?? []).map((a) => [a.id, a]));
  const homes = await homesIn(communityIds, names);

  let sent = 0;

  // ── The agents ──────────────────────────────────────────────────────────────
  for (const pick of all) {
    if (sent >= MAX_PER_PASS) break;
    if (!pick.watch_new) continue;
    const agent = agentOf.get(pick.agent_id);
    if (!agent?.email) continue;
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
    if (dry) {
      console.log(`would tell agent ${maskEmail(agent.email)}: ${told.length} for list ${pick.id}`);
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
    try {
      await send(
        agent.email,
        agentMail({ clientName: pick.client_name, title: pick.title, homes: told }),
        {
          name: 'Percho',
        },
      );
      sent += 1;
      console.log(`told agent ${maskEmail(agent.email)}: ${told.length} for list ${pick.id}`);
    } catch (err) {
      await sb.from('community_picks').update({ agent_told: before }).eq('id', pick.id);
      console.error(
        `agent mail failed for list ${pick.id}:`,
        err instanceof Error ? err.message : err,
      );
    }
  }

  // ── The clients who follow a list ─────────────────────────────────────────
  const byId = new Map(all.map((p) => [p.id, p]));
  const { data: follows, error: fErr } = await sb
    .from('community_pick_follows')
    .select('id, pick_id, email, token, told, mailed_at')
    .is('stopped_at', null)
    .in('pick_id', [...byId.keys()].slice(0, 500))
    .limit(1000);
  if (fErr) throw new Error(`community_pick_follows: ${fErr.message}`);
  const now = Date.now();
  for (const f of follows ?? []) {
    if (sent >= MAX_PER_PASS) break;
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
          title: pick.title,
          homes: fresh,
          url: pickUrl(HOST, pick.code),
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
