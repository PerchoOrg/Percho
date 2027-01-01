/**
 * An agent's own code or link, `percho.co/messages/with/<slug>`, opened in the
 * app (phase1636) — see `connectTo` in `lib/messages/server.ts`.
 *
 *   GET  → 200 { agent: AgentToConnect } | 404 | 429   whose it is; open to everyone
 *   POST → 200 { threadId } | 401 | 403 own | 404 | 429   the caller is their client
 */
import { mobileUser, unauthorized } from '@/lib/agent-films/server';
import { agentToConnect, connectTo } from '@/lib/messages/server';
import { failed } from '@/lib/picks/http';
import { tooMany } from '@/lib/picks/limit';
import { timed } from '@/lib/site-health/timed';
import { agentSlugSchema } from '@/lib/zod/messages';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 20;

type Ctx = { params: Promise<{ slug: string }> };
const notFound = () => NextResponse.json({ error: 'not_found' }, { status: 404 });

export const GET = timed(
  '/api/mobile/messages/with/[slug]',
  'GET',
  async function GET(req: Request, { params }: Ctx) {
    const slug = agentSlugSchema.safeParse((await params).slug);
    if (!slug.success) return notFound();
    if (tooMany(req, 'agent-code', 30))
      return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
    try {
      const agent = await agentToConnect(slug.data);
      return agent ? NextResponse.json({ agent }) : notFound();
    } catch (err) {
      return failed('agent code', err);
    }
  },
);

export const POST = timed(
  '/api/mobile/messages/with/[slug]',
  'POST',
  async function POST(req: Request, { params }: Ctx) {
    const user = await mobileUser(req);
    if (!user) return unauthorized();
    const slug = agentSlugSchema.safeParse((await params).slug);
    if (!slug.success) return notFound();
    if (tooMany(req, 'agent-connect', 12))
      return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
    try {
      const came = await connectTo(user, slug.data);
      if (came === 'own') return NextResponse.json({ error: 'own' }, { status: 403 });
      return came ? NextResponse.json(came) : notFound();
    } catch (err) {
      return failed('agent connect', err);
    }
  },
);
