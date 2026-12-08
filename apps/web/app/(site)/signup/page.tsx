import { continueHref } from '@/lib/auth/after-sign-in';
import { createClient } from '@/lib/supabase/server';
import { safeRedirectPath } from '@/lib/utils/safe-redirect';
import { redirect } from 'next/navigation';
import { GoogleButton } from '../_components/GoogleButton';
import { SignupForm } from './signup-form';

type SearchParams = { redirect?: string };

export default async function SignupPage({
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

  const safeRedirect = safeRedirectPath(searchParams.redirect, '') || undefined;

  if (user) {
    redirect(continueHref(safeRedirect));
  }

  return (
    <div className="auth">
      <SignupForm redirect={safeRedirect} />
      <GoogleButton redirect={safeRedirect} label="Sign up with Google" />
      <p className="alt">
        Already have an account?{' '}
        <a href={safeRedirect ? `/login?redirect=${encodeURIComponent(safeRedirect)}` : '/login'}>
          Sign in
        </a>
      </p>
    </div>
  );
}
