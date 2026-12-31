/**
 * One photo or video of a message (phase1174) — see `lib/messages/media.ts`.
 *
 *   GET → 302 to a signed address | 401 | 404
 *
 * For the sender and the two people of the thread only; anybody else, and any
 * path that is not a file of ours, gets 404.
 */
import { mobileUser, unauthorized } from '@/lib/agent-films/server';
import { signedFor } from '@/lib/messages/media';
import { failed } from '@/lib/picks/http';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

type Ctx = { params: Promise<{ path: string[] }> };

export const GET = timed(
  '/api/mobile/messages/media/[...path]',
  'GET',
  async function GET(req: Request, { params }: Ctx) {
    const user = await mobileUser(req);
    if (!user) return unauthorized();
    try {
      const url = await signedFor(user.id, (await params).path.join('/'));
      return url
        ? NextResponse.redirect(url, 302)
        : NextResponse.json({ error: 'not_found' }, { status: 404 });
    } catch (err) {
      return failed('message media', err);
    }
  },
);
