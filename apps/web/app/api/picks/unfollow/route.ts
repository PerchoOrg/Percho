/**
 * GET /api/picks/unfollow?token=<uuid> — the link at the foot of every mail
 * about a followed Community Picks list (phase888). One tap stops it; the
 * answer is a line of text.
 */
import { unfollow } from '@/lib/picks/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const page = (line: string, status = 200) =>
  new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Percho</title><body style="font:17px/1.5 -apple-system,BlinkMacSystemFont,sans-serif;margin:0;padding:48px 24px;color:#111"><p style="max-width:420px;margin:0 auto">${line}</p></body>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );

export async function GET(req: Request) {
  const token = z.string().uuid().safeParse(new URL(req.url).searchParams.get('token'));
  if (!token.success) return page('This link is not complete.', 400);
  try {
    return (await unfollow(token.data))
      ? page('Done. You won’t get emails about this list any more.')
      : page('This link is not complete.', 404);
  } catch (err) {
    console.error('[picks] unfollow', err instanceof Error ? err.message : err);
    return page('Something went wrong. Please try again.', 500);
  }
}
