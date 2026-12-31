/**
 * The agents a buyer can find and write to (phase1151) — see `agentsToFind`
 * in `lib/messages/server.ts`.
 *
 *   GET /api/mobile/agents → 200 { agents: FoundAgent[] }
 *
 * Open to everyone, as the feed that carries the same agents on their cards
 * is: a buyer writes first and signs in at Send.
 */
import { agentsToFind } from '@/lib/messages/server';
import { failed } from '@/lib/picks/http';
import { timed } from '@/lib/site-health/timed';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

export const GET = timed('/api/mobile/agents', 'GET', async function GET() {
  try {
    return NextResponse.json({ agents: await agentsToFind() });
  } catch (err) {
    return failed('agents', err);
  }
});
