import { afterSignIn, roleOf } from '@/lib/auth/after-sign-in';
import { createClient } from '@/lib/supabase/server';
/**
 * Auth callback. Two callers land here with `?code=`: an emailed sign-in or
 * recovery link, and since phase314 Google sign-in (`GoogleButton`). We
 * exchange the code for a session (cookies are written via the server client)
 * and send the person on by the same rule every sign-in follows
 * (`afterSignIn`): an admin to the console, everyone else to `/welcome`.
 */
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');

  if (!code) {
    return NextResponse.redirect(new URL('/login?error=auth_failed', url));
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(new URL('/login?error=auth_failed', url));
  }

  const { data: agent } = data.user
    ? await supabase
        .from('agents')
        .select('is_admin, is_reviewer')
        .eq('user_id', data.user.id)
        .maybeSingle()
    : { data: null };
  const target = afterSignIn(roleOf(agent), url.searchParams.get('redirect'));
  return NextResponse.redirect(new URL(target, url));
}
