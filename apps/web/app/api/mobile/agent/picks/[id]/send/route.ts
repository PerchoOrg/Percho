/**
 * POST /api/mobile/agent/picks/<id>/send — the agent sent some of a list's
 * new homes to the client (by the share sheet, with the list's link) and
 * passed over the rest (phase888). The sent ones show NEW on the client's
 * page; neither is new again, in this list or in another of the same client's
 * (phase1671). `notify`: sent in the app, tell the client (phase1137).
 *
 *   body { sent: uuid[], skipped: uuid[], notify?: true } → 200 { pick: PickDetail } | 400 | 404
 */
import { requireAgent } from '@/lib/agent-films/server';
import { clientLists } from '@/lib/messages/server';
import { failed, readBody } from '@/lib/picks/http';
import { passOver, sendHomes } from '@/lib/picks/server';
import { timed } from '@/lib/site-health/timed';
import { pickSendSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

export const POST = timed(
  '/api/mobile/agent/picks/[id]/send',
  'POST',
  async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { id } = await params;
    if (!/^[0-9a-f-]{36}$/i.test(id))
      return NextResponse.json({ error: 'not_found' }, { status: 404 });
    const body = await readBody(req, pickSendSchema);
    if ('response' in body) return body.response;
    try {
      const { sent, skipped, notify } = body.data;
      const elsewhere = async () => {
        const lists = await clientLists(auth.agent.id, id);
        const others = (lists ?? []).filter((l) => l !== id);
        await passOver(auth.agent.id, others, [...sent, ...skipped]);
      };
      const [pick] = await Promise.all([
        sendHomes(auth.agent.id, id, sent, skipped, notify),
        // What is sent is sent: said to have failed, it would be sent again.
        elsewhere().catch((err) =>
          console.error(`pass over beside list ${id}:`, err instanceof Error ? err.message : err),
        ),
      ]);
      return pick
        ? NextResponse.json({ pick })
        : NextResponse.json({ error: 'not_found' }, { status: 404 });
    } catch (err) {
      return failed('send', err);
    }
  },
);
