/**
 * POST /api/site/builder-enquiry — the form on `/builders` (phase867).
 *
 *   body { name, company?, email, communities?, website? }
 *   → 200 { ok: true } | 400 | 429 | 500
 *
 * Stored as an `app_feedback` row (kind `question`, screen `site`), so it is
 * emailed to the owner with Reply-To the builder and listed in
 * /admin/feedback, as the app's messages are. The page's button was a
 * mailto: link before, which does nothing on a computer with no mail app
 * (owner 2026-12-09: 「talk to us没有用」).
 *
 * Caps per sender, as in `/api/mobile/feedback`: `PER_MINUTE` in memory and
 * `PER_DAY` from the table, the sender being their address hashed into the
 * row's `install_id`. The table's own email cap (20 an hour) bounds the rest.
 */

import { createHash } from 'node:crypto';
import { createServiceClient } from '@/lib/supabase/server';
import { builderEnquirySchema, enquiryBody } from '@/lib/zod/builder-enquiry';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PER_MINUTE = 3;
const PER_DAY = 10;

const recentBySender = new Map<string, number[]>();

function rateLimited(sender: string, now: number): boolean {
  const cutoff = now - 60_000;
  const stamps = (recentBySender.get(sender) ?? []).filter((t) => t > cutoff);
  if (stamps.length >= PER_MINUTE) {
    recentBySender.set(sender, stamps);
    return true;
  }
  stamps.push(now);
  recentBySender.set(sender, stamps);
  if (recentBySender.size > 10_000) recentBySender.clear();
  return false;
}

/** The caller's address, hashed into the uuid shape `install_id` takes; the address itself is not kept. */
function senderId(req: Request): string {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const h = createHash('sha256').update(`builder-enquiry:${ip}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export async function POST(req: Request) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = builderEnquirySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  }
  const f = parsed.data;
  // A bot filled the field people do not see: answer as if sent, keep nothing.
  if (f.website) return NextResponse.json({ ok: true });

  const sender = senderId(req);
  if (rateLimited(sender, Date.now())) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  const db = createServiceClient();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count: today } = await db
    .from('app_feedback')
    .select('id', { count: 'exact', head: true })
    .eq('install_id', sender)
    .gte('created_at', since);
  if ((today ?? 0) >= PER_DAY) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  const { error } = await db.from('app_feedback').insert({
    kind: 'question',
    body: enquiryBody(f),
    email: f.email,
    install_id: sender,
    screen: 'site',
  });
  if (error) {
    console.error('[site/builder-enquiry] insert failed', error.code);
    return NextResponse.json({ error: 'save_failed' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
