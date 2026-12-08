import { continueHref } from '@/lib/auth/after-sign-in';
import { createClient } from '@/lib/supabase/server';
import { safeRedirectPath } from '@/lib/utils/safe-redirect';
import { redirect } from 'next/navigation';
import { GoogleButton } from '../_components/GoogleButton';
import { LoginForm } from './login-form';

type SearchParams = { redirect?: string; error?: string };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const supabase = await createClient();
  // getSession() reads cookie locally (~5ms) instead of round-tripping
  // to Supabase to validate the JWT (~150ms). Middleware re-validates on each
  // request — page-level check is defense-in-depth, not the source of truth.
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user ?? null;

  // Kept only when it is a path on this site; `/auth/continue` decides whether to honour it.
  const safeRedirect = safeRedirectPath(searchParams.redirect, '') || undefined;

  if (user) {
    redirect(continueHref(safeRedirect));
  }

  return (
    <div className="auth">
      {searchParams.error === 'auth_failed' ? (
        <p role="alert" className="alert">
          That sign-in link was invalid or expired. Try again.
        </p>
      ) : null}
      <LoginForm redirect={safeRedirect} />
      <GoogleButton redirect={safeRedirect} label="Sign in with Google" />
      <div className="alt">
        <p>
          <a href="/forgot-password">Forgot password?</a>
        </p>
        <p>
          Don&apos;t have an account?{' '}
          <a
            href={safeRedirect ? `/signup?redirect=${encodeURIComponent(safeRedirect)}` : '/signup'}
          >
            Sign up
          </a>
        </p>
      </div>
    </div>
  );
}
