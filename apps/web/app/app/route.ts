import { storeUrl } from '@/lib/share/app-links';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { linkSourceSchema } from '@/lib/zod/link-source';

/**
 * A chat app fetching the link to draw its preview card, or a crawler — not a
 * person tapping it. iMessage's fetch names itself `facebookexternalhit` and
 * `Twitterbot`. No user agent at all is counted with them.
 */
const NOT_A_PERSON =
  /^$|bot|crawler|spider|preview|facebookexternalhit|whatsapp|slack|telegram|discord/i;

const FULL_PAGE = /^\/(c|city|v)\/[A-Za-z0-9/_-]+$/;

/**
 * `percho.co/app` — the address said aloud or printed when the App Store
 * search fails someone (phase541: it finds Percho under "percho" only, not
 * "perch" or "purcho"). Temporary, so it can point elsewhere later.
 *
 * Each visit is counted with the `?s=<source>` it came with (phase586), so a
 * link handed to one agent or posted in one place can be told from the rest.
 * A source that is not a plain slug is counted as none, not refused: the
 * visitor still wanted the app.
 *
 * The source goes on to the App Store as Apple's campaign name (phase1155),
 * so App Store Connect can say how many installs each link brought — a tap
 * counted here is not an install.
 *
 * An Android phone goes to Google Play instead, once the app is there
 * (`ANDROID_APP_LIVE`, phase1232), with the source as the install referrer.
 *
 * `&to=<path>` (phase593): a shared film's button on an Android phone, which
 * the App Store cannot help — counted the same, then sent to that place's
 * full page on this site. Only a community, city or home page is accepted.
 */
export async function GET(req: Request) {
  const source = linkSourceSchema.safeParse(new URL(req.url).searchParams.get('s'));
  if (!NOT_A_PERSON.test(req.headers.get('user-agent') ?? '')) {
    try {
      const { error } = await createUncachedServiceClient()
        .from('link_clicks')
        .insert({ source: source.success ? source.data : null });
      if (error) console.warn('[app-link] click write failed', error.message);
    } catch (err) {
      // Counting is extra: nothing here may cost the visitor the redirect.
      console.warn('[app-link] click write failed', err instanceof Error ? err.message : err);
    }
  }
  const to = new URL(req.url).searchParams.get('to');
  if (to && FULL_PAGE.test(to)) return Response.redirect(new URL(to, req.url), 307);
  return Response.redirect(
    storeUrl(req.headers.get('user-agent'), source.success ? source.data : undefined),
    307,
  );
}
