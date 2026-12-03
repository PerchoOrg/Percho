/**
 * /admin/usage — the Dashboard's address until phase603. Kept as a redirect:
 * the link is in notes and bookmarks.
 */
import { redirect } from 'next/navigation';

export default async function UsageRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === 'string') query.set(key, value);
  }
  const qs = query.toString();
  redirect(qs ? `/admin/dashboard?${qs}` : '/admin/dashboard');
}
