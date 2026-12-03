/**
 * POST /api/mobile/community-request — "Request this community" (phase507).
 *
 *   body: { installId, q, communityId? | pin?: { lat, lng } }
 *   → 200 { ok: true } | 400 | 429 | 500
 *
 * Shown under every empty search, to every user (owner 2026-12-01: buyers
 * and agents alike). A repeat of the same words from the same install is
 * the same request — the insert ignores the (install_id, q) duplicate.
 *
 * What the words named is settled here, not taken from the app (phase508):
 * a city or a community, and which one when that is certain.
 *
 * When it is not certain the requester says (phase625; owner 2026-12-03,
 * after "rivewalk" could not be placed): `communityId` is the candidate
 * they picked — read back here, never trusted for its name — and `pin` is
 * where they put it on the map when it was none of them, kept with the
 * community nearest that point. Either one REPLACES an earlier request for
 * the same words, which knew less.
 *
 * The app sends a request only from a signed-in account since phase625
 * (owner: 「request new must sign up and log in first」). The token is not
 * yet required here: bundles from before that OTA still send without one.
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

  const { q, installId, communityId, pin } = parsed.data;
  let settled: Settled;
  if (communityId) {
    const picked = await pickedCommunity(communityId);
    if (!picked) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
    settled = picked;
  } else if (pin) {
    settled = {
      ...UNPLACED,
      lat: pin.lat,
      lng: pin.lng,
      pin_near: await nearestTo(pin),
    };
  } else {
    settled = await namedByWords(q);
  }

  const { error } = await createServiceClient()
    .from('community_requests')
    .upsert(
      { q, install_id: installId, user_id: userId, ...settled },
      // The bare words never overwrite what an earlier request said.
      { onConflict: 'install_id,q', ignoreDuplicates: !communityId && !pin },
    );

  if (error) {
    console.error('[community-request] insert failed', error.message);
    return NextResponse.json({ error: 'insert_failed' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

/** The place columns of one request. A replaced row keeps none of the old ones. */
type Settled = {
  place_kind?: string | null;
  place_name?: string | null;
  community_id?: string | null;
  lat?: number | null;
  lng?: number | null;
  pin_near?: string | null;
};

const UNPLACED = { place_kind: null, place_name: null, community_id: null };
const UNPINNED = { lat: null, lng: null, pin_near: null };

async function namedByWords(q: string): Promise<Settled> {
  try {
    const place = await resolveSearchPlace(q);
    return {
      place_kind: place?.kind ?? null,
      place_name: place?.name ?? null,
      community_id: place?.communityId ?? null,
    };
  } catch (err) {
    // The words are the request; what they named can be settled later.
    console.warn('[community-request] place read failed', err instanceof Error ? err.message : err);
    return UNPLACED;
  }
}

/** The candidate the requester picked, named with its city — several share a name. */
async function pickedCommunity(id: string): Promise<Settled | null> {
  const { data, error } = await createAnonClient()
    .from('communities')
    .select('id, name, city')
    .eq('id', id)
    .eq('status', 'active')
    .maybeSingle();
  if (error) console.warn('[community-request] community read failed', error.message);
  if (!data) return null;
  return {
    place_kind: 'community',
    place_name: [data.name, data.city].filter(Boolean).join(', '),
    community_id: data.id,
    ...UNPINNED,
  };
}

/** "Name, City" of the community nearest the pin; the point stands without it. */
async function nearestTo(pin: { lat: number; lng: number }): Promise<string | null> {
  const { data, error } = await createAnonClient().rpc('match_community', {
    p_lat: pin.lat,
    p_lng: pin.lng,
  });
  if (error) console.warn('[community-request] nearest read failed', error.message);
  const near = data?.[0];
  return near ? [near.name, near.city].filter(Boolean).join(', ') : null;
}
