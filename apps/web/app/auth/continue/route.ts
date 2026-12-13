/**
 * GET /auth/continue — where every sign-in on the site ends up (phase816).
 *
 * The forms and the OAuth callback come here once a session exists; this
 * reads who it is and sends them on (`afterSignIn`): an admin to the console,
 * everyone else to `/welcome`. With no session it is the way to the sign-in
 * page, which is also what a signed-out visit to `/admin` becomes.
 */
import { afterSignIn, roleOf } from '@/lib/auth/after-sign-in';
import { createClient } from '@/lib/supabase/server';
import { safeRedirectPath } from '@/lib/utils/safe-redirect';
import { type NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const requested = url.searchParams.get('redirect');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const login = new URL('/login', url);
    const path = safeRedirectPath(requested, '');
    if (path) login.searchParams.set('redirect', path);
    return NextResponse.redirect(login);
  }

  const { data: agent } = await supabase
    .from('agents')
    .select('is_admin, is_reviewer')
    .eq('user_id', user.id)
    .maybeSingle();
  return NextResponse.redirect(new URL(afterSignIn(roleOf(agent), requested), url));
}
