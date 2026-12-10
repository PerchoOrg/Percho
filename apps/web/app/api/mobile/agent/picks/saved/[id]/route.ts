/**
 * DELETE /api/mobile/agent/picks/saved/<id> — saved picks the agent no longer
 * wants (phase893). Lists already sent from them keep working.
 *
 *   → 200 { deleted: true } | 404
 */
import { requireAgent } from '@/lib/agent-films/server';
import { failed } from '@/lib/picks/http';
import { deleteSaved } from '@/lib/picks/server';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id))
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  try {
    return (await deleteSaved(auth.agent.id, id))
      ? NextResponse.json({ deleted: true })
      : NextResponse.json({ error: 'not_found' }, { status: 404 });
  } catch (err) {
    return failed('saved delete', err);
  }
}
