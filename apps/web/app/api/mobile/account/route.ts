/**
 * Mobile account endpoint.
 *
 *   DELETE /api/mobile/account   (Authorization: Bearer <supabase access token>)
 *   → 204 | 401 { error } | 500 { error }
 *
 * The in-app "Delete account" App Review 5.1.1(v) requires. Deleting an auth
 * user needs the service role, which must never ship in the app bundle — so
 * the app proves who it is with its session token and this route does the
 * privileged part. Authorization is the token itself: `auth.getUser(jwt)`
 * both validates the signature/expiry and names the ONLY user this call may
 * delete, so there is nothing else to check.
 *
 * The user's saves, their feed taste and their messages with agents go with
 * the row — `saved_listings.user_id`, `saved_communities.user_id`,
 * `buyer_tastes.user_id` and `agent_threads.buyer_id` reference
 * `auth.users on delete cascade`. The photos and videos they sent in messages
 * are files, not rows, so they are removed here first (phase1174): a failure
 * there stops the deletion rather than leave them behind with nobody's name.
 */

import { forgetUploads } from '@/lib/messages/media';
import { timed } from '@/lib/site-health/timed';
import { createAnonClient, createServiceClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

export const DELETE = timed('/api/mobile/account', 'DELETE', async function DELETE(req: Request) {
  const authHeader = req.headers.get('authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length) : '';
  if (!token) {
    return NextResponse.json({ error: 'missing bearer token' }, { status: 401 });
  }

  const { data, error } = await createAnonClient().auth.getUser(token);
  if (error || !data.user) {
    return NextResponse.json({ error: 'invalid or expired token' }, { status: 401 });
  }

  try {
    await forgetUploads(data.user.id);
  } catch (err) {
    console.error('[account] uploads', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'account deletion failed' }, { status: 500 });
  }
  const { error: deleteError } = await createServiceClient().auth.admin.deleteUser(data.user.id);
  if (deleteError) {
    return NextResponse.json({ error: 'account deletion failed' }, { status: 500 });
  }

  return new NextResponse(null, { status: 204 });
});
