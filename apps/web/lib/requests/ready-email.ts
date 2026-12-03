/**
 * The email a requester gets when the community they asked for has a film
 * (phase627; owner 2026-12-03: 「邮件吧 with link to new community」).
 *
 * The link is the share link (`/watch/c/<slug>`): it opens the community in
 * the app where the app is installed and plays the film in the browser
 * where it is not. Plain text — one fact and one link.
 */
const HOST = 'https://www.percho.co';

export interface ReadyCommunity {
  slug: string;
  name: string;
  city: string | null;
}

export function readyLink(slug: string): string {
  return `${HOST}/watch/c/${slug}`;
}

export function readyEmail(c: ReadyCommunity): { subject: string; text: string } {
  const place = c.city ? `${c.name} in ${c.city}` : c.name;
  return {
    subject: `${c.name} is now on Percho`,
    text: `You asked for ${place}. Its video is ready:\n\n${readyLink(c.slug)}\n\nPercho`,
  };
}

/** For logs: an address is never written whole (CLAUDE.md §3.6). */
export function maskEmail(email: string): string {
  const [name = '', domain = ''] = email.split('@');
  return `${name.slice(0, 1)}***@${domain}`;
}
