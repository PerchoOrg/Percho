/**
 * POST /api/mobile/events — the mobile telemetry queue's drain target.
 *
 *   body: { installId, events: [{ type, seq, at, listingId?, ...payload }] }
 *   → 200 { accepted } | 400 | 429 | 500
 *
 * The client transport contract (`state/event-queue.ts`): a batch may be
 * re-sent whenever an ack was lost, so acceptance must be idempotent — the
 * insert ignores (install_id, seq) duplicates and re-sending is always safe.
 *
 * Attribution: if the app sends its session token, events are stamped with
 * the user id; without one they stay anonymous. A bad token does NOT reject
 * the batch — telemetry must not be lost to an expired session.
 *
 * Rate limiting is in-memory per serverless instance — a soft ceiling
 * against a runaway client or a naive script, not a security boundary (same
 * posture as `lib/ai/rate-limit.ts`'s "soft ceiling against UI spam").
 * Honest drains are ~1 request per app-foreground, far under the cap.
 */

import { mobileUser } from '@/lib/agent-films/server';
import { timed } from '@/lib/site-health/timed';
import type { Json } from '@/lib/supabase/database.types';
import { createServiceClient } from '@/lib/supabase/server';
import { rateLimiter } from '@/lib/utils/rate-limit';
import { mobileEventsPayloadSchema } from '@/lib/zod/mobile-events';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

const RATE_LIMIT_PER_MIN = 12;
const rateLimited = rateLimiter(RATE_LIMIT_PER_MIN);

export const POST = timed('/api/mobile/events', 'POST', async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = mobileEventsPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  }

  if (rateLimited(parsed.data.installId)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  const userId = (await mobileUser(req))?.id ?? null;

  const rows = parsed.data.events.map((e) => ({
    install_id: parsed.data.installId,
    device_id: parsed.data.deviceId ?? null,
    user_id: userId,
    type: e.type,
    seq: e.seq,
    at: new Date(e.at).toISOString(),
    listing_id: e.listingId ?? null,
    // Parsed from JSON, so JSON-serializable by construction; zod's
    // passthrough output type just can't say so.
    payload: e as unknown as Json,
  }));

  const { error } = await createServiceClient()
    .from('mobile_events')
    .upsert(rows, { onConflict: 'install_id,seq', ignoreDuplicates: true });

  if (error) {
    console.error('[mobile-events] insert failed', error.message);
    return NextResponse.json({ error: 'insert_failed' }, { status: 500 });
  }

  return NextResponse.json({ accepted: rows.length });
});
