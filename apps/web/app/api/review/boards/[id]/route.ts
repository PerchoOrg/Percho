/**
 * POST /api/review/boards/<id> — what a reviewer does with a storyboard
 * (phase1032): hold / release it, pass it (render and put on show), send marked shots back
 * (re-plan keeping the rest), say a community has too few photos (look again,
 * phase1049), take facts off the community's page (phase1288), send the film on show back with a note
 * or with its photos changed (phase1404), try the Mac's failed
 * work again, bring a board waiting for photos back to be reviewed, or have a
 * community's lines written again. A community's photos may be put in another
 * order with any of its answers (phase1392). See `lib/review/boards.ts`.
 *
 * Reviewer-gated; the board tables are service-role only, so the write runs
 * with the service key after the check (CLAUDE.md §3 rule 7).
 */
import { requireReviewer } from '@/lib/auth/require-reviewer';
import {
  BoardError,
  changeShown,
  cutBack,
  dropBoardFacts,
  holdBoard,
  passBoard,
  releaseBoard,
  reopenBoard,
  reorderBoard,
  retryBoard,
  sendBack,
  tellAgain,
  tooFew,
} from '@/lib/review/boards';
import { createServiceClient } from '@/lib/supabase/server';
import { boardActionBody } from '@/lib/zod/film-board';
import { NextResponse } from 'next/server';
import { z } from 'zod';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await requireReviewer();
  if (!me) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'no such board' }, { status: 404 });
  }
  const parsed = boardActionBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'bad request' }, { status: 400 });
  const body = parsed.data;
  const sb = createServiceClient();
  try {
    // The order first: what is answered is the board as it was looked at (phase1392).
    // A film on show takes its order on the board it is sent back as.
    if (body.action !== 'change-shown' && 'order' in body && body.order)
      await reorderBoard(sb, id, me.id, body.order);
    switch (body.action) {
      case 'hold':
        return NextResponse.json({ ok: await holdBoard(sb, id, me.id) });
      case 'release':
        await releaseBoard(sb, id, me.id);
        break;
      case 'pass':
        return NextResponse.json({ ok: true, ...(await passBoard(sb, id, me.id, me.user_id)) });
      case 'send-back':
        await sendBack(sb, id, me.id, me.user_id, body.marks);
        break;
      case 'drop-facts':
        await dropBoardFacts(sb, id, me.id, body.lines);
        break;
      case 'cut-back':
        await cutBack(sb, id, me.id, body.note);
        break;
      case 'change-shown':
        await changeShown(sb, id, me.id, me.user_id, body);
        break;
      case 'retry':
        await retryBoard(sb, id, me.user_id);
        break;
      case 'too-few':
        await tooFew(sb, id, me.id, me.user_id);
        break;
      case 'reopen':
        await reopenBoard(sb, id);
        break;
      case 'retell':
        await tellAgain(sb, id, me.id, me.user_id);
        break;
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof BoardError)
      return NextResponse.json({ error: e.message }, { status: e.status });
    console.error('[review] board action failed', body.action, e);
    return NextResponse.json({ error: e instanceof Error ? e.message : 'failed' }, { status: 500 });
  }
}
