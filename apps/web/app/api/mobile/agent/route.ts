/**
 * The signed-in user as an agent (phase426).
 *
 *   GET  /api/mobile/agent   → 200 { agent } | 401 | 403 { error: 'not_agent' }
 *   POST /api/mobile/agent   body AgentJoin → 200 { agent } | 400 | 401 | 500
 *
 * POST is the You tab's "I'm an agent" screen: it adds an agents row to the
 * app account (or updates the card of one that has it). iOS sign-ups are
 * buyers (migration 20261025023000); this is the one way an app account
 * becomes an agent, and it is the owner's decision of 2026-11-28 to let an
 * agent sign themselves up in the app. The card needs a name, a brokerage
 * and a phone or an email; the licence number is optional.
 */
import {
  type AgentRow,
  agentCard,
  agentOf,
  mobileUser,
  notAgent,
  shareCardEnabled,
  unauthorized,
} from '@/lib/agent-films/server';
import { VIDEO_DOWNLOADS } from '@/lib/share/share-cut';
import { timed } from '@/lib/site-health/timed';
import { createServiceClient } from '@/lib/supabase/server';
import { nextCandidate, slugify } from '@/lib/utils/slug';
import { AgentJoin } from '@/lib/zod/agent-films';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

/**
 * The agent's card. `canShareVideo` is what the app's share sheet reads to
 * offer the film as a file (phase592) — no agent's since phase1627; without
 * it the share button opens the link sheet at once, in every version.
 * `shareCard` is the paid part: their card on the film's closing page and
 * on the shared page, where otherwise one line names them (phase637); the
 * app words its share panel by it.
 */
const ownCard = async (agent: AgentRow) => ({
  ...agentCard(agent),
  canShareVideo: VIDEO_DOWNLOADS,
  shareCard: await shareCardEnabled(agent.id),
  /** The photo review and the film re-cut are the owner's (phase611). */
  canReviewPhotos: agent.super_admin === true,
});

export const GET = timed('/api/mobile/agent', 'GET', async function GET(req: Request) {
  const user = await mobileUser(req);
  if (!user) return unauthorized();
  const agent = await agentOf(user.id);
  if (!agent) return notAgent();
  return NextResponse.json({ agent: await ownCard(agent) });
});

export const POST = timed('/api/mobile/agent', 'POST', async function POST(req: Request) {
  const user = await mobileUser(req);
  if (!user) return unauthorized();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = AgentJoin.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_input', issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const input = parsed.data;
  const card = {
    name: input.name,
    brokerage: input.brokerage,
    phone: input.phone || null,
    license_no: input.licence || null,
  };
  // `agents.email` is required and is the card's email. Without one typed,
  // it is the sign-in address (an Apple relay address still reaches them).
  const email = input.email || user.email;
  if (!email) {
    return NextResponse.json(
      { error: 'invalid_input', issues: { email: ['email required'] } },
      { status: 400 },
    );
  }

  const db = createServiceClient();
  const existing = await agentOf(user.id);
  if (existing) {
    const { error } = await db
      .from('agents')
      .update({ ...card, email })
      .eq('id', existing.id);
    if (error) {
      console.error('[mobile/agent] update failed', error.code);
      return NextResponse.json({ error: 'save_failed' }, { status: 500 });
    }
  } else {
    // A taken slug (23505) moves to the next candidate; the last try is
    // random so a common name cannot exhaust the loop. A 23505 on user_id
    // is a second tap that already won — the read below finds its row.
    const base = slugify(input.name, { fallback: 'agent' });
    for (let attempt = 0; attempt < 5; attempt++) {
      const slug =
        attempt < 4
          ? nextCandidate(base, attempt)
          : `${base.slice(0, 57)}-${Math.random().toString(36).slice(2, 8)}`;
      const { error } = await db.from('agents').insert({ ...card, email, user_id: user.id, slug });
      if (!error) break;
      if (error.code !== '23505') {
        console.error('[mobile/agent] insert failed', error.code);
        return NextResponse.json({ error: 'save_failed' }, { status: 500 });
      }
      if (await agentOf(user.id)) break;
    }
  }

  const agent = await agentOf(user.id);
  return agent
    ? NextResponse.json({ agent: await ownCard(agent) })
    : NextResponse.json({ error: 'save_failed' }, { status: 500 });
});
