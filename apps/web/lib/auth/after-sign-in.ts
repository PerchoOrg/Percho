/**
 * Where the site sends someone who has just signed in (phase816).
 *
 * Percho is used in the iOS app, and the site has nothing behind sign-in for
 * a buyer or an agent. Since phase820 the site has no sign-up or password
 * pages either and nothing links to `/login` — it is how Percho's own team
 * reaches the admin console. Anyone else who does sign in lands on
 * `/welcome`, which points at the app; only an admin goes on to the console,
 * and only an admin's `?redirect=` is honoured, and only into `/admin`.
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
