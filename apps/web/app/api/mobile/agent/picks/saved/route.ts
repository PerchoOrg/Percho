/**
 * GET /api/mobile/agent/picks/saved — the agent's saved picks, to start new
 * picks from (phase893; owner: 「可以给别的clients reuse」).
 *
 *   → 200 { saved: SavedPicks[] } | 401 | 403
 */
import { requireAgent } from '@/lib/agent-films/server';
import { failed } from '@/lib/picks/http';
import { listSaved } from '@/lib/picks/server';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export const GET = timed('/api/mobile/agent/picks/saved', 'GET', async function GET(req: Request) {
  const auth = await requireAgent(req);
  if ('response' in auth) return auth.response;
  try {
    return NextResponse.json({ saved: await listSaved(auth.agent.id) });
  } catch (err) {
    return failed('saved', err);
  }
});
