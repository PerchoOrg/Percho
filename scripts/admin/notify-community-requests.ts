/**
 * Tell a requester the community they asked for has a film (phase627).
 *
 * Owner, 2026-12-03: 「邮件吧 with link to new community」. A request made in
 * the app since phase625 comes from a signed-in account and, when the
 * requester picked a candidate, names one community. Once that community is
 * live in the app this sends its requester one email with the share link.
 *
 *   · which requests: `community_id` and `user_id` set, `notified_at` empty.
 *     A request that is only words or a pin names no community — nothing is
 *     sent for it until someone settles which community it was.
 *   · "live" is asked of the app's own list, `/api/mobile/map/places` — the
 *     set a buyer can open — so the link in the email always lands.
 *   · once: `notified_at` is set BEFORE the send, by an update that only
 *     takes a row still empty, and cleared again if the send fails.
 *   · at most MAX_PER_PASS emails a pass, one at a time (CLAUDE.md §7).
 *   · a reply goes to `RESEND_REPLY_TO_EMAIL` when that is set (phase628;
 *     owner: 「回复地址设成我的」) — the sender's own box is read by nobody.
 *
 * launchd keeps this running (`com.percho.request-notify.plist`). As with
 * `run-share-cuts.ts`, it never ends and each look is `--once` in a process
 * of its own, so a merge reaches it without a restart. After loading the
 * plist: `launchctl kickstart gui/$(id -u)/com.percho.request-notify`.
 *
 * Usage, from apps/web:
 *   pnpm requests:notify --dry    # who would be written to; sends nothing
 *   pnpm requests:notify --once   # one look, then stop
 *   pnpm requests:notify          # look every ten minutes, for good (launchd)
 *
 * Runs with the service role from scripts/admin/ (CLAUDE.md §3).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { maskEmail, readyEmail } from '../../apps/web/lib/requests/ready-email.js';

const PLACES_URL = 'https://www.percho.co/api/mobile/map/places';
const LOOK_EVERY_MS = 10 * 60_000;
const MAX_PER_PASS = 20;

// Fill missing vars from .env.local (run from apps/web, as the usage says).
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
const replyTo = process.env.RESEND_REPLY_TO_EMAIL;
if (!url || !key || !resendKey || !from) {
  console.error(
    'NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / RESEND_API_KEY / RESEND_FROM_EMAIL not found in .env.local',
  );
  process.exit(1);
}
const sb = createClient(url, key);

/** Slugs of the communities a buyer can open now. */
async function liveSlugs(): Promise<Set<string>> {
  const res = await fetch(PLACES_URL);
  if (!res.ok) throw new Error(`places ${res.status}`);
  const { places } = (await res.json()) as { places: { kind: string; slug: string }[] };
  return new Set(places.filter((p) => p.kind === 'community').map((p) => p.slug));
}

async function send(to: string, mail: { subject: string; text: string }): Promise<void> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: from?.includes('<') ? from : `Percho <${from}>`,
      to: [to],
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: mail.subject,
      text: mail.text,
    }),
  });
  if (!res.ok) throw new Error(`resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

async function once(dry: boolean): Promise<void> {
  const { data: waiting, error } = await sb
    .from('community_requests')
    .select('id, user_id, community_id')
    .not('community_id', 'is', null)
    .not('user_id', 'is', null)
    .is('notified_at', null)
    .order('created_at', { ascending: true })
    .limit(500);
  if (error) throw new Error(`requests read failed: ${error.message}`);
  if (!waiting?.length) return;

  const ids = [...new Set(waiting.map((r) => r.community_id as string))];
  const [live, communities] = await Promise.all([
    liveSlugs(),
    sb.from('communities').select('id, slug, name, city').in('id', ids),
  ]);
  if (communities.error) throw new Error(`communities read failed: ${communities.error.message}`);
  const ready = new Map(
    (communities.data ?? []).filter((c) => live.has(c.slug)).map((c) => [c.id, c]),
  );

  let sent = 0;
  for (const r of waiting) {
    const community = ready.get(r.community_id as string);
    if (!community) continue;
    if (sent >= MAX_PER_PASS) break;

    const { data: user } = await sb.auth.admin.getUserById(r.user_id as string);
    const to = user.user?.email;
    if (!to) continue;
    if (dry) {
      console.log(`would write to ${maskEmail(to)} about ${community.name} (${community.slug})`);
      sent += 1;
      continue;
    }

    // Only a row still empty is taken, so two passes cannot both send.
    const claim = await sb
      .from('community_requests')
      .update({ notified_at: new Date().toISOString() })
      .eq('id', r.id)
      .is('notified_at', null)
      .select('id');
    if (claim.error || !claim.data?.length) continue;
    try {
      await send(to, readyEmail(community));
      sent += 1;
      console.log(`wrote to ${maskEmail(to)} about ${community.name}`);
    } catch (err) {
      await sb.from('community_requests').update({ notified_at: null }).eq('id', r.id);
      console.error(`send failed for request ${r.id}:`, err instanceof Error ? err.message : err);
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
    // A failed look must not end the watching; it is tried again in ten minutes.
    spawnSync('pnpm', ['--silent', 'requests:notify', '--once'], { stdio: 'inherit' });
    await wait(LOOK_EVERY_MS);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
