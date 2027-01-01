/**
 * Who sent a request about a Community Picks link (phase1636): the account of
 * the app's token, if it came with one, and the page's or the app's own id.
 * The id is also kept in a cookie the server sets, so that a page is drawn with
 * its person's answers on it: what a page stores itself Safari clears after a
 * week without a visit.
 */
import { mobileUser } from '@/lib/agent-films/server';
import { browserIdSchema } from '@/lib/zod/community-picks';
import type { Visitor } from './people';

export const BROWSER_COOKIE = 'percho-picks-browser';
/**
 * Who a page is drawn for when its browser has no cookie yet: nobody has this
 * id, so a link somebody has answered on does not show them that person's
 * answers. (An app from before sends no id at all, and is read as the list's
 * own client: `standingOf`.)
 */
export const FIRST_VISIT = 'firstvisit';
const YEAR_S = 60 * 60 * 24 * 365;

export async function visitorOf(
  req: Request,
  ids: { browser?: string | undefined; me?: string | undefined },
): Promise<Visitor> {
  return { user: await mobileUser(req), browser: ids.browser, me: ids.me };
}

/** An id off an address or a cookie; undefined when it is not one. */
export function browserIdOf(value: string | null | undefined): string | undefined {
  const read = browserIdSchema.safeParse(value);
  return read.success ? read.data : undefined;
}

/** The cookie that keeps this browser's id, for the pages of links alone. */
export const browserCookie = (id: string) => ({
  name: BROWSER_COOKIE,
  value: id,
  path: '/p',
  maxAge: YEAR_S,
  sameSite: 'lax' as const,
  secure: true,
  httpOnly: true,
});
