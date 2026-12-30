/**
 * POST /api/site/agent-signup — an agent's email address, left on the Agents
 * page.
 *
 *   body { email, wants: 'updates' | 'android', place?, source?, website? }
 *   → 200 { ok: true } | 400 | 429 | 500
 *
 * One row an address and thing asked for (`agent_signups`). An address sent
 * again answers the same as a new one, so the form never says who is on the
 * list; the place they name the second time is kept. Nothing is emailed.
 */

import { createServiceClient } from '@/lib/supabase/server';
import { rateLimiter } from '@/lib/utils/rate-limit';
import { agentSignupSchema } from '@/lib/zod/agent-signup';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const rateLimited = rateLimiter(5);

const UNIQUE_VIOLATION = '23505';

export async function POST(req: Request) {
  const parsed = agentSignupSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  const { email, wants, place, source, website } = parsed.data;
  // A bot filled the field people do not see: answer as if kept, keep nothing.
  if (website) return NextResponse.json({ ok: true });

  const sender = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (rateLimited(sender)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

  const table = createServiceClient().from('agent_signups');
  let { error } = await table.insert({
    email,
    wants,
    place: place || null,
    source: source ?? null,
  });
  if (error?.code === UNIQUE_VIOLATION) {
    error = place
      ? (await table.update({ place }).eq('email', email).eq('wants', wants)).error
      : null;
  }
  if (error) {
    console.error('[site/agent-signup] save failed', error.code);
    return NextResponse.json({ error: 'save_failed' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
