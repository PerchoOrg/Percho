import { createUncachedServiceClient } from '@/lib/supabase/server';
import { NOT_COUNTED, siteViewSchema } from '@/lib/zod/site-view';

/**
 * `POST /api/site/view` — one page shown on percho.co (phase1038), sent by
 * `PageViewBeacon` once the page has loaded. Written to `site_views` for the
 * Dashboard's Website card: no IP, no user agent kept, no cookie. Crawlers
 * and link previews are left out, as on `/app`.
 *
 * Public and unauthenticated by nature; the service role writes because the
 * table has no policies. It answers 204 whatever happens — a page view is
 * never worth an error in a visitor's console.
 */
const NOT_A_PERSON =
  /^$|bot|crawler|spider|preview|headless|lighthouse|facebookexternalhit|whatsapp|slack|telegram|discord/i;
const PHONE = /iphone|android.+mobile|ipod/i;

export async function POST(req: Request) {
  const ua = req.headers.get('user-agent') ?? '';
  if (NOT_A_PERSON.test(ua)) return new Response(null, { status: 204 });
  let body: unknown;
  try {
    // sendBeacon posts text/plain; the body is JSON either way. 1 KB is
    // far past a real view.
    const raw = await req.text();
    if (raw.length > 1024) return new Response(null, { status: 204 });
    body = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 204 });
  }
  const view = siteViewSchema.safeParse(body);
  if (!view.success || NOT_COUNTED.test(view.data.path)) {
    return new Response(null, { status: 204 });
  }
  const { path, visit, referrer, source } = view.data;
  try {
    const { error } = await createUncachedServiceClient()
      .from('site_views')
      .insert({
        path,
        visit: visit ?? null,
        referrer: referrer ?? null,
        source: source ?? null,
        phone: PHONE.test(ua),
      });
    if (error) console.warn('[site-view] write failed', error.message);
  } catch (err) {
    console.warn('[site-view] write failed', err instanceof Error ? err.message : err);
  }
  return new Response(null, { status: 204 });
}
