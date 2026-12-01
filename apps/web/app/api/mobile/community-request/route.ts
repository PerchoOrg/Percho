/**
 * POST /api/mobile/community-request — "Request this community" (phase507).
 *
 *   body: { installId, q }
 *   → 200 { ok: true } | 400 | 429 | 500
 *
 * Shown under every empty search, to every user (owner 2026-12-01: buyers
 * and agents alike). A repeat of the same words from the same install is
 * the same request — the insert ignores the (install_id, q) duplicate.
 *
 * What the words named is settled here, not taken from the app (phase508):
 * a city or a community, and which one when that is certain.
 *
 * Attribution and rate limiting follow `/api/mobile/events`: the session
 * token, when sent, stamps the user id (a bad one does not reject); the
 * per-install cap is a soft in-memory ceiling, not a security boundary.
 */

import { resolveSearchPlace } from '@/lib/listings/search-place';
import { createAnonClient, createServiceClient } from '@/lib/supabase/server';
import { mobileCommunityRequestSchema } from '@/lib/zod/mobile-community-request';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

const RATE_LIMIT_PER_MIN = 10;
const recentByInstall = new Map<string, number[]>();

function rateLimited(installId: string, now: number): boolean {
  const cutoff = now - 60_000;
  const stamps = (recentByInstall.get(installId) ?? []).filter((t) => t > cutoff);
  if (stamps.length >= RATE_LIMIT_PER_MIN) {
    recentByInstall.set(installId, stamps);
    return true;
  }
  stamps.push(now);
  recentByInstall.set(installId, stamps);
  if (recentByInstall.size > 10_000) recentByInstall.clear();
  return false;
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = mobileCommunityRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  }

  if (rateLimited(parsed.data.installId, Date.now())) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let userId: string | null = null;
  const authHeader = req.headers.get('authorization') ?? '';
  if (authHeader.startsWith('Bearer ')) {
    const { data } = await createAnonClient().auth.getUser(authHeader.slice('Bearer '.length));
    userId = data.user?.id ?? null;
  }

  let place: Awaited<ReturnType<typeof resolveSearchPlace>> = null;
  try {
    place = await resolveSearchPlace(parsed.data.q);
  } catch (err) {
    // The words are the request; what they named can be settled later.
    console.warn('[community-request] place read failed', err instanceof Error ? err.message : err);
  }

  const { error } = await createServiceClient()
    .from('community_requests')
    .upsert(
      {
        q: parsed.data.q,
        install_id: parsed.data.installId,
        user_id: userId,
        place_kind: place?.kind ?? null,
        place_name: place?.name ?? null,
        community_id: place?.communityId ?? null,
      },
      { onConflict: 'install_id,q', ignoreDuplicates: true },
    );

  if (error) {
    console.error('[community-request] insert failed', error.message);
    return NextResponse.json({ error: 'insert_failed' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
