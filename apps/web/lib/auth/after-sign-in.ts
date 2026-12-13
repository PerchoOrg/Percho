/**
 * Where the site sends someone who has just signed in (phase816).
 *
 * Percho is used in the iOS app, and the site has nothing behind sign-in for
 * a buyer or an agent. Since phase820 the site has no sign-up or password
 * pages either and nothing links to `/login` — it is how Percho's own team
 * reaches the admin console. Anyone else who does sign in lands on
 * `/welcome`, which points at the app; only an admin goes on to the console,
 * and only an admin's `?redirect=` is honoured, and only into `/admin` (or
 * `/review`). A reviewer (phase1032) goes to `/review` and nowhere else.
 */
import { safeRedirectPath } from '@/lib/utils/safe-redirect';

export const SIGNED_IN_HOME = '/welcome';
const ADMIN_HOME = '/admin';
const REVIEW_HOME = '/review';

/** Who the signed-in person is to the console: `agents.is_admin` / `is_reviewer`. */
export type ConsoleRole = 'admin' | 'reviewer' | null;

export function roleOf(agent: { is_admin?: boolean; is_reviewer?: boolean } | null): ConsoleRole {
  return agent?.is_admin ? 'admin' : agent?.is_reviewer ? 'reviewer' : null;
}

const inside = (path: string, home: string) => path === home || path.startsWith(`${home}/`);

export function afterSignIn(role: ConsoleRole, requested: string | null | undefined): string {
  if (!role) return SIGNED_IN_HOME;
  const home = role === 'admin' ? ADMIN_HOME : REVIEW_HOME;
  const path = safeRedirectPath(requested, home);
  if (inside(path, REVIEW_HOME)) return path;
  return role === 'admin' && inside(path, ADMIN_HOME) ? path : home;
}

/** The address a form goes to once its session exists; the server there decides the rest. */
export function continueHref(requested: string | null | undefined): string {
  const path = safeRedirectPath(requested, '');
  return path ? `/auth/continue?redirect=${encodeURIComponent(path)}` : '/auth/continue';
}
