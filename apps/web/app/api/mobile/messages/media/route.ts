/**
 * Where to put the photos and videos of a message (phase1174) — see
 * `lib/messages/media.ts`.
 *
 *   POST body { items: [{ mime }] } (1–6) → 200 { uploads: [{ path, url }] }
 *        | 400 | 401 | 429 (too many at once, or a day's worth already) | 502
 *
 * The phone PUTs each file to its `url` (a signed upload address in the private
 * `message-media` bucket, 50 MB a file), then sends the message with the paths.
 */
import { mobileUser, unauthorized } from '@/lib/agent-films/server';
import { uploadSlots } from '@/lib/messages/media';
import { failed, readBody } from '@/lib/picks/http';
import { timed } from '@/lib/site-health/timed';
import { rateLimiter } from '@/lib/utils/rate-limit';
import { mediaSlotsSchema } from '@/lib/zod/messages';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

const rateLimited = rateLimiter(10);

export const POST = timed('/api/mobile/messages/media', 'POST', async function POST(req: Request) {
  const user = await mobileUser(req);
  if (!user) return unauthorized();
  if (rateLimited(user.id)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  const body = await readBody(req, mediaSlotsSchema);
  if ('response' in body) return body.response;
  try {
    const uploads = await uploadSlots(
      user.id,
      body.data.items.map((i) => i.mime),
    );
    if (uploads === 'over') return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
    return uploads
      ? NextResponse.json({ uploads })
      : NextResponse.json({ error: 'upload_provider_failed' }, { status: 502 });
  } catch (err) {
    return failed('message media slots', err);
  }
});
