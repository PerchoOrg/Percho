/**
 * /admin/feedback — every message sent from the app (phase665): the You
 * tab's "Send feedback" and the place pages' "Something wrong on this
 * page?". Newest first, the ones not yet handled ahead of the rest.
 *
 * Each message is also emailed to the owner by `app_feedback_notify()`;
 * a reply from that email reaches the sender, so there is no reply box
 * here — only the mark that it has been dealt with.
 *
 * requireAdmin() runs in the layout and again here; the service-role client
 * reads, since `app_feedback` has no policies. Screenshots are in the
 * private `agent-uploads` bucket and shown through one-hour signed URLs.
 */

import { requireAdmin } from '@/lib/auth/require-admin';
import { areaPlaceLink, areaPlaces } from '@/lib/cities/area-places';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { USAGE_TIME_ZONE } from '@/lib/usage/summary';
import { redirect } from 'next/navigation';
import { FeedbackList, type FeedbackRow } from './FeedbackList';

export const dynamic = 'force-dynamic';

const SHOWN = 200;

const dateFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: USAGE_TIME_ZONE,
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

export default async function AdminFeedbackPage() {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin');

  const sb = createUncachedServiceClient();
  const { data, error } = await sb
    .from('app_feedback')
    .select(
      'id, kind, body, email, user_id, screen, app_version, app_build, os, screenshot_paths, handled_at, created_at, communities ( name, city, slug ), cities ( name, slug )',
    )
    .order('created_at', { ascending: false })
    .limit(SHOWN);
  if (error) throw new Error(`feedback read failed: ${error.message}`);
  const rows = data ?? [];
  // A message from a metro area's page (phase1467) names its area.
  const areas = await areaPlaces(sb, 'app_feedback');

  const paths = rows.flatMap((r) => r.screenshot_paths);
  const signed = new Map<string, string>();
  if (paths.length > 0) {
    const { data: urls } = await sb.storage.from('agent-uploads').createSignedUrls(paths, 3600);
    for (const u of urls ?? []) {
      if (u.path && u.signedUrl && !u.error) signed.set(u.path, u.signedUrl);
    }
  }

  const list: FeedbackRow[] = rows
    .map((r) => {
      const c = r.communities as { name: string; city: string | null; slug: string } | null;
      const city = r.cities as { name: string; slug: string } | null;
      const area = areas.get(r.id);
      return {
        id: r.id,
        kind: r.kind,
        body: r.body,
        email: r.email,
        signedIn: r.user_id !== null,
        handled: r.handled_at !== null,
        dateLabel: dateFormat.format(new Date(r.created_at)),
        app: [
          r.app_version ? `Percho ${r.app_version}${r.app_build ? ` (${r.app_build})` : ''}` : null,
          r.os,
        ]
          .filter(Boolean)
          .join(' · '),
        place: c
          ? { name: c.name, detail: c.city ?? '', href: `/c/${c.slug}` }
          : city
            ? { name: city.name, detail: 'city page', href: `/watch/city/${city.slug}` }
            : area
              ? areaPlaceLink(area)
              : null,
        screenshots: r.screenshot_paths.flatMap((p) => {
          const url = signed.get(p);
          return url ? [url] : [];
        }),
      };
    })
    // Not handled first; each group newest first, as read.
    .sort((a, b) => Number(a.handled) - Number(b.handled));

  const open = list.filter((r) => !r.handled).length;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-semibold text-xl">Feedback</h1>
        <p className="text-ink2 text-sm">
          {open} not handled · {list.length} total
          {list.length === SHOWN ? ` (newest ${SHOWN})` : ''}. Each one is also emailed to you;
          reply from the email to answer the sender.
        </p>
      </div>
      <FeedbackList rows={list} />
    </div>
  );
}
