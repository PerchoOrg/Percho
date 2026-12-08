/**
 * Where the site sends someone who has just signed in (phase816).
 *
 * Percho is used in the iOS app. The site keeps sign-in, sign-up and password
 * reset — an account made here is the account the app signs in with — but has
 * nothing behind them for a buyer or an agent (owner, 2026-12-08: 「可以注册登录
 * 等 但是redirect到app上用」). So everyone lands on `/welcome`, which points at
 * the app; only an admin goes on to the admin console, and only an admin's
 * `?redirect=` is honoured, and only into `/admin`.
 */
import { safeRedirectPath } from '@/lib/utils/safe-redirect';

export const SIGNED_IN_HOME = '/welcome';
const ADMIN_HOME = '/admin';

export function afterSignIn(isAdmin: boolean, requested: string | null | undefined): string {
  if (!isAdmin) return SIGNED_IN_HOME;
  const path = safeRedirectPath(requested, ADMIN_HOME);
  return path === ADMIN_HOME || path.startsWith(`${ADMIN_HOME}/`) ? path : ADMIN_HOME;
}

/** The address a form goes to once its session exists; the server there decides the rest. */
export function continueHref(requested: string | null | undefined): string {
  const path = safeRedirectPath(requested, '');
  return path ? `/auth/continue?redirect=${encodeURIComponent(path)}` : '/auth/continue';
}
