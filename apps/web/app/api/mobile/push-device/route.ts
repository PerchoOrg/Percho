/**
 * The phone the app runs on, for pushes (phase945). Owner, 2026-12-10:
 * 「watch for new home 可以有app提示」.
 *
 *   POST   body { token, environment, platform: 'ios' }               → 200 { ok } | 400 | 401 | 500
 *          body { token, environment: 'production', platform: 'android' }
 *   DELETE body { token }                                             → 200 { ok } | 400 | 401 | 500
 *
 * POST registers the phone's native token for the signed-in user — an
 * iPhone's APNs token, an Android phone's FCM registration token; the app
 * sends it whenever it starts signed in with notifications allowed, and when
 * the user first allows them. A token already held by another account moves
 * to this one: it is the same phone, signed in as someone else now. DELETE,
 * on sign-out, forgets it — only if it is the caller's.
 *
 * The table is written with the service role after the session is read
 * (CLAUDE.md §3.7); RLS on `push_devices` has no policies.
 */
import { mobileUser, unauthorized } from '@/lib/agent-films/server';
import { timed } from '@/lib/site-health/timed';
import { createServiceClient } from '@/lib/supabase/server';
import { pushDeviceForgetSchema, pushDeviceSchema } from '@/lib/zod/push-device';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// A write is cut off at a minute (phase1601): with no limit, one waited 300 s
// on a database that did not answer.
export const maxDuration = 60;

async function body(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

export const POST = timed('/api/mobile/push-device', 'POST', async function POST(req: Request) {
  const user = await mobileUser(req);
  if (!user) return unauthorized();
  const parsed = pushDeviceSchema.safeParse(await body(req));
  if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });

  const { error } = await createServiceClient().from('push_devices').upsert(
    {
      user_id: user.id,
      token: parsed.data.token,
      environment: parsed.data.environment,
      platform: parsed.data.platform,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'token' },
  );
  if (error) {
    console.error('push-device register failed:', error.message);
    return NextResponse.json({ error: 'server_error' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
});

export const DELETE = timed(
  '/api/mobile/push-device',
  'DELETE',
  async function DELETE(req: Request) {
    const user = await mobileUser(req);
    if (!user) return unauthorized();
    const parsed = pushDeviceForgetSchema.safeParse(await body(req));
    if (!parsed.success) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });

    const { error } = await createServiceClient()
      .from('push_devices')
      .delete()
      .eq('token', parsed.data.token)
      .eq('user_id', user.id);
    if (error) {
      console.error('push-device forget failed:', error.message);
      return NextResponse.json({ error: 'server_error' }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  },
);
