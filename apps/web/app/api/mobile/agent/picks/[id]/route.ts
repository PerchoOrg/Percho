/**
 * One of an agent's Community Picks (phase888) — see `lib/picks/server.ts`.
 *
 *   GET    → 200 { pick: PickDetail } | 404
 *   PATCH  body PickPatch → 200 { pick: PickDetail } | 400 | 404
 *   DELETE → 200 { deleted: true } | 404
 *
 * Only the agent's own: every read and write is by id AND agent.
 */
import { requireAgent } from '@/lib/agent-films/server';
import { failed, readBody } from '@/lib/picks/http';
import { deletePick, patchPick, pickDetail } from '@/lib/picks/server';
import { timed } from '@/lib/site-health/timed';
import { pickPatchSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };
const notFound = () => NextResponse.json({ error: 'not_found' }, { status: 404 });
const UUID = /^[0-9a-f-]{36}$/i;

export const GET = timed(
  '/api/mobile/agent/picks/[id]',
  'GET',
  async function GET(req: Request, { params }: Ctx) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { id } = await params;
    if (!UUID.test(id)) return notFound();
    try {
      const pick = await pickDetail(auth.agent.id, id);
      return pick ? NextResponse.json({ pick }) : notFound();
    } catch (err) {
      return failed('detail', err);
    }
  },
);

export const PATCH = timed(
  '/api/mobile/agent/picks/[id]',
  'PATCH',
  async function PATCH(req: Request, { params }: Ctx) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { id } = await params;
    if (!UUID.test(id)) return notFound();
    const body = await readBody(req, pickPatchSchema);
    if ('response' in body) return body.response;
    try {
      const pick = await patchPick(auth.agent.id, id, body.data);
      return pick ? NextResponse.json({ pick }) : notFound();
    } catch (err) {
      return failed('patch', err);
    }
  },
);

export const DELETE = timed(
  '/api/mobile/agent/picks/[id]',
  'DELETE',
  async function DELETE(req: Request, { params }: Ctx) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { id } = await params;
    if (!UUID.test(id)) return notFound();
    try {
      return (await deletePick(auth.agent.id, id))
        ? NextResponse.json({ deleted: true })
        : notFound();
    } catch (err) {
      return failed('delete', err);
    }
  },
);
