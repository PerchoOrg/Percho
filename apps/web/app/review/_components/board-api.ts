/** The one way the /review pages talk to `/api/review/boards/<id>`. */
import type { BoardActionBody } from '@/lib/zod/film-board';

export async function boardAction(
  id: string,
  body: BoardActionBody,
): Promise<{ ok: boolean; error?: string; swapping?: number }> {
  const res = await fetch(`/api/review/boards/${id}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    swapping?: number;
  };
  return res.ok
    ? { ok: json.ok !== false, swapping: json.swapping }
    : { ok: false, error: json.error ?? `failed (${res.status})` };
}

/**
 * A board's answer, with the facts marked on it left out first (phase1288):
 * the Mac builds the community's page soon after a pass, so the list has to
 * be there before it.
 */
export async function answerBoard(
  id: string,
  body: BoardActionBody,
  factsOut: ReadonlySet<string> | undefined,
): ReturnType<typeof boardAction> {
  if (factsOut?.size) {
    const r = await boardAction(id, { action: 'drop-facts', lines: [...factsOut] });
    if (!r.ok) return r;
  }
  return boardAction(id, body);
}

/** Let go of a board as the page closes; nothing waits for the answer. */
export function releaseOnLeave(id: string) {
  const blob = new Blob([JSON.stringify({ action: 'release' })], { type: 'application/json' });
  navigator.sendBeacon(`/api/review/boards/${id}`, blob);
}
