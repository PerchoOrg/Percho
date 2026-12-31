/**
 * One of an agent's saved picks (phase893; GET and PATCH since phase902 —
 * owner: saved picks open like the Agent page, to see, edit and send).
 *
 *   GET    → 200 { saved: SavedDetail } | 404
 *   PATCH  body { name?, communityIds?, reasons? } → 200 { saved: SavedDetail } | 400 | 404
 *   DELETE → 200 { deleted: true } | 404  — lists already sent keep working.
 */
import { requireAgent } from '@/lib/agent-films/server';
import { failed, readBody } from '@/lib/picks/http';
import { deleteSaved, patchSaved, savedDetail } from '@/lib/picks/server';
import { timed } from '@/lib/site-health/timed';
import { savedPatchSchema } from '@/lib/zod/community-picks';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };
const notFound = () => NextResponse.json({ error: 'not_found' }, { status: 404 });
const UUID = /^[0-9a-f-]{36}$/i;

export const GET = timed(
  '/api/mobile/agent/picks/saved/[id]',
  'GET',
  async function GET(req: Request, { params }: Ctx) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { id } = await params;
    if (!UUID.test(id)) return notFound();
    try {
      const saved = await savedDetail(auth.agent.id, id);
      return saved ? NextResponse.json({ saved }) : notFound();
    } catch (err) {
      return failed('saved detail', err);
    }
  },
);

export const PATCH = timed(
  '/api/mobile/agent/picks/saved/[id]',
  'PATCH',
  async function PATCH(req: Request, { params }: Ctx) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { id } = await params;
    if (!UUID.test(id)) return notFound();
    const body = await readBody(req, savedPatchSchema);
    if ('response' in body) return body.response;
    try {
      const saved = await patchSaved(auth.agent.id, id, body.data);
      return saved ? NextResponse.json({ saved }) : notFound();
    } catch (err) {
      return failed('saved patch', err);
    }
  },
);

export const DELETE = timed(
  '/api/mobile/agent/picks/saved/[id]',
  'DELETE',
  async function DELETE(req: Request, { params }: Ctx) {
    const auth = await requireAgent(req);
    if ('response' in auth) return auth.response;
    const { id } = await params;
    if (!UUID.test(id)) return notFound();
    try {
      return (await deleteSaved(auth.agent.id, id))
        ? NextResponse.json({ deleted: true })
        : notFound();
    } catch (err) {
      return failed('saved delete', err);
    }
  },
);
